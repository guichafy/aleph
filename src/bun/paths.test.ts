import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { alephDataDir, alephHome } from "./paths";

afterEach(() => vi.unstubAllEnvs());

it("uses the Aleph home override for isolated runs", () => {
	vi.stubEnv("ALEPH_HOME", "/tmp/isolated");
	expect(alephHome()).toBe("/tmp/isolated");
	expect(alephDataDir()).toBe(join("/tmp/isolated", ".aleph"));
});

it("ignores the retired Ptolemy home override", () => {
	vi.stubEnv("ALEPH_HOME", undefined);
	vi.stubEnv("PTOLEMY_HOME", "/tmp/previous");
	expect(alephHome()).not.toBe("/tmp/previous");
});

it("moves a legacy data directory into the Aleph root", () => {
	const home = mkdtempSync(join(tmpdir(), "aleph-upgrade-"));
	vi.stubEnv("ALEPH_HOME", home);
	try {
		mkdirSync(join(home, ".ptolomeu", "sessions"), { recursive: true });
		expect(alephDataDir()).toBe(join(home, ".aleph"));
		expect(existsSync(join(home, ".ptolomeu"))).toBe(false);
		expect(existsSync(join(home, ".aleph", "sessions"))).toBe(true);
	} finally {
		rmSync(home, { recursive: true, force: true });
	}
});
