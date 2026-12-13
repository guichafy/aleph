import { homedir } from "node:os";
import { join } from "node:path";
import { migrateLegacyDataDir } from "./legacy-data";

/**
 * Base directory for Aleph's own data: settings, sessions, projects, auth
 * and MCP config. Defaults to the user's home; `ALEPH_HOME` relocates it
 * (used by the integration tests, so they never touch real data while the
 * agent CLIs keep using the real `$HOME` and its sign-ins).
 *
 * Read lazily: modules that resolve paths at import time pick up the value
 * set before they are first imported.
 */
export function alephHome(): string {
	return process.env.ALEPH_HOME || homedir();
}

const DATA_DIRECTORY = ".aleph";
const resolved = new Map<string, string>();

/** Name of the data directory inside `alephHome()`, after upgrading old data. */
export function dataDirectoryName(): string {
	const home = alephHome();
	let name = resolved.get(home);
	if (!name) {
		// Unit tests resolve paths against the developer's real home at import
		// time; only an explicit isolated home may be migrated there.
		const isolated = !process.env.VITEST || Boolean(process.env.ALEPH_HOME);
		name = isolated
			? migrateLegacyDataDir(home, DATA_DIRECTORY)
			: DATA_DIRECTORY;
		resolved.set(home, name);
	}
	return name;
}

export function alephDataDir(): string {
	return join(alephHome(), dataDirectoryName());
}
