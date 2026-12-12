import { copyFile, readdir, stat } from "node:fs/promises";
import { join } from "node:path";

const os = process.env.ELECTROBUN_OS;
const arch = process.env.ELECTROBUN_ARCH;
const buildDir = process.env.ELECTROBUN_BUILD_DIR;

if (os !== "macos") process.exit(0);
if (!buildDir) throw new Error("ELECTROBUN_BUILD_DIR is required");

const sourceDir = join(
	"node_modules",
	"electrobun",
	`dist-macos-${arch ?? "arm64"}`,
);
const source = join(sourceDir, "libNativeWrapper.dylib");

const sourceStat = await stat(source).catch(() => null);
if (!sourceStat?.isFile()) {
	throw new Error(`Electrobun native wrapper not found: ${source}`);
}

let verified = 0;
for (const entry of await readdir(buildDir, { withFileTypes: true })) {
	if (!entry.isDirectory() || !entry.name.endsWith(".app")) continue;
	const destination = join(
		buildDir,
		entry.name,
		"Contents",
		"MacOS",
		"libNativeWrapper.dylib",
	);
	await copyFile(source, destination);
	const destinationStat = await stat(destination);
	if (destinationStat.size !== sourceStat.size) {
		throw new Error(`Invalid copied native wrapper: ${destination}`);
	}
	verified++;
}

if (verified === 0) {
	throw new Error(`No macOS app bundle found under ${buildDir}`);
}

console.log(
	`Verified libNativeWrapper.dylib in ${verified} macOS app bundle(s)`,
);
