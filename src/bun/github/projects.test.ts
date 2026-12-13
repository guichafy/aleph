import { execFileSync, type SpawnOptions, spawn } from "node:child_process";
import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	realpathSync,
	renameSync,
	rmSync,
	statSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { alephDataDir } from "../paths";
import type { Connection, ProjectDependencies } from "./contracts";
import { Projects } from "./projects";

vi.mock("node:child_process", async (importOriginal) => ({
	...(await importOriginal<typeof import("node:child_process")>()),
	spawn: vi.fn(),
}));
const { spawn: realSpawn } =
	await vi.importActual<typeof import("node:child_process")>(
		"node:child_process",
	);
const remote = { id: "R_123", fullName: "org/atlas" };
const url = "https://github.com/org/atlas.git";
let home: string, parent: string, path: string;
let projects: Projects;
let selected: string | null;
let connection: Connection;
const choose = vi.fn(async (_start: string) => selected);
const verify = vi.fn(async () => connection);
const verifyRemote = vi.fn<ProjectDependencies["verifyRemote"]>(async () => {});
function git(cwd: string, ...args: string[]) {
	return execFileSync("/usr/bin/git", args, {
		cwd,
		stdio: "pipe",
		encoding: "utf8",
		env: { PATH: "/usr/bin:/bin", HOME: home, GIT_CONFIG_NOSYSTEM: "1" },
	});
}
function init(dir: string, origin = url) {
	mkdirSync(dir, { recursive: true });
	git(dir, "init", "--quiet", "--template=");
	git(dir, "remote", "add", "origin", origin);
}
async function link(dir = path) {
	selected = dir;
	const prepared = await projects.act(remote, "link", 1);
	await projects.confirm(prepared!.ticket);
	return { ...remote, path: dir };
}
async function clone() {
	const prepared = await projects.act(remote, "clone", 1);
	return projects.confirm(prepared!.ticket);
}
function simulateGit(script: string) {
	vi.mocked(spawn).mockImplementation((_cmd, _args, options: SpawnOptions) =>
		realSpawn("/bin/sh", ["-c", script], options),
	);
}
beforeEach(() => {
	home = realpathSync(mkdtempSync(join(tmpdir(), "aleph-projects-")));
	vi.stubEnv("ALEPH_HOME", home);
	parent = join(home, "Meus projetos");
	mkdirSync(parent);
	path = join(parent, "atlas");
	selected = parent;
	connection = { generation: 1, mode: "gh", token: "fake-token", login: "ana" };
	projects = new Projects({ choose, connection: verify, verifyRemote });
});
afterEach(async () => {
	await projects.shutdown();
	vi.unstubAllEnvs();
	vi.resetAllMocks();
	rmSync(home, { recursive: true, force: true });
});
describe("Projects", () => {
	it.each([
		url,
		"git@github.com:Org/Atlas.git",
		"ssh://git@github.com/org/atlas",
	])(
		"links only a Git root matching %s and keeps local data private",
		// Fixture setup and two origin checks launch six real Git processes.
		// Allow for a slow first launch on a fresh macOS runner.
		{ timeout: 15_000 },
		async (origin) => {
			init(path, origin);
			const local = await link();
			const saved = new Projects({ choose, connection: verify, verifyRemote });
			expect(await saved.list()).toEqual([local]);
			expect(
				statSync(join(alephDataDir(), "github-projects.json")).mode & 0o777,
			).toBe(0o600);
			expect(
				readFileSync(join(alephDataDir(), "github-projects.json"), "utf8"),
			).not.toContain("fake-token");
			await saved.act(local, "unlink", 1);
			expect(await projects.list()).toEqual([]);
			expect(existsSync(path)).toBe(true);
		},
	);
	it.each([
		"git@github.com:org/other",
		"https://github.com@other.org/org/atlas.git",
		"http://github.com/org/atlas.git",
	])("rejects unrelated or unsafe origin %s", async (origin) => {
		init(path, origin);
		await expect(link()).rejects.toThrow(/origem/i);
		expect(await projects.list()).toEqual([]);
	});
	it("accepts a managed GitHub account with an underscore in its login", async () => {
		const managed = { ...remote, fullName: "ana_lume/atlas" };
		init(path, "git@github.com:ana_lume/atlas.git");
		selected = path;
		const pending = await projects.act(managed, "link", 1);
		await projects.confirm(pending!.ticket);
		expect(await projects.list()).toEqual([{ ...managed, path }]);
	});
	it.each(["link", "clone"] as const)(
		"rejects a repository whose name now belongs to another ID before %s",
		async (action) => {
			if (action === "link") {
				init(path);
				selected = path;
			}
			const pending = await projects.act(remote, action, 1);
			verifyRemote.mockImplementationOnce(async (_connection, repo) => {
				if (repo.id !== "new-id") throw new Error("O ID mudou.");
			});
			await expect(projects.confirm(pending!.ticket)).rejects.toThrow(
				/ID mudou/,
			);
			expect(existsSync(path)).toBe(action === "link");
			expect(await projects.list()).toEqual([]);
			expect(spawn).not.toHaveBeenCalled();
		},
	);
	it("rechecks the connection version after remote verification", async () => {
		const pending = await projects.act(remote, "clone", 1);
		verifyRemote.mockImplementationOnce(async () => projects.invalidate());
		await expect(projects.confirm(pending!.ticket)).rejects.toThrow();
		expect(existsSync(path)).toBe(false);
	});
	it("checks root, origin and path again on confirmation and on open", async () => {
		init(path);
		const nested = join(path, "src");
		mkdirSync(nested);
		await expect(link(nested)).rejects.toThrow();
		selected = path;
		const pending = await projects.act(remote, "link", 1);
		git(path, "remote", "set-url", "origin", "git@github.com:other/atlas.git");
		await expect(projects.confirm(pending!.ticket)).rejects.toThrow();
		git(path, "remote", "set-url", "origin", url);
		const local = await link();
		git(path, "remote", "set-url", "origin", "git@github.com:other/atlas.git");
		await expect(projects.act(local, "open", 1)).rejects.toThrow(/origem/i);
		expect(spawn).not.toHaveBeenCalled();
	});
	it("recovers moved folders offline only after confirmation and rejects stale actions", async () => {
		init(path);
		const local = await link();
		const moved = join(parent, "nova pasta");
		renameSync(path, moved);
		await expect(projects.act(local, "open", 1)).rejects.toThrow();
		verify.mockRejectedValue(new Error("offline"));
		verifyRemote.mockRejectedValue(new Error("offline"));
		selected = moved;
		const change = await projects.act(local, "link", 1);
		expect(change?.replaces).toBe(path);
		expect(await projects.list()).toEqual([local]);
		await projects.confirm(change!.ticket);
		await expect(projects.act(local, "unlink", 1)).rejects.toThrow();
		expect(await projects.list()).toEqual([{ ...remote, path: moved }]);
	});
	it("offers Finder when VS Code is missing and only opens the linked folder", async () => {
		init(path);
		const local = await link();
		simulateGit("exit 1");
		await expect(projects.act(local, "open", 1)).rejects.toThrow(/Finder/);
		expect(spawn).toHaveBeenCalledWith(
			"/usr/bin/open",
			["-b", "com.microsoft.VSCode", path],
			expect.anything(),
		);
		simulateGit("exit 0");
		await projects.act(local, "finder", 1);
		expect(spawn).toHaveBeenCalledWith(
			"/usr/bin/open",
			["-R", path],
			expect.anything(),
		);
	});
	it("offers to link an existing matching clone and remembers its parent", async () => {
		init(path);
		const prepared = await projects.act(remote, "clone", 1);
		expect(prepared).toMatchObject({ kind: "link", path });
		await projects.confirm(prepared!.ticket);
		selected = null;
		expect(await projects.act({ ...remote, path }, "link", 1)).toBeNull();
		expect(choose).toHaveBeenLastCalledWith(parent);
	});
	it("refuses conflicting targets, symlinks, invalid names and selection races", async () => {
		await expect(
			projects.act({ ...remote, fullName: "org/.." }, "clone", 1),
		).rejects.toThrow();
		await expect(
			projects.act({ ...remote, fullName: "org/../../bad" }, "clone", 1),
		).rejects.toThrow();
		await expect(
			projects.act({ ...remote, fullName: "org/.git" }, "clone", 1),
		).rejects.toThrow();
		const pending = await projects.act(remote, "clone", 1);
		const other = join(home, "other");
		init(other);
		symlinkSync(other, path);
		await expect(projects.confirm(pending!.ticket)).rejects.toThrow();
		await expect(projects.act(remote, "clone", 1)).rejects.toThrow();
		selected = path;
		await expect(projects.act(remote, "link", 1)).rejects.toThrow();
		expect(spawn).not.toHaveBeenCalled();
	});
	it("does not follow a swapped parent during account verification", async () => {
		const pending = await projects.act(remote, "clone", 1);
		verify.mockImplementationOnce(async () => {
			renameSync(parent, join(home, "moved"));
			symlinkSync(home, parent);
			return connection;
		});
		await expect(projects.confirm(pending!.ticket)).rejects.toThrow();
		expect(existsSync(join(home, "atlas"))).toBe(false);
	});
	it("preserves files in a folder created after selection and consumes its ticket", async () => {
		const pending = await projects.act(remote, "clone", 1);
		mkdirSync(path);
		writeFileSync(join(path, "file"), "original");
		await expect(projects.confirm(pending!.ticket)).rejects.toThrow();
		expect(readFileSync(join(path, "file"), "utf8")).toBe("original");
		await expect(projects.confirm(pending!.ticket)).rejects.toThrow();
		expect(spawn).not.toHaveBeenCalled();
	});
	it("invalidates tickets including an outstanding native chooser", async () => {
		const pending = await projects.act(remote, "clone", 1);
		const inFlight = projects.act(remote, "clone", 1);
		projects.invalidate();
		await expect(inFlight).rejects.toThrow();
		await expect(projects.confirm(pending!.ticket)).rejects.toThrow();
		expect(existsSync(path)).toBe(false);
	});
});
describe("clone jobs", () => {
	const success =
		"git init -q --template= && git remote add origin https://github.com/org/atlas.git";
	it("isolates Git credentials and configuration, verifies the origin and never opens automatically", async () => {
		vi.stubEnv("GIT_CONFIG_GLOBAL", join(home, "bad"));
		vi.stubEnv("GIT_TRACE", "1");
		vi.stubEnv("GH_TOKEN", "other-token");
		vi.stubEnv("HTTPS_PROXY", "http://proxy.test:80");
		simulateGit(success);
		const state = await clone();
		expect(state).toMatchObject({ state: "running", path });
		await vi.waitFor(() => expect(projects.status()?.state).toBe("done"));
		expect(await projects.list()).toEqual([{ ...remote, path }]);
		const [cmd, args, opts] = vi.mocked(spawn).mock.calls[0] as unknown as [
			string,
			string[],
			SpawnOptions,
		];
		expect(cmd).toBe("/usr/bin/git");
		expect(args).toContain(url);
		expect(args).toContain("--no-recurse-submodules");
		expect(opts).toMatchObject({
			detached: true,
			cwd: path,
			env: {
				GIT_CONFIG_GLOBAL: "/dev/null",
				GIT_TERMINAL_PROMPT: "0",
				GIT_CONFIG_NOSYSTEM: "1",
				HTTPS_PROXY: "http://proxy.test:80",
			},
		});
		expect(opts.env?.GH_TOKEN).toBeUndefined();
		expect(opts.env?.GIT_TRACE).toBeUndefined();
		const secret = Buffer.from("x-access-token:fake-token").toString("base64");
		const header = execFileSync(
			"/usr/bin/git",
			["config", "--get-urlmatch", "http.extraHeader", url],
			{ env: opts.env, cwd: path, encoding: "utf8" },
		);
		expect(header.trim()).toBe(`Authorization: Basic ${secret}`);
		expect(() =>
			execFileSync(
				"/usr/bin/git",
				[
					"config",
					"--get-urlmatch",
					"http.extraHeader",
					"https://example.org/",
				],
				{ env: opts.env, cwd: path },
			),
		).toThrow();
		const visible = JSON.stringify([
			args,
			projects.status(),
			readFileSync(join(path, ".git/config"), "utf8"),
		]);
		expect(visible).not.toContain("fake-token");
		expect(visible).not.toContain(secret);
		expect(spawn).toHaveBeenCalledTimes(1);
	});
	it("allows anonymous clone to finish across connection changes without saved credentials", async () => {
		connection = { generation: 1, token: null, mode: "public" };
		simulateGit(success);
		await clone();
		projects.invalidate();
		await vi.waitFor(() => expect(projects.status()?.state).toBe("done"));
		expect(JSON.stringify(vi.mocked(spawn).mock.calls[0])).not.toContain(
			"Authorization",
		);
	});
	it.each([
		"exit 0",
		"echo fake-token >&2; echo partial > data; exit 1",
		"git init -q && git remote add origin https://github.com/other/atlas.git",
	])("never records a failed or mismatched checkout: %s", async (script) => {
		simulateGit(script);
		await clone();
		await vi.waitFor(() => expect(projects.status()?.state).toBe("error"));
		expect(projects.status()?.path).toBe(path);
		expect(JSON.stringify(projects.status())).not.toContain("fake-token");
		expect(await projects.list()).toEqual([]);
		expect(existsSync(path)).toBe(true);
	});
	it("rejects a new connection at confirmation time before writing", async () => {
		connection = { ...connection, generation: 2 };
		await expect(clone()).rejects.toThrow();
		expect(existsSync(path)).toBe(false);
	});
	it.each(["gh", "public"] as const)(
		"preserves the folder but rejects an ID change after %s clone",
		async (mode) => {
			if (mode === "public") connection = { mode, generation: 1, token: null };
			verifyRemote.mockImplementation(async (c, repo) => {
				const expectedId = existsSync(path) ? "new-id" : remote.id;
				if (c.mode !== mode || repo.id !== expectedId)
					throw new Error("O ID mudou.");
			});
			simulateGit(success);
			await clone();
			await vi.waitFor(() => expect(projects.status()?.state).toBe("error"));
			expect(existsSync(join(path, ".git"))).toBe(true);
			expect(await projects.list()).toEqual([]);
		},
	);
	it("honors cancellation during final remote verification", async () => {
		verifyRemote
			.mockResolvedValueOnce(undefined)
			.mockImplementationOnce(async () => projects.invalidate());
		simulateGit(success);
		await clone();
		await vi.waitFor(() => expect(projects.status()?.state).toBe("error"));
		expect(await projects.list()).toEqual([]);
	});
	it("rechecks the account after cloning before recording", async () => {
		verify
			.mockResolvedValueOnce(connection)
			.mockResolvedValueOnce({ ...connection, generation: 2 });
		simulateGit(success);
		await clone();
		await vi.waitFor(() => expect(projects.status()?.state).toBe("error"));
		expect(await projects.list()).toEqual([]);
		expect(existsSync(path)).toBe(true);
	});
	it("checks the on-disk origin after waiting for the account", async () => {
		verify
			.mockResolvedValueOnce(connection)
			.mockImplementationOnce(async () => {
				git(
					path,
					"remote",
					"set-url",
					"origin",
					"https://github.com/org/other.git",
				);
				return connection;
			});
		simulateGit(success);
		await clone();
		await vi.waitFor(() => expect(projects.status()?.state).toBe("error"));
		expect(await projects.list()).toEqual([]);
	});
	it("clones a disposable Git repository with the real clone flags and checks out its files", async () => {
		const source = join(home, "source");
		init(source);
		writeFileSync(join(source, "README"), "working tree");
		git(source, "add", "README");
		git(
			source,
			"-c",
			"user.email=dev@example.test",
			"-c",
			"user.name=dev",
			"commit",
			"--quiet",
			"-m",
			"init",
		);
		vi.mocked(spawn).mockImplementation((_cmd, args, options: SpawnOptions) => {
			const localArgs = (args as string[]).map((arg) =>
				arg === url ? source : arg,
			);
			return realSpawn(
				"/bin/sh",
				[
					"-c",
					'/usr/bin/git "$@" && git remote set-url origin https://github.com/org/atlas.git',
					"git",
					...localArgs,
				],
				{ ...options, env: { ...options.env, GIT_ALLOW_PROTOCOL: "file" } },
			);
		});
		await clone();
		await vi.waitFor(() => expect(projects.status()?.state).toBe("done"));
		expect(readFileSync(join(path, "README"), "utf8")).toBe("working tree");
	});
	it.each(["cancel", "invalidate", "shutdown"])(
		"stops a clone process group on %s without erasing files",
		async (reason) => {
			simulateGit("echo partial > data; sleep 15 & echo $! > pid; wait");
			const state = await clone();
			await vi.waitFor(() => expect(existsSync(join(path, "pid"))).toBe(true));
			const pid = Number(readFileSync(join(path, "pid"), "utf8"));
			expect(projects.status("other")?.state).toBe("running");
			await expect(
				projects.act({ ...remote, fullName: "org/second" }, "clone", 1),
			).rejects.toThrow();
			if (reason === "cancel") projects.status(state!.id);
			else if (reason === "invalidate") projects.invalidate();
			else await projects.shutdown();
			await vi.waitFor(() => expect(projects.status()?.state).toBe("error"));
			await vi.waitFor(() => expect(() => process.kill(pid, 0)).toThrow());
			expect(readFileSync(join(path, "data"), "utf8").trim()).toBe("partial");
			expect(await projects.list()).toEqual([]);
		},
	);
});
