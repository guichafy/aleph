import { execFile } from "node:child_process";
import { constants } from "node:fs";
import { access, lstat, mkdir, mkdtemp, realpath, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { promisify } from "node:util";
import type { DevinAuthStatus, DevinModel } from "@/shared/devin";
import { localMcpEnv } from "../mcp/runtime";
import { alephHome, dataDirectoryName } from "../paths";
import { AcpClient } from "./acp";
import { authChannel, loginProfile } from "./profile-auth";

const run = promisify(execFile);
const limits = {
	timeout: 10_000,
	killSignal: "SIGKILL" as const,
	maxBuffer: 512 * 1024,
};
const acp = ["--sandbox", "acp", "--process-model", "in-process"];
const unsafe = () => new Error("Não foi possível isolar o Devin nesta pasta.");
const absent = () => new Error("Devin CLI não encontrado.");
const systemPath = "/usr/bin:/bin:/usr/sbin:/sbin";

async function discover() {
	const override = process.env.ALEPH_DEVIN_PATH;
	const paths = override
		? [override]
		: [
				join(homedir(), ".local/bin/devin"),
				"/opt/homebrew/bin/devin",
				"/usr/local/bin/devin",
			];
	if (!override) {
		const result = await run("/bin/zsh", ["-lc", "command -v devin"], {
			...limits,
			env: { HOME: homedir(), PATH: process.env.PATH ?? systemPath },
		}).catch(() => undefined);
		if (result) paths.unshift(result.stdout.trim());
	}
	for (const path of paths) {
		if (!isAbsolute(path) || /[\r\n]/.test(path)) continue;
		try {
			const file = await realpath(path);
			if (!(await lstat(file)).isFile()) continue;
			await access(file, constants.X_OK);
			return file;
		} catch {}
	}
}

async function directory(parent: string, name: string) {
	const path = join(parent, name);
	try {
		await mkdir(path, { mode: 0o700 });
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw unsafe();
	}
	const info = await lstat(path);
	if (
		!info.isDirectory() ||
		info.uid !== process.getuid?.() ||
		(await realpath(path)) !== path
	)
		throw unsafe();
	return path;
}

async function profiles() {
	const home = await realpath(alephHome());
	const root = await directory(
		await directory(home, dataDirectoryName()),
		"devin",
	);
	if ((await lstat(root)).mode & 0o077) throw unsafe();
	return root;
}

async function sessions(root: string, id: string) {
	if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) throw unsafe();
	return directory(root, "sessions");
}

export async function removeDevinSession(sessionId: string) {
	const root = await profiles();
	const parent = await sessions(root, sessionId);
	await rm(join(parent, sessionId), { recursive: true, force: true });
}

function environment(home: string) {
	const env: Record<string, string> = {
		HOME: home,
		PATH: systemPath,
		LANG: "en_US.UTF-8",
		TMPDIR: join(home, "tmp"),
		XDG_CONFIG_HOME: join(home, "config"),
		XDG_DATA_HOME: join(home, "data"),
		XDG_STATE_HOME: join(home, "state"),
		XDG_CACHE_HOME: join(home, "cache"),
	};
	for (const key of [
		"HTTP_PROXY",
		"HTTPS_PROXY",
		"NO_PROXY",
		"ALL_PROXY",
		"http_proxy",
		"https_proxy",
		"no_proxy",
		"all_proxy",
	]) {
		const value = process.env[key];
		if (value) env[key] = value;
	}
	return localMcpEnv(env);
}

async function command(
	cli: string,
	home: string,
	cwd: string,
	source?: string,
) {
	const env = environment(home);
	const data = await directory(await directory(home, "data"), "devin");
	const store = await directory(data, "cli");
	const mcp = await directory(data, "mcp");
	await directory(await directory(home, "config"), "devin");
	for (const part of ["tmp", "cache", "state"]) await directory(home, part);
	const sub = (p: string) => `(subpath ${JSON.stringify(p)})`;
	const literal = (p: string) => `(literal ${JSON.stringify(p)})`;
	// Only the state needed to reload this session is writable. No config
	// directories or files from the login profile enter the allowlist.
	const write = [
		store,
		mcp,
		env.TMPDIR,
		env.XDG_CACHE_HOME,
		env.XDG_STATE_HOME,
	];
	if (cwd !== home) write.push(cwd);
	const policy = `(version 1)(allow default)
 (deny file-write*)(allow file-write* ${write.map(sub).join(" ")})
 (allow file-write-data (literal "/dev/null"))
 (deny file-read-data)
 (allow file-read-data (literal "/") (subpath "/System") (subpath "/usr/bin")
   (subpath "/usr/lib") (subpath "/bin") (subpath "/dev") (subpath "/private/etc/ssl")
   ${literal(cli)} ${literal(await realpath(process.execPath))} ${sub(home)} ${sub(cwd)})
 (deny file-read-data file-read-metadata ${sub(env.XDG_CONFIG_HOME)})
 (deny file-read-data file-read-metadata file-write* (regex #"(^|/)[.](devin|claude|windsurf|cursor|agents|codex|github|opencode|kiro|zed|mcp|vscode|git)([.]json|/|$)"))`;
	const cleanup = await authChannel(env.XDG_DATA_HOME, source);
	return {
		cmd: ["/usr/bin/sandbox-exec", "-p", policy, cli, ...acp],
		env,
		cleanup,
	};
}

