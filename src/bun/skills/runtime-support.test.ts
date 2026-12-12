import { describe, expect, test } from "vitest";
import { assertSkillSelectionSupport } from "./runtime-support";

describe("native Skill selection runtime support", () => {
	test.each([
		["claude", "2.1.327.b3b (Claude Code)"],
		["codex", "codex-cli 0.166.0"],
		["claude", "2.2.0 (Claude Code)"],
	] as const)("accepts verified or newer %s CLI %s", async (agent, version) => {
		await expect(
			assertSkillSelectionSupport(agent, "/cli", async () => version),
		).resolves.toBeUndefined();
	});
	test.each([
		["claude", "2.1.326 (Claude Code)"],
		["codex", "codex-cli 0.165.0"],
		["codex", "unknown"],
	] as const)(
		"rejects unverified %s CLI %s before selection can leak",
		async (agent, version) => {
			await expect(
				assertSkillSelectionSupport(agent, "/cli", async () => version),
			).rejects.toThrow(
				agent === "claude"
					? /Atualize o Claude Code para 2\.1\.327.*retomar conversas/
					: /Atualize o Codex.*seleção de Skills/,
			);
		},
	);
});
