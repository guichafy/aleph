import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterEach, beforeEach, expect, it } from "vitest";

const version = "1.2.3";
const name = `aleph-${version}-macos-arm64.zip`;
const digest = createHash("sha256").update("signed bytes").digest("hex");
let dir: string;

beforeEach(() => {
	dir = mkdtempSync(join(tmpdir(), "aleph-release-"));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function run(
	script: string,
	args: string[] = [],
	env: Record<string, string> = {},
) {
	return spawnSync("bash", [resolve("scripts/release", script), ...args], {
		cwd: dir,
		encoding: "utf8",
		env: {
			PATH: "/usr/bin:/bin",
			RUNNER_TEMP: dir,
			ALEPH_RELEASE_VERSION: version,
			ALEPH_RELEASE_DIGEST: digest,
			...env,
		},
	});
}

it("stops before signing or submitting when a secret is absent", () => {
	for (const [script, key] of [
		["sign.sh", "APPLE_P12_BASE64"],
		["notarize.sh", "APPLE_API_KEY_BASE64"],
	]) {
		const result = run(script, [], { [key]: "secret-sentinel" });
		expect(result.status).toBe(1);
		expect(result.stderr).toMatch(/Missing/);
		expect(result.stderr + result.stdout).not.toContain("secret-sentinel");
	}
});

it("only tags the single archive already verified for the planned version", () => {
	const check = (v = version) => run("verify.sh", [v, "--check-digest"]).status;
	expect(check()).toBe(1);
	writeFileSync(join(dir, name), "signed bytes");
	expect(check()).toBe(0);
	expect(check("1.2.4")).toBe(1);
	writeFileSync(join(dir, name), "modified");
	expect(check()).toBe(1);
	writeFileSync(join(dir, name), "signed bytes");
	writeFileSync(join(dir, "aleph-other-macos-arm64.zip"), "extra");
	expect(check()).toBe(1);
});
