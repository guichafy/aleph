import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { alephDataDir, alephHome } from "./paths";

afterEach(() => vi.unstubAllEnvs());

it("keeps the existing session directory when only the legacy home is set", () => {
	vi.stubEnv("ALEPH_HOME", undefined);
	vi.stubEnv("PTOLEMY_HOME", "/tmp/previous");
	expect(alephDataDir()).toBe(join("/tmp/previous", ".ptolomeu"));
});

it("prefers the Aleph home for isolated runs", () => {
	vi.stubEnv("PTOLEMY_HOME", "/tmp/previous");
	vi.stubEnv("ALEPH_HOME", "/tmp/isolated");
	expect(alephHome()).toBe("/tmp/isolated");
	expect(alephDataDir()).toBe(join("/tmp/isolated", ".ptolomeu"));
});
