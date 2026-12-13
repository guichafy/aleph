// Minimal process double, installed only in the disposable test home.

import { existsSync } from "node:fs";
import { createInterface } from "node:readline";

const login = `${process.env.XDG_DATA_HOME}/devin/credentials.toml`;
const send = (message) =>
	console.log(JSON.stringify({ jsonrpc: "2.0", ...message }));
const sessionId = "test-acp-id";
const configOptions = [
	{ id: "mode", currentValue: "ask", options: [{ value: "ask" }] },
	{ id: "model", currentValue: "m", options: [{ value: "m" }] },
];
let text, turn;
const finish = (stopReason) => send({ id: turn, result: { stopReason } });
createInterface({ input: process.stdin }).on("line", (line) => {
	const { method, params, id, result } = JSON.parse(line);
	switch (method) {
		case "initialize":
			send({
				id,
				result: {
					protocolVersion: 1,
					agentCapabilities: {
						loadSession: true,
						promptCapabilities: { image: true },
						mcpCapabilities: { http: true },
						_meta: { "cognition.ai/persistOnCreate": true },
					},
				},
			});
			break;
		case "session/load":
		case "session/new": {
			if (existsSync("lost")) {
				send({ id, error: { code: -32016, message: "not found" } });
				break;
			}
			if (!existsSync(login)) process.exit(4);
			if (
				params.cwd !== process.cwd() ||
				(params.sessionId && params.sessionId !== sessionId)
			)
				process.exit(2);
			text =
				method.split("/")[1] +
				":" +
				params.mcpServers.map((s) => s.name).join(",");
			for (const server of params.mcpServers) {
				if (
					!server.url.startsWith("http://127.0.0.1:") ||
					!server.headers.some(
						(h) => h.name === "Authorization" && h.value.startsWith("Bearer "),
					)
				)
					process.exit(3);
				send({
					method: "_cognition.ai/output",
					params: {
						channel: `MCP: ${server.name}`,
						message: `MCP server '${server.name}' connected successfully`,
					},
				});
			}
			send({ id, result: { sessionId, configOptions } });
			break;
		}
		case "session/set_config_option":
			send({ id, result: { configOptions } });
			break;
		case "session/prompt":
			if (existsSync(login)) process.exit(5);
			if (
				params.prompt[0].text === "image" &&
				(params.prompt[1]?.type !== "image" ||
					params.prompt[1].data !== "iVBORw==")
			)
				process.exit(8);
			turn = id;
			send({
				method: "session/update",
				params: {
					sessionId,
					update: {
						sessionUpdate: "agent_message_chunk",
						content: { type: "text", text },
					},
				},
			});
			if (params.prompt[0].text === "stop") break;
			send({
				id: "permit",
				method: "session/request_permission",
				params: {
					sessionId,
					toolCall: {
						toolCallId: "task",
						title: "Shell",
						rawInput: { command: "true" },
					},
					options: [
						{ kind: "allow_once", optionId: "yes" },
						{ kind: "reject_once", optionId: "no" },
					],
				},
			});
			break;
		case "session/cancel":
			finish("cancelled");
			break;
		default:
			if (id === "permit" && result.outcome.optionId === "yes")
				finish("end_turn");
	}
});
