import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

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
	return process.env.ALEPH_HOME || process.env.PTOLEMY_HOME || homedir();
}

// Keep existing absolute workspace paths stable for cold resumes.
export function dataDirectoryName() {
	const home = alephHome();
	return !existsSync(join(home, ".aleph")) &&
		existsSync(join(home, ".ptolomeu"))
		? ".ptolomeu"
		: ".aleph";
}

export function alephDataDir(): string {
	return join(alephHome(), dataDirectoryName());
}