export async function devinCommand(sessionId: string, cwd: string) {
	const cli = await discover();
	if (!cli) throw absent();
	const root = await profiles();
	const projects = join(dirname(root), "projects");
	if (
		dirname(cwd) !== projects ||
		(await realpath(cwd)) !== cwd ||
		!(await lstat(cwd)).isDirectory()
	)
		throw unsafe();
	const home = await directory(await sessions(root, sessionId), sessionId);
	return command(cli, home, cwd, (await loginProfile(root)).source);
}

async function inspect<T>(
	cli: string,
	root: string,
	source: string | undefined,
	action: (
		opts: Awaited<ReturnType<typeof command>> & { cwd: string },
		invoke: (args: string[]) => Promise<string>,
	) => Promise<T>,
) {
	const cwd = await mkdtemp(join(root, "inspect-"));
	try {
		const opts = await command(cli, cwd, cwd, source);
		try {
			const invoke = async (args: string[]) => {
				const { stdout } = await run(
					opts.cmd[0],
					[...opts.cmd.slice(1, 4), ...args],
					{
						...limits,

						cwd,
						env: opts.env,
					},
				);
				return stdout.trim();
			};
			return await action({ ...opts, cwd }, invoke);
		} finally {
			await opts.cleanup();
		}
	} finally {
		await rm(cwd, { recursive: true, force: true });
	}
}

export async function devinGetAuthStatus(): Promise<DevinAuthStatus> {
	const result: DevinAuthStatus = { isolated: false, status: "error" };
	try {
		const cli = await discover();
		if (!cli) return { ...result, status: "not-installed" };
		const root = await profiles();
		const { source, isolated } = await loginProfile(root);
		result.isolated = isolated;
		return await inspect(cli, root, source, async (opts, invoke) => {
			const version = /^devin (\d+\.\d+\.\d+)\b/i.exec(
				await invoke(["--version"]),
			)?.[1];
			if (!version) return result;
			result.version = version;
			const output = await invoke(["auth", "status"]);
			if (/^Not logged in\.(?:\s|$)/i.test(output))
				return { ...result, status: "not-authenticated" };
			if (
				!/^Logged in(?: \(via [\w -]+\))?\.(?:\s|$)/i.test(output) ||
				/failed to fetch|not logged in|invalid credentials/i.test(output)
			)
				return result;
			const client = new AcpClient(opts);
			try {
				await client.initialize();
			} finally {
				await client.close();
			}
			return { ...result, status: "authenticated" };
		});
	} catch {
		return result;
	}
}

export async function devinListModels(): Promise<DevinModel[]> {
	try {
		const cli = await discover();
		if (!cli) return [];
		const root = await profiles();
		return await inspect(
			cli,
			root,
			(await loginProfile(root)).source,
			async (opts) => {
				const client = new AcpClient(opts);
				try {
					await client.initialize();
					return await client.listModels(opts.cwd);
				} finally {
					await client.close();
				}
			},
		);
	} catch {
		return [];
	}
}

export async function devinOpenLogin(): Promise<void> {
	const cli = await discover();
	if (!cli) throw absent();
	const root = await profiles();
	const { data } = await loginProfile(root);
	const home = await directory(root, "login");
	const args = [
		"/usr/bin/env",
		"-i",
		`HOME=${home}`,
		`XDG_DATA_HOME=${data}`,
		`PATH=${systemPath}`,
		cli,
		"auth",
		"login",
	];
	if (args.some((s) => /[\r\n]/.test(s))) throw unsafe();
	const quote = (s: string) => `'${s.replace(/'/g, "'\\''")}'`;
	const script = `cd ${quote(home)} && ${args.map(quote).join(" ")}`;
	try {
		await run(
			"/usr/bin/osascript",
			[
				"-e",
				`tell application "Terminal" to do script ${JSON.stringify(script)}`,
				"-e",
				'tell application "Terminal" to activate',
			],
			limits,
		);
	} catch {
		throw new Error("Não foi possível abrir o Terminal para entrar no Devin.");
	}
}
