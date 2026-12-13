import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { configureLocalAgents } from "./local-agents";

const mocks = await configureLocalAgents(
	process.env.ALEPH_HOME!,
	process.cwd(),
);
const sm = await import("../../../src/bun/claude/session-manager");

import { mcpRegistry } from "../../../src/bun/mcp/registry";

const opts = {
	agent: "devin" as const,
	skillIds: [],
	extensionSelections: [],
	builtinCommandNames: [],
	mcpServerIds: [],
};
await assert.rejects(sm.createSession("a", { ...opts, skillIds: ["other"] }));
await assert.rejects(
	sm.createSession("a", { ...opts, mcpServerIds: ["missing"] }),
);
await assert.rejects(sm.createSession("a", { ...opts, projectId: "other" }));
assert.deepEqual(await sm.listProjects(), []);
for (const name of ["alpha", "beta"]) {
	await mcpRegistry.saveEditable({
		name,
		id: name,
		transport: "stdio",
		command: "/usr/bin/false",
		defaults: { codex: true, claude: true },
	});
}
const a = await sm.createSession("First", { ...opts, mcpServerIds: ["alpha"] });
await mcpRegistry.remove("alpha");
const b = await sm.createSession("Second", opts);
const sessions = await sm.listSessions();
const first = sessions.find((s) => s.id === a);
const second = sessions.find((s) => s.id === b);
assert.ok(first && second);
assert.notEqual(first.projectId, second.projectId);
assert.equal(first.agent, "devin");
assert.deepEqual(first.mcpServerIds, ["alpha"]);
assert.deepEqual(second.mcpServerIds, []);
assert.equal(first.sdkSessionId, "");
assert.equal(JSON.stringify(sessions).includes("/usr/bin/false"), false);
assert.deepEqual(await sm.getSessionCommands(a), []);
assert.equal((await sm.getSessionResources(a)).mcpCount, 1);
const config = await sm.getSessionConfiguration(a);
assert.deepEqual(
	config.servers.map((s) => s.name),
	["alpha"],
);
await assert.rejects(sm.setSessionConfiguration(a, 0, opts));
const events: import("../../../src/shared/agent-protocol").AgentEvent[] = [];
let otherId = "";
sm.setSender({
	sendEvent(id, e) {
		assert.equal(id === a || id === b || id === otherId, true);
		events.push(e);
		if (e.type === "tool-permission-request" && id === otherId) {
			sm.getPermissionGate().approve(e.permissionId, "allow");
			return;
		}
		if (e.type === "tool-permission-request") {
			assert.equal(
				sm
					.getPermissionGate()
					.approve(e.permissionId, "always-allow-this-session"),
				false,
			);
			sm.getPermissionGate().approve(e.permissionId, "allow");
		}
	},
});
async function turn(action: () => Promise<unknown>, reason = "completed") {
	events.length = 0;
	await action();
	const deadline = Date.now() + 12000;
	while (!events.some((e) => e.type === "finish") && Date.now() < deadline)
		await Bun.sleep(20);
	assert.deepEqual(
		events.filter((e) => e.type === "finish").map((e) => e.reason),
		[reason],
		JSON.stringify(events),
	);
}
await turn(() => sm.resumeSession(b));
assert.equal((await sm.getSessionMessages(b)).length, 2);
await sm.resumeSession(a);
await turn(() => sm.sendMessage("check"));
assert.ok(events.some((e) => e.type === "tool-permission-request"));
assert.deepEqual(
	events.filter((e) => e.type === "text-delta").map((e) => e.delta),
	["new:alpha"],
);
await sm.shutdownSessions();
await sm.resumeSession(a);
await turn(() => sm.sendMessage("again"));
assert.deepEqual(
	events.filter((e) => e.type === "text-delta").map((e) => e.delta),
	["load:alpha"],
);
assert.equal(
	(await sm.listSessions()).find((s) => s.id === a)?.sdkSessionId,
	"test-acp-id",
);
assert.equal((await sm.getSessionMessages(a)).length, 5);
await turn(async () => {
	await sm.sendMessage("stop");
	const until = Date.now() + 10000;
	while (!events.some((e) => e.type === "text-delta") && Date.now() < until)
		await Bun.sleep(20);
	assert.equal(await sm.stopGeneration(), true);
}, "cancelled");
for (const agent of ["claude", "codex"] as const) {
	otherId = await sm.createSession("Responda só: oi", { ...opts, agent });
	await turn(
		() => sm.resumeSession(otherId),
		agent === "claude" ? "success" : "completed",
	);
	assert.equal(sm.getActiveSessionId(), otherId);
	await sm.resumeSession(a);
	assert.equal(sm.getActiveSessionId(), a);
	await turn(() => sm.sendMessage("back"));
	assert.deepEqual(
		events.filter((e) => e.type === "text-delta").map((e) => e.delta),
		["load:alpha"],
	);
	await sm.deleteSession(otherId);
}
await writeFile(join(first.projectPath, "lost"), "1");
await turn(() => sm.sendMessage("lost"), "error");
assert.ok(
	events.some(
		(e) => e.type === "error" && e.error.code === "devin-session-lost",
	),
);
assert.equal(sm.getPermissionGate().pendingRequests().length, 0);
await sm.resumeSession(b);
const images = [{ mimeType: "image/png", data: "iVBORw==" }];
await assert.rejects(
	sm.sendMessage("bad", { devin: { sessionId: a, images } }),
);
await assert.rejects(
	sm.sendMessage("bad", {
		devin: { sessionId: b, images: [{ mimeType: "text/plain", data: "aGk=" }] },
	}),
);
await turn(() => sm.sendMessage("image", { devin: { sessionId: b, images } }));
assert.equal(
	JSON.stringify(await sm.getSessionMessages(b)).includes("iVBORw=="),
	false,
);
await sm.deleteSession(a);
await sm.deleteSession(b);
assert.equal((await sm.listProjects()).length, 0);
await sm.shutdownSessions();
mocks.stop();
console.log("DEVIN_OK");
