import { execFile } from "node:child_process";
import {
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	realpathSync,
	rmSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	devinCommand,
	devinGetAuthStatus,
	devinListModels,
	removeDevinSession,
} from "./profile";

let home: string;
let cwd: string;
let cli: string;
const id = "bbbd6c99-77fd-494e-8386-c8b37281260d";
beforeEach(() => {
	home = realpathSync(mkdtempSync(join(tmpdir(), "aleph-devin-")));
	cwd = join(home, ".ptolomeu", "projects", "demo-00babc");
	cli = join(home, "devin");
	mkdirSync(cwd, { recursive: true });
	vi.stubEnv("HOME", home);
	vi.stubEnv("XDG_DATA_HOME", join(home, "data"));
	vi.stubEnv("ALEPH_HOME", home);
	vi.stubEnv("ALEPH_DEVIN_PATH", cli);
});
afterEach(() => {
	vi.unstubAllEnvs();
	rmSync(home, { recursive: true, force: true });
});
function fake(body: string) {
	writeFileSync(cli, `#!/bin/sh\n${body}\n`, { mode: 0o700 });
}
it("does not fall back from a missing override to an installed CLI", async () => {
	expect((await devinGetAuthStatus()).status).toBe("not-installed");
});
it("rejects traversal, arbitrary roots", async () => {
	fake("exit 0");
	await expect(devinCommand("../outside", cwd)).rejects.toThrow();
	await expect(removeDevinSession("..")).rejects.toThrow();
	await expect(devinCommand(id, home)).rejects.toThrow();
});
it("rejects a symlinked private profile", async () => {
	fake("exit 0");
	symlinkSync(home, join(home, ".ptolomeu", "devin"));
	await expect(devinCommand(id, cwd)).rejects.toThrow();
});

describe.skipIf(process.platform !== "darwin")("macOS sandbox", () => {
	it("blocks sibling reads and writes, inherited config and symlink escapes in descendants", async () => {
		vi.stubEnv("OPENAI_API_KEY", "never");
		vi.stubEnv("DEVIN_MODEL", "never");
		vi.stubEnv("HTTPS_PROXY", "http://localhost:8118");
		writeFileSync(join(home, "secret"), "private");
		symlinkSync(home, join(cwd, "escape"));
		mkdirSync(join(cwd, ".devin"));
		writeFileSync(join(cwd, ".devin", "mcp_config.json"), "{}");
		fake(`set -e
[ "$*" = "--sandbox acp --process-model in-process" ]
[ -z "$OPENAI_API_KEY$DEVIN_MODEL" ]
[ "$HTTPS_PROXY" = "http://localhost:8118" ]
echo ok > output
/bin/sh -c 'cat escape/secret' && exit 4
/bin/sh -c 'echo oops > escape/outside' && exit 5
cat .devin/mcp_config.json && exit 6
cat "$XDG_CONFIG_HOME/devin/mcp_config.json" && exit 8
echo "{}" > "$XDG_CONFIG_HOME/devin/mcp_config.json" && exit 7
echo done`);
		const { cmd, env, cleanup } = await devinCommand(id, cwd);
		try {
			writeFileSync(
				join(env.XDG_CONFIG_HOME, "devin", "mcp_config.json"),
				"{}",
			);
			expect(env.NO_PROXY.split(",")).toContain("127.0.0.1");
			expect(env.no_proxy.split(",")).toContain("localhost");
			expect(lstatSync(env.HOME).mode & 0o777).toBe(0o700);
			expect(
				(
					await promisify(execFile)(cmd[0], cmd.slice(1), { cwd, env })
				).stdout.trim(),
			).toBe("done");
			expect(existsSync(join(cwd, "output"))).toBe(true);
			expect(existsSync(join(home, "outside"))).toBe(false);
		} finally {
			await cleanup();
		}
		await removeDevinSession(id);
		expect(existsSync(env.HOME)).toBe(false);
	});
	it("isolates a linked login without changing or exposing its target", async () => {
		const data = join(home, "data", "devin");
		mkdirSync(data, { recursive: true });
		const path = join(data, "credentials.toml");
		symlinkSync(cli, path);
		fake(`case "$1" in
--version) echo 'devin 3000.17.16' ;;
auth) [ ! -e "$XDG_DATA_HOME/devin/credentials.toml" ] && echo 'Not logged in.' ;;
esac`);
		expect(await devinGetAuthStatus()).toMatchObject({
			isolated: true,
			status: "not-authenticated",
		});
		expect(lstatSync(path).isSymbolicLink()).toBe(true);
	});
	it("offers credentials at initialization only without writing them to session files", async () => {
		const data = join(home, "data", "devin");
		mkdirSync(data, { recursive: true });
		const source = join(data, "credentials.toml");
		writeFileSync(source, "fake", { mode: 0o600 });
		fake(`cat "${source}" && exit 3
cat "$XDG_DATA_HOME/devin/credentials.toml"`);
		const { cmd, env, cleanup } = await devinCommand(id, cwd);
		const channel = join(env.XDG_DATA_HOME, "devin", "credentials.toml");
		try {
			expect(lstatSync(channel).isFIFO()).toBe(true);
			expect(
				(
					await promisify(execFile)(cmd[0], cmd.slice(1), {
						cwd,
						env,
						timeout: 2000,
					})
				).stdout,
			).toBe("fake");
		} finally {
			await cleanup();
		}
		expect(existsSync(channel)).toBe(false);
		expect(existsSync(source)).toBe(true);
	});
	it.each([
		["Not logged in.", "not-authenticated"],
		["Logged in (via API key).\nFailed to fetch from server: failure", "error"],
		["Unknown account user@example.org", "error"],
		["Logged in (via API key).", "authenticated"],
	])(
		"checks auth output independently of the exit code (%s)",
		async (line, status) => {
			fake(`case "$1" in
--version) echo 'devin 3000.17.16 (fd34b432f577)' ;;
auth) echo '${line}' ;;
--sandbox) read -r request; echo '{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":1,"agentCapabilities":{}}}'; read -r request ;;
esac`);
			expect(await devinGetAuthStatus()).toEqual({
				status,
				version: "3000.17.16",
				isolated: false,
			});
		},
	);
	it("rejects a positive login without a working ACP process", async () => {
		fake(`case "$1" in
--version) echo 'devin 3000.17.16' ;;
auth) echo 'Logged in (via API key).' ;;
*) exit 1 ;;
esac`);
		expect((await devinGetAuthStatus()).status).toBe("error");
	});
	it("lists only the model choices offered by the current ACP session, without private metadata", async () => {
		fake(`[ "$1" = "--sandbox" ] || exit 1
 read -r request
 echo '{"jsonrpc":"2.0","id":1,"result":{"protocolVersion":1,"agentCapabilities":{}}}'
 read -r request
 echo '{"jsonrpc":"2.0","id":2,"result":{"configOptions":[{"id":"model","options":[{"group":"group","options":[{"value":"m1","name":"Model 1","_meta":{"private":"hidden"}},{"value":"m1","name":"duplicate"}]},{"value":"m2","name":"Model 2"},{"value":2,"name":"bad"}]}]}}'
 read -r request`);
		expect(await devinListModels()).toEqual([
			{ id: "m1", name: "Model 1" },
			{ id: "m2", name: "Model 2" },
		]);
		fake("exit 1");
		expect(await devinListModels()).toEqual([]);
	});
});
