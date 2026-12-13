import { createHash, createHmac, randomBytes, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { PaletteUsage } from "../shared/palette-rpc";
import { alephDataDir } from "./paths";

const DAY = 86400000;
const LIMIT = 512;
const digest = /^[a-f0-9]{64}$/;
type Choice = { id: string; alias: string; at: number };
interface History {
	enabled: boolean;
	key: string;
	choices: Choice[];
}

export function usageId(kind: "app" | "bookmark", value: string) {
	return createHash("sha256")
		.update(kind)
		.update("\0")
		.update(value)
		.digest("hex");
}

function empty(enabled: boolean): History {
	return { enabled, key: randomBytes(32).toString("hex"), choices: [] };
}

function aliasFor(history: History, abbreviation: string) {
	if (
		typeof abbreviation !== "string" ||
		!/^[a-z0-9]{1,12}$/.test(abbreviation)
	)
		return "";
	return createHmac("sha256", history.key).update(abbreviation).digest("hex");
}

function recent(choices: Choice[], now: number) {
	return choices
		.slice(-LIMIT)
		.filter(
			(c) =>
				c &&
				typeof c.id === "string" &&
				digest.test(c.id) &&
				typeof c.alias === "string" &&
				(!c.alias || digest.test(c.alias)) &&
				Number.isSafeInteger(c.at) &&
				c.at <= now &&
				now - c.at < 30 * DAY,
		);
}

// All writes, including clear/disable, share one queue. Only publish a new
// snapshot after the atomic rename succeeds.
export class PaletteHistory {
	private current?: History;
	private queue = Promise.resolve();
	constructor(private readonly dir: string) {}
	private get file() {
		return join(this.dir, "palette-usage.json");
	}
	private async load() {
		if (this.current) return this.current;
		try {
			const data = JSON.parse(await readFile(this.file, "utf8"));
			if (
				typeof data?.enabled !== "boolean" ||
				typeof data.key !== "string" ||
				!digest.test(data.key) ||
				!Array.isArray(data.choices)
			)
				return empty(false);
			return {
				enabled: data.enabled,
				key: data.key,
				choices: data.enabled ? recent(data.choices, Date.now()) : [],
			};
		} catch (err) {
			return empty((err as NodeJS.ErrnoException).code === "ENOENT");
		}
	}
	private update(change: (h: History) => History | null) {
		const pending = this.queue.then(async () => {
			const old = this.current ?? (await this.load());
			const next = change(old);
			if (!next) {
				this.current = old;
				return;
			}
			await mkdir(this.dir, { recursive: true, mode: 0o700 });
			const tmp = `${this.file}.${randomUUID()}`;
			try {
				await writeFile(tmp, JSON.stringify(next), { mode: 0o600, flag: "wx" });
				await rename(tmp, this.file);
				this.current = next;
			} catch (err) {
				await unlink(tmp).catch(() => {});
				throw err;
			}
		});
		this.queue = pending.catch(() => {});
		return pending;
	}
	configure(options: { enabled: boolean } | { clear: true }) {
		return this.update((h) => {
			if ("clear" in options && options.clear === true) return empty(h.enabled);
			if ("enabled" in options && typeof options.enabled === "boolean")
				return options.enabled === h.enabled ? null : empty(options.enabled);
			throw new Error("Preferência inválida");
		});
	}
	record(id: string, abbreviation: string) {
		return this.update((h) => {
			if (!h.enabled || typeof id !== "string" || !digest.test(id)) return null;
			const at = Date.now();
			return {
				...h,
				choices: recent(
					[...h.choices, { id, alias: aliasFor(h, abbreviation), at }],
					at,
				),
			};
		});
	}
	async read(abbreviation: string): Promise<PaletteUsage> {
		if (!this.current) await this.update(() => null);
		await this.queue;
		const h = this.current!;
		const now = Date.now();
		const scores: PaletteUsage["scores"] = {};
		const alias = aliasFor(h, abbreviation);
		for (const choice of recent(h.choices, now)) {
			scores[choice.id] ??= { frequency: 0, affinity: 0 };
			const score = scores[choice.id];
			const weight = 2 ** (-(now - choice.at) / (7 * DAY));
			score.frequency += weight;
			if (alias && alias === choice.alias) score.affinity += weight;
		}
		return { enabled: h.enabled, scores };
	}
}
let store: PaletteHistory | undefined;
export function paletteHistory() {
	store ??= new PaletteHistory(alephDataDir());
	return store;
}
