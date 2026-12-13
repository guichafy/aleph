import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import type { AgentEvent } from "@/shared/agent-protocol";
import { AcpClient, type AcpMcpServer, AcpSessionLostError } from "./acp";

// Exercise framing, duplex requests, and real process shutdown over stdio.
const server = String.raw`
const scenario = process.env.SCENARIO;
const send = msg => console.log(JSON.stringify({jsonrpc:"2.0", ...msg}));
const sessionId = "fresh";
const update = (update, id=sessionId) => send({method:"session/update",params:{sessionId:id,update}});
const chat = (text, id) => update({sessionUpdate:"agent_message_chunk",content:{type:"text",text}},id);
const tool = {toolCallId:"t",title:"Shell",rawInput:{command:"echo ok"}};
const options = [{kind:"allow_always",optionId:"bad"},{kind:"allow_once",optionId:"yes"},{kind:"reject_once",optionId:"no"}];
const configOptions = [{id:"mode",currentValue:"accept-edits",options:[{value:"ask"}]}, {id:"model",currentValue:"old",options:[{group:"group",options:[{value:"m"}]}]}];
const finish = id => send({id,result:{stopReason:"end_turn",usage:{inputTokens:7,outputTokens:3}}});
let prompt;
require("node:readline").createInterface({input:process.stdin}).on("line",line=>{
 require("node:fs").appendFileSync("requests",line+"\n");
 const {id,method,params}=JSON.parse(line);
 switch(method){
 case "initialize":
  if(scenario==="crash"){console.error("private");process.exit(1)}
  if(scenario==="oversized"){process.stdout.write("a".repeat(10*1024*1024));return}
  send({id,result:{protocolVersion:scenario==="badVersion"?2:1,agentCapabilities:{
   loadSession:scenario!=="noLoad",promptCapabilities:{image:scenario!=="noImages"},
   mcpCapabilities:{http:scenario!=="noHttp"},_meta:{"cognition.ai/persistOnCreate":true}
  }}});break;
 case "session/load":
 case "session/new":
  if(scenario==="lost")return send({id,error:{code:-32016,data:{"cognition.ai/errorKind":"session_not_found"},message:"private"}});
  if(scenario==="inherited")send({method:"_cognition.ai/output",params:{channel:"MCP: unexpected",message:"Connecting"}});
  if(scenario==="offline")send({method:"_cognition.ai/output",params:{channel:"MCP: A",level:"warn",message:"MCP server 'A' connection failed: SSE fallback also failed"}});
  for(const {name} of params.mcpServers) if(!["offline","absent"].includes(scenario)){
    const ready=()=>send({method:"_cognition.ai/output",params:{channel:"MCP: "+name,message:"MCP server '"+name+"' connected successfully"}});
    if(scenario==="delayed")setTimeout(ready,100);else ready();
  }
  chat("replay");
  send({id,result:{sessionId:method==="session/new"?sessionId:undefined,configOptions}});break;
 case "session/set_config_option":
  if(scenario!=="unsafe") configOptions.find(c=>c.id===params.configId).currentValue=params.value;
  send({id,result:{configOptions}});break;
 case "session/prompt":
  prompt=id;
  if(scenario.startsWith("error:"))return send({id,error:{code:-32000,message:scenario.slice(6)+" private user@example.com",data:{"cognition.ai/errorKind":scenario.slice(6),account:"secret-abc"}}});
  if(scenario==="modelChange")return update({sessionUpdate:"config_option_update",configOptions:[{id:"mode",currentValue:"ask"},{id:"model",currentValue:"other"}]});
  if(scenario==="modeChange")return update({sessionUpdate:"current_mode_update",currentModeId:"bypass"});
  if(scenario==="failure")return send({id,error:{code:-1,message:"private"}});
  if(scenario==="split"){chat("print secret-");chat("abc");return finish(id)}
  if(scenario==="secret"){chat("secret-abc");return finish(id)}
  chat("wrong","unrelated");
  update({sessionUpdate:"agent_thought_chunk",content:{type:"text",text:"hmm"}});
  chat("olá ");chat("🌎");
  update({sessionUpdate:"tool_call",...tool,status:"pending"});
  send({id:"unknown",method:"fs/read_text_file",params:{}});
  send({id:"ask",method:"session/request_permission",params:{sessionId,toolCall:tool,options:scenario==="permanent"?options.slice(0,1):options}});
  break;
 case "session/cancel": send({id:prompt,result:{stopReason:"cancelled"}});break;
 default:
  if(id==="ask" && scenario!=="cancel"){
   for(let i=0;i<2;i++)update({sessionUpdate:"tool_call_update",toolCallId:"t",status:"completed",content:[{type:"content",content:{type:"text",text:"ok"}}]});
   finish(prompt);finish(prompt);chat("late");
  }
 }
});
`;
const clients: AcpClient[] = [];
const dirs: string[] = [];
afterEach(async () => {
	await Promise.all(clients.splice(0).map((c) => c.close()));
	for (const cwd of dirs.splice(0))
		rmSync(cwd, { recursive: true, force: true });
});
const mcp: AcpMcpServer = {
	name: "A",
	type: "http",
	url: "http://127.0.0.1:8123/route",
	headers: [{ name: "Authorization", value: "Bearer secret-abc" }],
};
function setup(scenario = "") {
	const cwd = mkdtempSync(join(tmpdir(), "aleph-acp-"));
	dirs.push(cwd);
	const client = new AcpClient({
		cmd: [process.execPath, "-e", server],
		cwd,
		env: { HOME: cwd, ALEPH_HOME: cwd, SCENARIO: scenario },
	});
	clients.push(client);
	const events: AgentEvent[] = [];
	const hooks = {
		emit: (e: AgentEvent) => events.push(e),
		approve: vi.fn(async () => true),
	};
	return {
		client,
		events,
		hooks,
		options: { cwd, model: "m", mcpServers: [mcp] },
		requests: () =>
			readFileSync(join(cwd, "requests"), "utf8")
				.trim()
				.split("\n")
				.map((s) => JSON.parse(s)),
	};
}
it.each([undefined, "fresh"])(
	"negotiates safe options and streams only live events, resume %s",
	async (sessionId) => {
		const { client, events, hooks, options, requests } = setup();
		await client.initialize();
		expect(await client.open({ ...options, sessionId })).toBe("fresh");
		const content = [
			{ type: "image" as const, data: "AA==", mimeType: "image/png" },
		];
		const result = await client.prompt(content, hooks);
		const frames = requests();
		expect(frames[0].params.clientCapabilities).toEqual({});
		expect(frames[1]).toMatchObject({
			method: sessionId ? "session/load" : "session/new",
			params: {
				cwd: options.cwd,
				mcpServers: [mcp],
				...(sessionId
					? { sessionId }
					: { _meta: { "cognition.ai/persistOnCreate": true } }),
			},
		});
		expect(frames.slice(2, 4).map((f) => f.params)).toEqual(
			expect.arrayContaining([
				{ sessionId: "fresh", configId: "mode", value: "ask" },
				{ sessionId: "fresh", configId: "model", value: "m" },
			]),
		);
		expect(frames[4].params.prompt).toEqual(content);
		expect(frames).toContainEqual(
			expect.objectContaining({
				id: "unknown",
				error: expect.objectContaining({ code: -32601 }),
			}),
		);
		expect(frames).toContainEqual(
			expect.objectContaining({
				id: "ask",
				result: { outcome: { outcome: "selected", optionId: "yes" } },
			}),
		);
		expect(events.map((e) => e.type)).toEqual([
			"reasoning-start",
			"reasoning-delta",
			"reasoning-end",
			"text-start",
			"text-delta",
			"text-delta",
			"text-end",
			"tool-call",
			"tool-result",
		]);
		expect(result).toMatchObject({
			reason: "completed",
			usage: { inputTokens: 7, outputTokens: 3 },
			blocks: [
				{ type: "thinking", thinking: "hmm" },
				{ type: "text", text: "olá 🌎" },
				{
					type: "tool_use",
					name: "Shell",
					input: { command: "echo ok" },
					status: "done",
				},
				{ type: "tool_result", content: "ok" },
			],
		});
		expect(hooks.approve).toHaveBeenCalledWith({
			toolName: "Shell",
			toolCallId: expect.any(String),
			args: { command: "echo ok" },
		});
	},
);
it.each(["noHttp", "unsafe", "offline", "inherited", "noLoad", "lost"])(
	"fails closed before prompt when %s",
	async (scenario) => {
		const { client, options, requests } = setup(scenario);
		await client.initialize();
		await expect(
			client.open({ ...options, sessionId: "fresh" }),
		).rejects.toThrow(scenario === "lost" ? AcpSessionLostError : Error);
		expect(requests().some((m) => m.method === "session/prompt")).toBe(false);
	},
);
it.each(["crash", "oversized", "badVersion"])(
	"rejects invalid initialization %s",
	async (scenario) => {
		const { client } = setup(scenario);
		await expect(client.initialize()).rejects.toThrow(/Devin|ACP/);
	},
);
it.each(["permanent", "reject"])(
	"never accepts persistent authorization or a denial (%s)",
	async (scenario) => {
		const { client, hooks, options, requests } = setup(scenario);
		await client.initialize();
		await client.open(options);
		hooks.approve.mockResolvedValue(false);
		await client.prompt("hello", hooks);
		expect(requests().find((f) => f.id === "ask").result.outcome).toEqual(
			scenario === "permanent"
				? { outcome: "cancelled" }
				: { outcome: "selected", optionId: "no" },
		);
		if (scenario === "permanent") expect(hooks.approve).not.toHaveBeenCalled();
	},
);
it("cancels a pending request and ignores a late approval", async () => {
	const { client, hooks, options, requests } = setup("cancel");
	await client.initialize();
	await client.open(options);
	let allow!: (ok: boolean) => void;
	hooks.approve.mockImplementation(
		() =>
			new Promise<boolean>((resolve) => {
				allow = resolve;
			}),
	);
	const prompt = client.prompt("hello", hooks);
	await vi.waitFor(() => expect(allow).toBeTypeOf("function"));
	client.cancel();
	expect((await prompt).reason).toBe("cancelled");
	allow(true);
	await client.close();
	expect(requests().some((f) => f.method === "session/cancel")).toBe(true);
	expect(
		requests()
			.filter((f) => f.id === "ask")
			.map((f) => f.result.outcome),
	).toEqual([{ outcome: "cancelled" }]);
});
it.each([
	"failure",
	"modeChange",
	"modelChange",
	"noImages",
	"secret",
	"split",
])("protects session data on %s", async (scenario) => {
	const { client, events, hooks, options, requests } = setup(scenario);
	await client.initialize();
	await client.open(options);
	const result = await client.prompt(
		[{ type: "image", data: "AA==", mimeType: "image/png" }],
		hooks,
	);
	expect(result.reason).toBe("error");
	expect(JSON.stringify([events, result])).not.toMatch(/private|secret-abc/);
	if (scenario === "noImages")
		expect(requests().some((m) => m.method === "session/prompt")).toBe(false);
});
it("waits for the gateway handshake even when ACP configuration arrived first", async () => {
	const { client, options } = setup("delayed");
	await client.initialize();
	await expect(client.open(options)).resolves.toBe("fresh");
});
it("aborts waiting for MCP on close", async () => {
	const { client, hooks, options, requests } = setup("absent");
	await client.initialize();
	const open = expect(client.open(options)).rejects.toThrow(/interrompida/);
	await vi.waitFor(() => expect(requests()).toHaveLength(4));
	expect((await client.prompt("before handshake", hooks)).reason).toBe("error");
	expect(requests().some((frame) => frame.method === "session/prompt")).toBe(
		false,
	);
	await client.close();
	await open;
});
it.each([
	["auth_required", /login/i],
	["Please log in", /login/i],
	["insufficient_credits", /créditos/i],
	["quota_exceeded", /cota/i],
	["rate_limit_exceeded", /limite de solicitações/i],
	["Network connection failed", /rede/i],
	["Network timeout during login", /rede/i],
	["unknown", /solicitação ACP/],
] as const)(
	"sanitizes %s without forwarding CLI diagnostics",
	async (message, expected) => {
		const { client, options, hooks, events } = setup(`error:${message}`);
		await client.initialize();
		await client.open(options);
		const result = await client.prompt("hello", hooks);
		expect(result.reason).toBe("error");
		expect(result.error).toMatch(expected);
		expect(JSON.stringify([result, events])).not.toMatch(
			/user@example|secret-abc|private/,
		);
	},
);
