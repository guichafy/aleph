import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { extensionRequestHandlers } from "./ui-service";

test("all three schemas consume the same extension request contract and expose no plaintext v1 methods", () => {
	const root = resolve(import.meta.dirname, "../../..");
	for (const path of [
		"src/bun/rpc.ts",
		"src/mainview/providers/rpc.ts",
		"src/chatview/rpc.ts",
	]) {
		const source = readFileSync(resolve(root, path), "utf8");
		expect(source.replace(/\s+/g, " ")).toMatch(
			/type SharedRequests = DevinRequests & ExtensionRequests & PaletteRequests & GitHubRequests;/,
		);
		expect(source).toMatch(/requests: SharedRequests &/);
		expect(source).not.toMatch(/agent(?:List|Save)McpServers/);
		expect(source).toMatch(/"extensions"/);
	}
	const text = readFileSync(
		resolve(root, "src/shared/extension-rpc.ts"),
		"utf8",
	);
	// TypeScript 7 (native) ships no JS compiler API, so read the members
	// from the Biome-formatted source: one tab of indent marks a top-level
	// member of the ExtensionRequests type literal.
	const body = text.match(
		/^export type ExtensionRequests = \{\n([\s\S]*?)^\};/m,
	);
	expect(body).not.toBeNull();
	const members = [...(body?.[1] ?? "").matchAll(/^\t(\w+): /gm)].map(
		(m) => m[1],
	);
	expect(members.sort()).toEqual(
		[
			...Object.keys(extensionRequestHandlers),
			"agentSessionCommands",
			"agentSessionResources",
			"agentSessionConfiguration",
			"agentSessionSetConfiguration",
		].sort(),
	);
});
