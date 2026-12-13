import { migrateCredential } from "./native/credential-migration";
export const PROXY_KEYCHAIN_SERVICE = "com.aleph.app.proxy";

async function prepareProxy(ref: KeychainRef, deleting = false) {
	if (ref.service === PROXY_KEYCHAIN_SERVICE)
		await migrateCredential("proxy", ref.account, ref.account, deleting);
}

export interface KeychainRef {
	service: string;
	account: string;
}

export interface KeychainSetResult {
	ok: boolean;
	error?: string;
}

async function readStream(
	stream: ReadableStream<Uint8Array> | null,
): Promise<string> {
	if (!stream) return "";
	return new Response(stream).text();
}

export async function getPassword(ref: KeychainRef): Promise<string | null> {
	try {
		await prepareProxy(ref);
	} catch {
		return null;
	}
	const proc = Bun.spawn(
		[
			"security",
			"find-generic-password",
			"-a",
			ref.account,
			"-s",
			ref.service,
			"-w",
		],
		{ stdout: "pipe", stderr: "pipe" },
	);
	const [stdout, code] = await Promise.all([
		readStream(proc.stdout),
		proc.exited,
	]);
	if (code !== 0) return null;
	const value = stdout.trim();
	return value.length > 0 ? value : null;
}

export async function hasPassword(ref: KeychainRef): Promise<boolean> {
	const pw = await getPassword(ref);
	return pw !== null;
}

export async function setPassword(
	ref: KeychainRef,
	password: string,
): Promise<KeychainSetResult> {
	if (!password) return { ok: false, error: "Senha vazia" };
	try {
		await prepareProxy(ref);
	} catch {
		return { ok: false, error: "Falha ao atualizar o Chaves" };
	}
	const proc = Bun.spawn(
		[
			"security",
			"add-generic-password",
			"-U",
			"-a",
			ref.account,
			"-s",
			ref.service,
			"-w",
			password,
		],
		{ stdout: "pipe", stderr: "pipe" },
	);
	const [stderr, code] = await Promise.all([
		readStream(proc.stderr),
		proc.exited,
	]);
	if (code !== 0) {
		const msg = stderr.trim() || "Falha ao gravar no Keychain";
		return { ok: false, error: msg };
	}
	return { ok: true };
}

export async function deletePassword(ref: KeychainRef): Promise<boolean> {
	try {
		await prepareProxy(ref, true);
	} catch {
		return false;
	}
	const proc = Bun.spawn(
		[
			"security",
			"delete-generic-password",
			"-a",
			ref.account,
			"-s",
			ref.service,
		],
		{ stdout: "pipe", stderr: "pipe" },
	);
	const code = await proc.exited;
	return code === 0;
}
