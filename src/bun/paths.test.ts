import { join } from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { alephDataDir, alephHome } from "./paths";

afterEach(() => vi.unstubAllEnvs());

it("uses the Aleph home override for isolated runs", () => {
	vi.stubEnv("ALEPH_HOME", "/tmp/isolated");
	expect(alephHome()).toBe("/tmp/isolated");
	expect(alephDataDir()).toBe(join("/tmp/isolated", ".aleph"));
});
