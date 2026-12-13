import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { lstat, realpath } from "node:fs/promises";
import { basename, join, sep } from "node:path";
import type { FileMatch } from "../shared/local-settings";
import { alephHome } from "./paths";
import { loadSettings } from "./settings";

const UNAVAILABLE =
	"Não foi possível consultar o Spotlight. Verifique o índice e o acesso às pastas.";
const LIMIT = 20;
const MAX_CANDIDATES = LIMIT * 4;

// NUL-delimited names preserve embedded line breaks. Stop the process as soon
// as we have a bounded candidate set, even when Spotlight has thousands of hits.
export function spotlight(
	scope: string,
	term: string,
	signal: AbortSignal,
): Promise<string[]> {
	return new Promise((resolve, reject) => {
		const child = spawn(
			"/usr/bin/mdfind",
			["-0", "-onlyin", scope, "-name", term],
			{
				signal,
				stdio: ["ignore", "pipe", "ignore"],
				timeout: 3000,
			},
		);
		const names: string[] = [];
		let rest = "";
		child.stdout.setEncoding("utf8");
		child.stdout.on("data", (chunk: string) => {
			const parts = (rest + chunk).split("\0");
			rest = parts.pop() ?? "";
			names.push(...parts.slice(0, MAX_CANDIDATES - names.length));
			if (names.length >= MAX_CANDIDATES || rest.length > 4096) child.kill();
		});
		child.once("error", () => reject(new Error(UNAVAILABLE)));
		child.once("close", (code) => {
			if (!signal.aborted && (code === 0 || names.length >= MAX_CANDIDATES))
				resolve(names);
			else reject(new Error(UNAVAILABLE));
		});
	});
}

async function scopes() {
	const { plugins, local } = await loadSettings();
	if (!plugins.enabledOrder.includes("general") || !local?.files) return [];
	const home = await realpath(alephHome());
	const roots = [
		...(local.documents ? ["Documents"] : []),
		...(local.downloads ? ["Downloads"] : []),
	];
	const allowed: string[] = [];
	for (const root of roots) {
		const path = join(home, root);
		// A symlink in place of an allowed root cannot expand the search.
		if ((await lstat(path).catch(() => null))?.isDirectory())
			allowed.push(path);
	}
	return allowed;
}
function fold(value: string) {
	return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
type Candidate = {
	file: FileMatch;
	root: string;
	device: bigint;
	inode: bigint;
};
async function inspect(path: string, root: string): Promise<Candidate | null> {
	if (
		!path.startsWith(root + sep) ||
		path
			.slice(root.length + 1)
			.split(sep)
			.some((part) => part.startsWith("."))
	)
		return null;
	try {
		if ((await realpath(path)) !== path) return null;
		const stat = await lstat(path, { bigint: true });
		if (!stat.isDirectory() && !stat.isFile()) return null;
		return {
			file: {
				id: randomUUID(),
				name: basename(path),
				path,
				directory: stat.isDirectory(),
			},
			root,
			device: stat.dev,
			inode: stat.ino,
		};
	} catch {
		return null;
	}
}

export class LocalFiles {
	private current?: { id: string; controller: AbortController };
	private results = new Map<string, Candidate>();
	constructor(private query = spotlight) {}
	cancel(requestId: string) {
		if (!this.current || this.current.id !== requestId) return false;
		this.current.controller.abort();
		return true;
	}
	async search(requestId: string, term: string) {
		this.current?.controller.abort();
		this.results.clear();
		if (
			typeof term !== "string" ||
			typeof requestId !== "string" ||
			!requestId ||
			requestId.length > 64
		)
			return [];
		const name = term.trim();
		if (
			!name ||
			name.startsWith("-") ||
			name.length > 120 ||
			/[\p{Cc}/*?]/u.test(name)
		)
			return [];
		const controller = new AbortController();
		this.current = { id: requestId, controller };
		const { signal } = controller;
		try {
			const roots = await scopes();
			if (signal.aborted) return [];
			if (!roots.length) throw new Error(UNAVAILABLE);
			const folded = fold(name);
			const batches = await Promise.allSettled(
				roots.map(async (root) => {
					const paths = await this.query(root, name, signal);
					const accepted: Candidate[] = [];
					for (const path of new Set(paths)) {
						if (signal.aborted || accepted.length === LIMIT) break;
						if (!fold(basename(path)).includes(folded)) continue;
						const item = await inspect(path, root);
						if (item) accepted.push(item);
					}
					return accepted;
				}),
			);
			if (signal.aborted) return [];
			if (batches.every((b) => b.status === "rejected"))
				throw new Error(UNAVAILABLE);
			// Permissions can change while mdfind is running.
			const allowed = await scopes();
			if (signal.aborted) return [];
			const items = batches
				.flatMap((b) => (b.status === "fulfilled" ? b.value : []))
				.filter((item) => allowed.includes(item.root))
				.sort((a, b) =>
					a.file.name.localeCompare(b.file.name, "pt-BR", { numeric: true }),
				)
				.slice(0, LIMIT);
			for (const item of items) this.results.set(item.file.id, item);
			return items.map((item) => item.file);
		} finally {
			if (this.current?.controller === controller) this.current = undefined;
		}
	}
	// Resolve only a live result, after rechecking scope and identity. An RPC
	// caller cannot supply an arbitrary path or reopen an expired result.
	async resolve(id: string): Promise<string | null> {
		const item = this.results.get(id);
		if (!item || !(await scopes()).includes(item.root)) return null;
		const now = await inspect(item.file.path, item.root);
		if (
			this.results.get(id) !== item ||
			now?.inode !== item.inode ||
			now.device !== item.device
		)
			return null;
		return item.file.path;
	}
}
