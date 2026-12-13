import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { alephDataDir, alephHome } from "./paths";

afterEach(() => vi.unstubAllEnvs());

it("accepts the legacy home override for new installations", () => {
	vi.stubEnv("ALEPH_HOME", undefined);
	vi.stubEnv("PTOLEMY_HOME", "/tmp/previous");
	expect(alephDataDir()).toBe(join("/tmp/previous", ".aleph"));
});

it("prefers the Aleph home for isolated runs", () => {
	vi.stubEnv("PTOLEMY_HOME", "/tmp/previous");
	vi.stubEnv("ALEPH_HOME", "/tmp/isolated");
	expect(alephHome()).toBe("/tmp/isolated");
	expect(alephDataDir()).toBe(join("/tmp/isolated", ".aleph"));
});

it("preserves existing workspaces and prefers an established Aleph root", () => {
	const home = mkdtempSync(join(tmpdir(), "aleph-upgrade-"));
	vi.stubEnv("ALEPH_HOME", home);
	try {
		mkdirSync(join(home, ".ptolomeu"));
		expect(alephDataDir()).toBe(join(home, ".ptolomeu"));
		mkdirSync(join(home, ".aleph"));
		expect(alephDataDir()).toBe(join(home, ".aleph"));
	} finally {
		rmSync(home, { recursive: true, force: true });
	}
});
