import {
	existsSync,
	lstatSync,
	mkdirSync,
	readdirSync,
	readFileSync,
	renameSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { join } from "node:path";

/**
 * One-time upgrade of data written by releases named Ptolomeu/Ptolemy.
 *
 * `~/.ptolomeu` becomes `~/.aleph`, the absolute paths Aleph stored in its
 * own JSON files follow the move, and every conversation workspace trades its
 * `.ptolemy/` managed directory for `.aleph/`. Generated workspace resources
 * are moved to `legacy-workspaces/` (nothing is deleted) and regenerated on
 * the next turn; extension DATA directories are kept under their new names.
 *
 * Agent CLI state (`~/.claude`, `~/.codex`) is not touched, so a cold resume
 * of a conversation created before the move starts a fresh SDK context.
 *
 * The directory is renamed first, carrying a marker file. Every later step is
 * idempotent and the marker is removed only after all of them succeed, so a
 * crash or an IO error is retried on the next start.
 */
export const LEGACY_DATA_DIR = ".ptolomeu";
const LEGACY_WORKSPACE_DIR = ".ptolemy";
const LEGACY_NAMESPACE = /^ptolemy-([a-f0-9]{16})-data$/;
const MARKER = ".legacy-migration";
const MAX_JSON_BYTES = 64 * 1024 * 1024;

/** Returns the data directory name to use for this run. */
export function migrateLegacyDataDir(home: string, target: string): string {
	const legacy = join(home, LEGACY_DATA_DIR);
	const current = join(home, target);
	if (!existsSync(current) && isDirectory(legacy)) {
		try {
			writeFileSync(join(legacy, MARKER), "");
			renameSync(legacy, current);
		} catch (error) {
			console.error("[aleph] could not move legacy data directory", error);
			return LEGACY_DATA_DIR;
		}
	}
	const marker = join(current, MARKER);
	if (!existsSync(marker)) return target;
	try {
		rewriteStoredPaths(current, legacy, current);
		migrateWorkspaces(current, target);
		unlinkSync(marker);
	} catch (error) {
		console.error("[aleph] legacy data migration incomplete", error);
	}
	return target;
}

function isDirectory(path: string): boolean {
	try {
		const stat = lstatSync(path);
		return stat.isDirectory() && !stat.isSymbolicLink();
	} catch {
		return false;
	}
}

function escapeRegExp(value: string): string {
	return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Only Aleph's own records are rewritten: conversation workspaces belong to
// the user and the agents, so `projects/<id>/` is left byte for byte.
function rewriteStoredPaths(root: string, from: string, to: string): void {
	const pattern = new RegExp(`${escapeRegExp(from)}(?=[/"\\\\]|$)`, "g");
	const visit = (dir: string, depth: number) => {
		for (const entry of readdirSync(dir, { withFileTypes: true })) {
			const path = join(dir, entry.name);
			if (entry.isDirectory()) {
				if (depth === 0 && entry.name === "projects") {
					const index = join(path, "index.json");
					if (existsSync(index)) rewriteJson(index, pattern, to);
					continue;
				}
				visit(path, depth + 1);
			} else if (entry.isFile() && entry.name.endsWith(".json")) {
				rewriteJson(path, pattern, to);
			}
		}
	};
	visit(root, 0);
}

function rewriteJson(path: string, pattern: RegExp, to: string): void {
	const stat = lstatSync(path);
	if (!stat.isFile() || stat.size > MAX_JSON_BYTES) return;
	const before = readFileSync(path, "utf8");
	const after = before.replace(pattern, to);
	if (after === before) return;
	try {
		JSON.parse(after);
	} catch {
		return; // Corrupt or non-JSON content: leave it exactly as it was.
	}
	const temp = `${path}.migrating`;
	writeFileSync(temp, after, { mode: stat.mode & 0o777 });
	renameSync(temp, path);
}

function migrateWorkspaces(root: string, target: string): void {
	const projects = join(root, "projects");
	if (!isDirectory(projects)) return;
	for (const entry of readdirSync(projects, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue;
		const workspace = join(projects, entry.name);
		const legacy = join(workspace, LEGACY_WORKSPACE_DIR);
		if (!isDirectory(legacy) || existsSync(join(workspace, target))) continue;
		const backup = uniqueDirectory(join(root, "legacy-workspaces", entry.name));
		moveOwnedCodexSkills(workspace, legacy, join(backup, "agents-skills"));
		moveExtensionData(legacy, join(workspace, target, "extensions"));
		renameSync(legacy, join(backup, "managed"));
	}
}

function uniqueDirectory(base: string): string {
	let path = base;
	for (let i = 1; existsSync(path); i++) path = `${base}-${i}`;
	mkdirSync(path, { recursive: true });
	return path;
}

// Skills Aleph copied into `.agents/skills/` are listed in its ownership file.
// They are regenerated from the session snapshot, so they move to the backup
// instead of blocking the next activation as unknown files.
function moveOwnedCodexSkills(
	workspace: string,
	legacy: string,
	backup: string,
): void {
	let owned: unknown;
	try {
		owned = JSON.parse(
			readFileSync(join(legacy, "codex-managed-skills.json"), "utf8"),
		);
	} catch {
		return;
	}
	if (!Array.isArray(owned)) return;
	for (const name of owned) {
		if (typeof name !== "string" || !/^[a-z0-9-]{1,128}$/.test(name)) continue;
		const skill = join(workspace, ".agents", "skills", name);
		if (!existsSync(skill)) continue;
		mkdirSync(backup, { recursive: true });
		renameSync(skill, join(backup, name));
	}
}

function moveExtensionData(legacy: string, extensions: string): void {
	const source = join(legacy, "extensions");
	if (!isDirectory(source)) return;
	for (const entry of readdirSync(source, { withFileTypes: true })) {
		const match = LEGACY_NAMESPACE.exec(entry.name);
		if (!match || !entry.isDirectory()) continue;
		mkdirSync(extensions, { recursive: true });
		renameSync(
			join(source, entry.name),
			join(extensions, `aleph-${match[1]}-data`),
		);
	}
}
