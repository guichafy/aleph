import { expect, test } from "bun:test";
import {
	mkdir,
	mkdtemp,
	readFile,
	realpath,
	rm,
	writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("Devin isolates session state, conversations and MCP through ACP", async () => {
	const home = await realpath(await mkdtemp(join(tmpdir(), "aleph-devin-")));
	try {
		await mkdir(join(home, "data", "devin"), { recursive: true });
		await writeFile(
			join(home, "data", "devin", "credentials.toml"),
			"fixture-only",
			{ mode: 0o600 },
		);
		await writeFile(
			join(home, "devin"),
			"#!/bin/sh\nexec '" +
				process.execPath +
				"' -e '" +
				(
					await readFile("test/integration/helpers/devin-fixture.mjs", "utf8")
				).replace(/'/g, "'\\''") +
				"'",
			{ mode: 0o700 },
		);
		const child = Bun.spawn(
			[process.execPath, "test/integration/helpers/devin-session.ts"],
			{
				stdout: "pipe",
				stderr: "pipe",
				env: {
					PATH: process.env.PATH,
					HOME: home,
					XDG_DATA_HOME: join(home, "data"),
					ALEPH_HOME: home,
					ALEPH_DEVIN_PATH: join(home, "devin"),
				},
			},
		);
		const [out, err, code] = await Promise.all([
			new Response(child.stdout).text(),
			new Response(child.stderr).text(),
			child.exited,
		]);
		if (code) throw Error(out + err);
		expect(out).toContain("DEVIN_OK");
	} finally {
		await rm(home, { recursive: true, force: true });
	}
}, 60000);
