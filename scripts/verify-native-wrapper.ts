import { copyFile, readdir, stat } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import electrobunPackage from "../node_modules/electrobun/package.json";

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
const sourceCandidates = [
	join(sourceDir, "libNativeWrapper.dylib"),
	join(
		homedir(),
		".hutch",
		"releases",
		"electrobun",
		electrobunPackage.version,
		`macos-${arch ?? "arm64"}`,
		"libNativeWrapper.dylib",
	),
];

async function findSource(): Promise<{ path: string; size: number } | null> {
	for (const path of sourceCandidates) {
		const sourceStat = await stat(path).catch(() => null);
		if (sourceStat?.isFile()) return { path, size: sourceStat.size };
	}
	return null;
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
	let destinationStat = await stat(destination).catch(() => null);
	if (!destinationStat?.isFile()) {
		const source = await findSource();
		if (!source) {
			throw new Error(
				`Electrobun native wrapper not found in: ${sourceCandidates.join(", ")}`,
			);
		}
		await copyFile(source.path, destination);
		destinationStat = await stat(destination);
		if (destinationStat.size !== source.size) {
			throw new Error(`Invalid copied native wrapper: ${destination}`);
		}
	}
	verified++;
}

if (verified === 0) {
	throw new Error(`No macOS app bundle found under ${buildDir}`);
}

console.log(
	`Verified libNativeWrapper.dylib in ${verified} macOS app bundle(s)`,
);
