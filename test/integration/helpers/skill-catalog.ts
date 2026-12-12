/**
 * Whether serialized model requests carry a Skill in the agent's catalog.
 *
 * Claude and Codex CLIs up to 0.17x list each Skill with its description,
 * so the description sentinel is enough. Codex 0.177+ lists only
 * `name: (file: <aliased path>)` (`ns:name` for package Skills) and the
 * model reads SKILL.md on demand, so the description never reaches the
 * request. Matching the catalog entry keeps selected-vs-unselected
 * assertions meaningful on both formats: a bare substring of the name
 * would also match prose and unrelated Skills (`*-selected`).
 */
export function skillListed(
	serialized: string,
	name: string,
	description: string,
): boolean {
	if (serialized.includes(description)) return true;
	const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
	return new RegExp(`[\\s:]${escaped}: \\(file: `).test(serialized);
}
