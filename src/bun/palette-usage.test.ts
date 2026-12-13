import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PaletteHistory, usageId } from "./palette-usage";

let dir: string;
let history: PaletteHistory;
const id = usageId("app", "/Applications/Calendário.app");
const url = usageId("bookmark", "https://example.test/private");
beforeEach(async () => {
	dir = await mkdtemp(join(tmpdir(), "aleph-history-"));
	history = new PaletteHistory(dir);
	vi.useFakeTimers({ toFake: ["Date"] });
});
afterEach(async () => {
	vi.useRealTimers();
	await rm(dir, { recursive: true, force: true });
});
it("restores only opaque choices and ranks exact abbreviations independently", async () => {
	await Promise.all([
		history.record(id, "calend"),
		history.record(url, "c"),
		history.record(id, "calend"),
	]);
	const fresh = new PaletteHistory(dir);
	expect((await fresh.read("calend")).scores).toEqual({
		[id]: { frequency: 2, affinity: 2 },
		[url]: { frequency: 1, affinity: 0 },
	});
	expect((await fresh.read("c")).scores[url].affinity).toBe(1);
	const contents = await readFile(join(dir, "palette-usage.json"), "utf8");
	expect(contents).not.toMatch(
		/Applications|Calendário|calend|example\.test|private/,
	);
});
it("decays with a weekly half-life and stops using expired choices", async () => {
	await history.record(id, "ca");
	vi.setSystemTime(Date.now() + 7 * 86400000);
	expect((await history.read("ca")).scores[id].frequency).toBe(0.5);
	vi.setSystemTime(Date.now() + 23 * 86400000);
	expect((await history.read("ca")).scores).toEqual({});
});
it("serializes disable and clear against concurrent selections across restarts", async () => {
	await Promise.all([
		history.record(id, "ca"),
		history.configure({ enabled: false }),
		history.record(url, "secret url"),
	]);
	const fresh = new PaletteHistory(dir);
	expect(await fresh.read("ca")).toEqual({ enabled: false, scores: {} });
	await fresh.configure({ enabled: true });
	await fresh.record(id, "ca");
	await fresh.configure({ clear: true });
	expect(await new PaletteHistory(dir).read("ca")).toEqual({
		enabled: true,
		scores: {},
	});
});
it("fails closed on damaged data and rejects raw IDs", async () => {
	await writeFile(join(dir, "palette-usage.json"), "bad json");
	expect((await history.read("")).enabled).toBe(false);
	await history.configure({ enabled: true });
	await history.record("https://example.test/private", "abc");
	expect((await history.read("")).scores).toEqual({});
});
