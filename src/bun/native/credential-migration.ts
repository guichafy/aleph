import { join } from "node:path";

async function loadMigration() {
	const { dlopen, FFIType } = await import("bun:ffi");
	return dlopen(join(import.meta.dir, "..", "native", "liboverlay.dylib"), {
		migrateCredential: {
			args: [FFIType.ptr, FFIType.ptr, FFIType.ptr, FFIType.i32],
			returns: FFIType.i32,
		},
	} as const);
}
let library: ReturnType<typeof loadMigration> | undefined;

export async function migrateCredential(
	service: "github.pat" | "proxy",
	account: string,
	previous: string,
	deleting: boolean,
) {
	library ??= loadMigration();
	const { symbols } = await library;
	const cString = (value: string) => {
		if (!value || value.includes("\0"))
			throw Error("Invalid Keychain reference");
		return Buffer.from(`${value}\0`);
	};
	if (
		symbols.migrateCredential(
			cString(service),
			cString(account),
			cString(previous),
			Number(deleting),
		) !== 0
	)
		throw Error("Keychain migration failed");
}
