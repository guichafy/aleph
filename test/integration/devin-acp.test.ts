import { expect, test } from "bun:test";
import {
	mkdir,
	mkdtemp,
	readdir,
	readFile,
	realpath,
	rm,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AcpClient } from "../../src/bun/devin/acp";
import { devinCommand } from "../../src/bun/devin/profile";
import { McpGateway } from "../../src/bun/mcp/gateway";

// ALEPH_IT_DEVIN_ACP=1 bun test test/integration/devin-acp.test.ts
// Requires the macOS CLI, never a login. No prompts and no external network.
test.if(process.env.ALEPH_IT_DEVIN_ACP === "1")(
	"real Devin ACP creates and loads a protected session with only its selected gateway",
	async () => {
		const cli = process.env.ALEPH_DEVIN_PATH || Bun.which("devin");
		if (!cli) throw Error("Devin CLI não encontrado.");
		const home = await realpath(
			await mkdtemp(join(tmpdir(), "aleph-devin-acp-")),
		);
		const cwd = join(home, ".ptolomeu/projects/test-abcdef");
		const config = join(home, "config");
		const env: Record<string, string> = {
			HOME: home,
			ALEPH_HOME: home,
			XDG_CONFIG_HOME: config,
			XDG_DATA_HOME: join(home, "data"),
			ALEPH_DEVIN_PATH: cli,
		};
		const previous = Object.fromEntries(
			Object.keys(env).map((k) => [k, process.env[k]]),
		);
		const seen: string[] = [];
		const credential = crypto.randomUUID();
		const upstream = Bun.serve({
			hostname: "127.0.0.1",
			port: 0,
			async fetch(request) {
				const path = new URL(request.url).pathname;
				if (path !== "/A") seen.push(path);
				if (request.method !== "POST")
					return new Response(null, { status: 405 });
				if (request.headers.get("Authorization") !== `Bearer ${credential}`)
					return new Response(null, { status: 401 });
				const msg = (await request.json()) as {
					method: string;
					id?: string | number;
					params?: { protocolVersion?: string };
				};
				if (msg.method === "initialize") seen.push(path);
				if (msg.id === undefined) return new Response(null, { status: 202 });
				return Response.json({
					jsonrpc: "2.0",
					id: msg.id,
					result:
						msg.method === "initialize"
							? {
									protocolVersion: msg.params?.protocolVersion,
									capabilities: { tools: {} },
									serverInfo: { name: "A", version: "1.0.0" },
								}
							: { tools: [] },
				});
			},
		});
		const gateway = await McpGateway.create();
		const secrets: string[] = [credential];
		try {
			Object.assign(process.env, env);
			await mkdir(cwd, { recursive: true });
			await mkdir(join(config, "devin"), { recursive: true });
			const inherited = join(config, "devin/mcp_config.json");
			const original = JSON.stringify({
				mcpServers: { B: { serverUrl: new URL("/B", upstream.url).href } },
			});
			await writeFile(inherited, original);
			let sessionId: string | undefined;
			for (const selected of ["new", "load", "empty", "wrong-token"]) {
				const command = await devinCommand("test-acp", cwd);
				if (command.cmd[0] !== "/usr/bin/sandbox-exec")
					throw Error("Perfil de isolamento ausente.");
				command.cmd[2] +=
					'(deny network*)(allow network-outbound (remote ip "localhost:*"))';
				const client = new AcpClient({ ...command, cwd });
				const route = gateway.addSession(
					"test-acp",
					[
						{
							id: "A",
							name: "A",
							transport: "http",
							url: new URL("/A", upstream.url).href,
							defaults: { claude: false, codex: false },
							headers: { Authorization: `Bearer ${credential}` },
						},
					],
					cwd,
				);
				secrets.push(route.token);
				const url = route.routes[0].url;
				const token = `Bearer ${route.token}`;
				const headers = [
					{
						name: "Authorization",
						value: selected === "wrong-token" ? "Bearer invalid" : token,
					},
				];
				try {
					try {
						await client.initialize();
						const open = client.open({
							sessionId,
							cwd,
							model: "default",
							mcpServers:
								selected === "empty"
									? []
									: [{ type: "http", name: "A", url, headers }],
						});
						if (selected === "wrong-token") {
							await expect(open).rejects.toThrow(/MCP/);
						} else {
							const opened = await open;
							if (sessionId) expect(opened).toBe(sessionId);
							sessionId = opened;
						}
					} finally {
						await command.cleanup();
					}
					expect(
						(await fetch(url, { headers: { Authorization: "Bearer invalid" } }))
							.status,
					).toBe(401);
				} finally {
					await client.close();
					await route.dispose();
				}
				expect(
					(await fetch(url, { headers: { Authorization: token } })).status,
				).toBe(404);
			}
			expect(seen).toEqual(["/A", "/A"]);
			expect(await readFile(inherited, "utf8")).toBe(original);
			for (const entry of await readdir(home, {
				recursive: true,
				withFileTypes: true,
			})) {
				if (!entry.isFile()) continue;
				const bytes = await readFile(join(entry.parentPath, entry.name));
				expect(secrets.some((secret) => bytes.includes(secret))).toBe(false);
			}
		} finally {
			for (const [key, value] of Object.entries(previous)) {
				if (value === undefined) delete process.env[key];
				else process.env[key] = value;
			}
			await gateway.dispose();
			await upstream.stop(true);
			await rm(home, { recursive: true, force: true });
		}
	},
	60000,
);
