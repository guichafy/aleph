/** Explicitly opted-in only. One short billed prompt by default, two with ALEPH_IT_DEVIN_MEMORY=1, empty workspace, no MCP. */
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

if (process.env.ALEPH_IT_DEVIN_LIVE !== "1")
	throw Error(
		"Conceda autorização para usar a conta do Devin antes de executar este teste.",
	);
const root = await mkdtemp(join(tmpdir(), "aleph-live-"));
process.env.ALEPH_HOME = root;
const sm = await import("../../../src/bun/claude/session-manager");
const { devinGetAuthStatus } = await import("../../../src/bun/devin/profile");
try {
	assert.equal((await devinGetAuthStatus()).status, "authenticated");
	const marker = `ORBITA-${crypto.randomUUID().slice(0, 8)}`;
	let text = "";
	let finish = "";
	let id = "";
	sm.setSender({
		sendEvent(sessionId, e) {
			if (sessionId !== id) return;
			if (e.type === "tool-permission-request")
				sm.getPermissionGate().reject(e.permissionId);
			if (e.type === "text-delta") text += e.delta;
			if (e.type === "error") console.warn(e.error.message);
			if (e.type === "finish") finish = e.reason;
		},
	});
	async function check() {
		const deadline = Date.now() + 90000;
		while (!finish && Date.now() < deadline) await Bun.sleep(100);
		assert.equal(finish, "completed");
		assert.ok(
			text.includes(marker),
			"A resposta não contém o marcador esperado.",
		);
		const messages = await sm.getSessionMessages(id);
		assert.ok(JSON.stringify(messages[messages.length - 1]).includes(marker));
		finish = "";
		text = "";
	}
	id = await sm.createSession(
		`Sem usar ferramentas, responda apenas ${marker}`,
		{
			agent: "devin",
			skillIds: [],
			mcpServerIds: [],
			builtinCommandNames: [],
			extensionSelections: [],
		},
	);
	await sm.resumeSession(id);
	await check();
	console.log("Devin streaming and persistence OK");
	await sm.shutdownSessions();
	assert.ok((await sm.listSessions())[0]?.sdkSessionId);
	if (process.env.ALEPH_IT_DEVIN_MEMORY === "1") {
		await sm.resumeSession(id);
		await sm.sendMessage("Sem ferramentas, repita sua resposta anterior.");
		await check();
		assert.equal((await sm.getSessionMessages(id)).length, 4);
		console.log("Devin cold resume and history OK");
	} else {
		const { realpath } = await import("node:fs/promises");
		const { devinCommand } = await import("../../../src/bun/devin/profile");
		const { AcpClient } = await import("../../../src/bun/devin/acp");
		const meta = (await sm.listSessions())[0];
		const cwd = await realpath(meta.projectPath);
		const command = await devinCommand(id, cwd);
		const client = new AcpClient({ ...command, cwd });
		try {
			await client.initialize();
			const loaded = await client.open({
				sessionId: meta.sdkSessionId,
				cwd,
				model: meta.model,
				mcpServers: [],
			});
			assert.equal(loaded, meta.sdkSessionId);
			console.log("Devin cold load OK");
		} finally {
			await command.cleanup();
			await client.close();
		}
	}
	await sm.deleteSession(id);
} finally {
	await sm.shutdownSessions();
	await rm(root, { recursive: true, force: true });
}
