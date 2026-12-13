import {
	existsSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { migrateLegacyDataDir } from "./legacy-data";

let home: string;
const legacy = () => join(home, ".ptolomeu");
const current = () => join(home, ".aleph");
const write = (path: string, content: string) => {
	mkdirSync(dirname(path), { recursive: true });
	writeFileSync(path, content);
};
const read = (path: string) => readFileSync(path, "utf8");

beforeEach(() => {
	home = mkdtempSync(join(tmpdir(), "aleph-legacy-"));
});
afterEach(() => rmSync(home, { recursive: true, force: true }));

describe("migrateLegacyDataDir", () => {
	it("does nothing without legacy data", () => {
		expect(migrateLegacyDataDir(home, ".aleph")).toBe(".aleph");
		expect(existsSync(current())).toBe(false);
	});

	it("keeps an established Aleph root and leaves legacy data alone", () => {
		mkdirSync(current());
		write(join(legacy(), "sessions", "index.json"), "{}");
		expect(migrateLegacyDataDir(home, ".aleph")).toBe(".aleph");
		expect(existsSync(join(legacy(), "sessions", "index.json"))).toBe(true);
	});

	it("rewrites stored absolute paths in Aleph's own records", () => {
		const old = join(legacy(), "projects", "p-1");
		write(
			join(legacy(), "projects", "index.json"),
			JSON.stringify({ projects: [{ path: old }] }),
		);
		write(
			join(legacy(), "sessions", "s-1", "messages.json"),
			JSON.stringify({ cwd: old, other: `${legacy()}x` }),
		);
		write(join(legacy(), "projects", "p-1", "notes.json"), `"${old}"`);
		write(join(legacy(), "broken.json"), `{ "${old}"`);

		migrateLegacyDataDir(home, ".aleph");

		const moved = join(current(), "projects", "p-1");
		expect(JSON.parse(read(join(current(), "projects", "index.json")))).toEqual(
			{ projects: [{ path: moved }] },
		);
		expect(
			JSON.parse(read(join(current(), "sessions", "s-1", "messages.json"))),
		).toEqual({ cwd: moved, other: `${legacy()}x` });
		// Workspace content and unparsable files are left byte for byte.
		expect(read(join(moved, "notes.json"))).toBe(`"${old}"`);
		expect(read(join(current(), "broken.json"))).toBe(`{ "${old}"`);
		expect(existsSync(join(current(), ".legacy-migration"))).toBe(false);
	});

	it("moves generated workspace resources to a backup and keeps DATA", () => {
		const workspace = join(legacy(), "projects", "p-1");
		const managed = join(workspace, ".ptolemy");
		write(
			join(managed, "codex-managed-skills.json"),
			JSON.stringify(["my-skill", "../escape"]),
		);
		write(join(workspace, ".agents", "skills", "my-skill", "SKILL.md"), "x");
		write(join(workspace, ".agents", "skills", "mine", "SKILL.md"), "user");
		write(join(managed, "claude-harness", "skills", "a", "SKILL.md"), "a");
		write(
			join(managed, "extensions", "ptolemy-0123456789abcdef-data", "db"),
			"data",
		);
		write(join(workspace, "piada.txt"), "haha");

		migrateLegacyDataDir(home, ".aleph");

		const moved = join(current(), "projects", "p-1");
		const backup = join(current(), "legacy-workspaces", "p-1");
		expect(existsSync(join(moved, ".ptolemy"))).toBe(false);
		expect(existsSync(join(moved, ".agents", "skills", "my-skill"))).toBe(
			false,
		);
		expect(read(join(moved, ".agents", "skills", "mine", "SKILL.md"))).toBe(
			"user",
		);
		expect(
			read(
				join(
					moved,
					".aleph",
					"extensions",
					"aleph-0123456789abcdef-data",
					"db",
				),
			),
		).toBe("data");
		expect(read(join(moved, "piada.txt"))).toBe("haha");
		expect(read(join(backup, "agents-skills", "my-skill", "SKILL.md"))).toBe(
			"x",
		);
		expect(
			read(
				join(backup, "managed", "claude-harness", "skills", "a", "SKILL.md"),
			),
		).toBe("a");
	});

	it("resumes an interrupted migration after the directory moved", () => {
		write(join(current(), ".legacy-migration"), "");
		write(
			join(current(), "projects", "index.json"),
			JSON.stringify({ path: join(legacy(), "projects", "p") }),
		);
		write(join(current(), "projects", "p", ".ptolemy", "x.json"), "[]");

		migrateLegacyDataDir(home, ".aleph");

		expect(JSON.parse(read(join(current(), "projects", "index.json")))).toEqual(
			{ path: join(current(), "projects", "p") },
		);
		expect(existsSync(join(current(), "projects", "p", ".ptolemy"))).toBe(
			false,
		);
		expect(existsSync(join(current(), ".legacy-migration"))).toBe(false);
	});
});
