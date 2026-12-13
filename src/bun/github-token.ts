import { migrateCredential } from "./native/credential-migration";
import { fetchWithProxy } from "./net/proxy";

// The native API keeps the PAT out of process arguments. The active connection
// owns the only cache so reopening always reads the current Keychain value.
const key = {
	service: "com.aleph.app.github.pat",
	name: process.env.USER ?? "aleph",
};
async function prepareToken(deleting = false) {
	await migrateCredential(
		"github.pat",
		key.name,
		process.env.USER ?? "ptolomeu",
		deleting,
	);
}
const unavailable = "GitHub indisponível. Tente novamente.";

export async function getToken(): Promise<string | null> {
	try {
		await prepareToken();
		return (await Bun.secrets.get(key))?.trim() || null;
	} catch {
		throw new Error("Não foi possível ler o token do Chaves.");
	}
}

export type Identity = { id: number; login: string; token: string };
export type Check = { identity?: Identity; notice?: string };

export async function identify(token: string): Promise<Check> {
	if (typeof token !== "string" || !/^[a-zA-Z0-9_-]{1,4096}$/.test(token))
		return { notice: "Token inválido." };
	try {
		const response = await fetchWithProxy("https://api.github.com/user", {
			headers: {
				Authorization: `Bearer ${token}`,
				Accept: "application/vnd.github+json",
				"User-Agent": "Aleph",
			},
			redirect: "error",
			signal: AbortSignal.timeout(6000),
		});
		if (response.status === 401)
			return {
				notice: "Credencial inválida ou expirada. Autentique-se novamente.",
			};
		if (
			response.status === 429 ||
			(response.status === 403 &&
				(response.headers.get("x-ratelimit-remaining") === "0" ||
					response.headers.has("retry-after")))
		)
			return {
				notice: "Limite de requisições do GitHub atingido. Tente mais tarde.",
			};
		if (response.status === 403)
			return {
				notice: "Sem permissão. Confira o acesso da conta e da organização.",
			};
		if (!response.ok) return { notice: unavailable };
		const { id, login } = (await response.json()) as {
			id: number;
			login: string;
		};
		if (
			!Number.isSafeInteger(id) ||
			id <= 0 ||
			typeof login !== "string" ||
			!/^[a-zA-Z0-9_-]{1,100}$/.test(login)
		)
			return { notice: unavailable };
		return { identity: { id, login, token } };
	} catch {
		return {
			notice:
				"Não foi possível verificar a conta do GitHub. Confira a rede e o proxy.",
		};
	}
}

export interface SetTokenResult {
	ok: boolean;
	login?: string;
	error?: string;
}

export async function setToken(
	token: string,
	onSaved?: (identity: Identity) => Promise<void>,
): Promise<SetTokenResult> {
	const trimmed = typeof token === "string" ? token.trim() : "";
	if (!trimmed) return { ok: false, error: "Token vazio" };
	const { identity, notice } = await identify(trimmed);
	if (!identity) return { ok: false, error: notice };
	try {
		await prepareToken();
		await Bun.secrets.set({ ...key, value: trimmed });
	} catch {
		return { ok: false, error: "Não foi possível salvar o token no Chaves." };
	}
	// Only this backend callback receives the credential and the verified ID.
	try {
		await onSaved?.(identity);
	} catch {
		return {
			ok: false,
			error:
				"Token salvo no Chaves. Não foi possível conectar a conta no Aleph.",
		};
	}
	return { ok: true, login: identity.login };
}

export async function deleteToken(): Promise<void> {
	try {
		await prepareToken(true);
		await Bun.secrets.delete(key);
	} catch {
		throw new Error("Não foi possível remover o token do Chaves.");
	}
}

export interface TokenStatus {
	hasToken: boolean;
	account?: string;
	login?: string;
}

export async function getStatus(): Promise<TokenStatus> {
	const token = await getToken();
	const status = { hasToken: !!token, account: key.name };
	if (!token) return status;
	const { identity } = await identify(token);
	return identity ? { ...status, login: identity.login } : status;
}
