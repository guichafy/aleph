import { execFile } from "node:child_process";
import {
	closeSync,
	constants,
	fstatSync,
	openSync,
	readFileSync,
	writeSync,
} from "node:fs";
import { lstat, realpath, unlink } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join } from "node:path";
import { promisify } from "node:util";

const invalid = () =>
	new Error("Não foi possível isolar a autenticação do Devin.");
const missing = (error: unknown) =>
	(error as NodeJS.ErrnoException).code === "ENOENT";

async function credentials(data: string) {
	const path = join(data, "devin", "credentials.toml");
	try {
		const info = await lstat(path);
		if (
			!info.isFile() ||
			info.uid !== process.getuid?.() ||
			info.size > 16384 ||
			!info.size ||
			info.nlink !== 1 ||
			(await realpath(path)) !== path
		)
			throw invalid();
		return path;
	} catch (error) {
		if (missing(error)) return;
		throw invalid();
	}
}

// A private login is needed only if the installed CLI's credentials cannot
// be separated safely. Never import its config, hooks, plugins or MCP state.
export async function loginProfile(root: string) {
	const fallback = join(root, "auth");
	const local = await credentials(fallback);
	if (local) return { data: fallback, source: local, isolated: true };
	const xdg = process.env.XDG_DATA_HOME;
	const data =
		xdg && isAbsolute(xdg) ? xdg : join(homedir(), ".local", "share");
	try {
		const source = await credentials(data);
		return { data, source, isolated: false };
	} catch {
		return { data: fallback, source: undefined, isolated: true };
	}
}

// The agent and its children never receive permission to open the source.
// The CLI reads this file multiple times during initialization. A nonblocking
// FIFO serves those reads without persisting a second copy. Its parent isn't
// writable inside the sandbox. The CLI still reads credentials during
// session/new and session/load. Revoke the channel before session/prompt.
export async function authChannel(data: string, source?: string) {
	const path = join(data, "devin", "credentials.toml");
	const stale = await lstat(path).catch((error) => {
		if (!missing(error)) throw invalid();
	});
	if (stale) {
		if (!stale.isFIFO()) throw invalid();
		await unlink(path);
	}
	if (!source) return async () => {};
	await promisify(execFile)("/usr/bin/mkfifo", ["-m", "600", path], {
		timeout: 3000,
	});
	let failed = false;
	const timer = setInterval(() => {
		let out: number | undefined;
		try {
			out = openSync(
				path,
				constants.O_NONBLOCK | constants.O_NOFOLLOW | constants.O_WRONLY,
			);
			if (!fstatSync(out).isFIFO()) throw invalid();
			const fd = openSync(
				source,
				constants.O_NOFOLLOW | constants.O_NONBLOCK | constants.O_RDONLY,
			);
			try {
				const meta = fstatSync(fd);
				if (
					!meta.isFile() ||
					meta.size > 16384 ||
					meta.uid !== process.getuid?.() ||
					meta.nlink !== 1
				)
					throw invalid();
				const bytes = readFileSync(fd);
				try {
					if (writeSync(out, bytes) !== bytes.length) throw invalid();
				} finally {
					bytes.fill(0);
				}
			} finally {
				closeSync(fd);
			}
		} catch (error) {
			if ((error as NodeJS.ErrnoException).code !== "ENXIO") {
				failed = true;
				clearInterval(timer);
			}
		} finally {
			if (out !== undefined) closeSync(out);
		}
	}, 20);
	return async () => {
		clearInterval(timer);
		await unlink(path);
		if (failed) throw invalid();
	};
}
