import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isHotkey } from "../shared/local-settings";
import { PaletteShortcut } from "./palette-hotkey";

describe("Atalho global da paleta", () => {
	let root: string;
	beforeEach(async () => {
		root = await mkdtemp(join(tmpdir(), "aleph-shortcut-"));
		vi.stubEnv("ALEPH_HOME", root);
	});
	afterEach(async () => {
		vi.unstubAllEnvs();
		await rm(root, { recursive: true, force: true });
	});
	it("preserva um atalho funcional em conflito e restaura após reiniciar", async () => {
		const register = vi.fn((key: string) => key !== "control-option");
		const changed = vi.fn();
		const shortcut = new PaletteShortcut(register, changed);
		await shortcut.start();
		expect(shortcut.get()).toEqual({ key: "cmd-shift", available: true });
		expect(isHotkey("constructor")).toBe(false);
		expect(await shortcut.set("cmd-option")).toEqual({
			key: "cmd-option",
			available: true,
		});
		expect(await shortcut.set("control-option")).toMatchObject({
			key: "cmd-option",
			available: true,
			error: expect.any(String),
		});
		expect(changed).toHaveBeenCalledTimes(2);
		const second = new PaletteShortcut(register, changed);
		await second.start();
		expect(second.get()).toEqual({ key: "cmd-option", available: true });
	});
	it("permite tentar novamente e volta ao atalho anterior se não puder persistir", async () => {
		const register = vi.fn().mockReturnValueOnce(false).mockReturnValue(true);
		const shortcut = new PaletteShortcut(register, vi.fn());
		await shortcut.start();
		expect(shortcut.get().available).toBe(false);
		expect((await shortcut.set("cmd-shift")).available).toBe(true);
		await writeFile(join(root, "blocked"), "");
		vi.stubEnv("ALEPH_HOME", join(root, "blocked"));
		expect(await shortcut.set("cmd-control")).toMatchObject({
			key: "cmd-shift",
			error: expect.any(String),
		});
		expect(register).toHaveBeenLastCalledWith("cmd-shift");
	});
});
