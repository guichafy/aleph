import { execFile, spawn } from "node:child_process";
import { dirname } from "node:path";
import { promisify } from "node:util";
import type { ProjectAction } from "../../shared/github-rpc";
import type { LocalRepo } from "./contracts";

const git = "/usr/bin/git";
const execute = promisify(execFile);
const environment = {
	PATH: "/usr/bin:/bin",
	HOME: "/dev/null",
	GIT_CONFIG_GLOBAL: "/dev/null",
	GIT_CONFIG_NOSYSTEM: "1",
	GIT_ATTR_NOSYSTEM: "1",
	GIT_TERMINAL_PROMPT: "0",
	GIT_ALLOW_PROTOCOL: "https",
	LANG: "C",
};

export async function checkOrigin({ fullName, path }: LocalRepo) {
	// Read the literal local origin, never a rewritten URL or one inherited from a parent.
	const read = async (...args: string[]) => {
		const { stdout } = await execute(git, args, {
			cwd: path,
			env: { ...environment, GIT_CEILING_DIRECTORIES: dirname(path) },
			timeout: 5000,
			maxBuffer: 16384,
		});
		return stdout.replace(/\n$/, "");
	};
	try {
		if ((await read("rev-parse", "--show-toplevel")) === path) {
			const origin = await read(
				"config",
				"--local",
				"--no-includes",
				"--get-all",
				"remote.origin.url",
			);
			const match =
				/^(?:https:\/\/github\.com\/|git@github\.com:|ssh:\/\/git@github\.com\/)([a-z0-9._-]+\/[a-z0-9._-]+)\/?$/i.exec(
					origin,
				);
			const name = match?.[1].toLowerCase();
			if (
				name === fullName.toLowerCase() ||
				name === `${fullName.toLowerCase()}.git`
			)
				return;
		}
	} catch {
		// Git diagnostics may contain credentials or arbitrary repository text.
	}
	throw new Error(
		"Origem incompatível. Selecione a raiz do clone correto ou desvincule o projeto.",
	);
}

export function openProject(
	path: string,
	action: Extract<ProjectAction, "open" | "finder">,
): Promise<void> {
	return new Promise((resolve, reject) => {
		const args =
			action === "finder" ? ["-R", path] : ["-b", "com.microsoft.VSCode", path];
		const fail = () =>
			reject(
				new Error(
					action === "finder"
						? "Não foi possível mostrar a pasta no Finder."
						: "Não foi possível abrir o VS Code. Instale o aplicativo ou use Mostrar no Finder.",
				),
			);
		const child = spawn("/usr/bin/open", args, {
			stdio: "ignore",
			env: { PATH: environment.PATH },
		});
		child.once("error", fail);
		child.once("close", (code) => (code === 0 ? resolve() : fail()));
	});
}

export function cloneProject(
	repo: LocalRepo,
	token: string | null,
	signal: AbortSignal,
	progress: (value: number) => void,
): Promise<void> {
	const env: NodeJS.ProcessEnv = {
		...environment,
		GIT_CEILING_DIRECTORIES: dirname(repo.path),
	};
	for (const key of [
		"HTTPS_PROXY",
		"HTTP_PROXY",
		"ALL_PROXY",
		"NO_PROXY",
		"https_proxy",
		"http_proxy",
		"all_proxy",
		"no_proxy",
	]) {
		if (process.env[key]) env[key] = process.env[key];
	}
	if (token) {
		// Passed only to Git and its HTTPS transport. Neither argv nor .git/config receives this header.
		env.GIT_CONFIG_COUNT = "1";
		env.GIT_CONFIG_KEY_0 = "http.https://github.com/.extraHeader";
		env.GIT_CONFIG_VALUE_0 = `Authorization: Basic ${Buffer.from(`x-access-token:${token}`).toString("base64")}`;
	}
	return new Promise((resolve, reject) => {
		const child = spawn(
			git,
			[
				"-c",
				"core.hooksPath=/dev/null",
				"-c",
				"credential.helper=",
				"-c",
				"http.followRedirects=false",
				"clone",
				"--progress",
				"--no-recurse-submodules",
				"--template=",
				"--",
				`https://github.com/${repo.fullName}.git`,
				".",
			],
			{
				cwd: repo.path,
				detached: true,
				env,
				stdio: ["ignore", "ignore", "pipe"],
			},
		);
		const stop = () => {
			if (!child.pid) return;
			try {
				process.kill(-child.pid, "SIGKILL");
			} catch {
				child.kill("SIGKILL");
			}
		};
		signal.addEventListener("abort", stop, { once: true });
		child.stderr.on("data", (chunk: Buffer) => {
			const percent = /(?:^|\r|\n)Receiving objects:\s+(\d{1,3})%/.exec(
				chunk.toString(),
			);
			if (percent) progress(Math.min(Number(percent[1]), 100));
		});
		child.once("error", reject);
		child.once("close", (code) => {
			signal.removeEventListener("abort", stop);
			if (code === 0) resolve();
			else reject(new Error("Falha ao clonar."));
		});
	});
}
