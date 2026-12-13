import { mkdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type {
	AccountAction,
	ConnectionMode,
	ConnectionStatus,
} from "../../shared/github-rpc";
import { runOsascriptTerminal } from "../claude/auth";
import { getLoginShellPath } from "../codex/codex-cli";
import { type Check, getToken, type Identity, identify } from "../github-token";
import { alephDataDir } from "../paths";
import type { Connection } from "./contracts";

type Choice = { mode: "public" } | { mode: "token" | "gh"; id: number };
const file = join(alephDataDir(), "github-connection.json");
const changedAccount =
	"A conta do GitHub mudou. Escolha novamente qual conta usar.";
const storageError = "Não foi possível salvar a escolha da conta do GitHub.";

async function readChoice(): Promise<Choice | null> {
	try {
		const value = JSON.parse(await readFile(file, "utf8"));
		if (
			(value.mode === "gh" || value.mode === "token") &&
			Number.isSafeInteger(value.id) &&
			value.id > 0
		) {
			return { mode: value.mode, id: value.id };
		}
	} catch (error) {
		// Only a first run can implicitly opt into the legacy Keychain token.
		if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
	}
	return { mode: "public" };
}

async function writeChoice(choice: Choice) {
	const tmp = `${file}.${crypto.randomUUID()}.tmp`;
	try {
		await mkdir(alephDataDir(), { recursive: true, mode: 0o700 });
		await writeFile(tmp, JSON.stringify(choice), { flag: "wx", mode: 0o600 });
		await rename(tmp, file);
	} catch {
		await rm(tmp, { force: true }).catch(() => {});
		throw new Error(storageError);
	}
}

async function githubCli(): Promise<Check & { installed: boolean }> {
	const PATH = (await getLoginShellPath())
		.split(":")
		.filter((entry) => entry.startsWith("/"))
		.join(":");
	const executable = PATH && Bun.which("gh", { PATH });
	if (!executable) return { installed: false };
	try {
		// Resolve the CLI's selected account, never a token inherited by Aleph.
		const { HOME, USER, GH_CONFIG_DIR, XDG_CONFIG_HOME } = process.env;
		const env = {
			HOME,
			USER,
			GH_CONFIG_DIR,
			XDG_CONFIG_HOME,
			PATH,
			GH_PROMPT_DISABLED: "1",
		};
		const proc = Bun.spawn(
			[executable, "auth", "token", "--hostname", "github.com"],
			{
				env,
				stdin: "ignore",
				stdout: "pipe",
				stderr: "ignore",
				timeout: 5000,
			},
		);
		const [code, output] = await Promise.all([
			proc.exited,
			new Response(proc.stdout).text(),
		]);
		const token = output.trim();
		if (code === 0 && token)
			return { installed: true, ...(await identify(token)) };
	} catch {
		return {
			installed: true,
			notice: "Não foi possível consultar o GitHub CLI.",
		};
	}
	return { installed: true };
}

let active: Connection | undefined;
let accountId: number | undefined;
let offeredGhId: number | undefined;
let pendingNotice: string | undefined;
type ConnectionListener = (generation: number) => void;
const listeners = new Set<ConnectionListener>();
export function onConnectionChange(fn: ConnectionListener): void {
	listeners.add(fn);
}

function publish(mode: ConnectionMode, identity?: Identity) {
	const token = identity?.token ?? null;
	const changed =
		active &&
		(active.mode !== mode ||
			active.token !== token ||
			accountId !== identity?.id);
	accountId = identity?.id;
	active = {
		mode,
		login: identity?.login,
		token,
		generation: (active?.generation ?? 0) + (changed ? 1 : 0),
	};
	if (changed) for (const listener of listeners) listener(active.generation);
	return active;
}

// Keep readers behind any pending identity check, including legacy searches.
// Two concurrent first reads share one probe. No network work on a cache hit.
let tail = Promise.resolve();
let revocation = 0;
function revoke() {
	revocation++;
	publish("public");
}
function serialized<T>(task: () => Promise<T>): Promise<T> {
	const queuedAt = revocation;
	const result = tail.then(() => {
		if (queuedAt !== revocation) throw new Error(changedAccount);
		return task();
	});
	tail = result.then(
		() => {},
		() => {},
	);
	return result;
}

let menuOptions: Pick<
	ConnectionStatus,
	"ghInstalled" | "ghLogin" | "hasToken"
> = { ghInstalled: false, hasToken: false };

async function refresh(
	menu: boolean,
	selection?: ConnectionMode,
): Promise<ConnectionStatus> {
	const startedAt = revocation;
	const saved = await readChoice();
	const mode = selection ?? saved?.mode;
	const manual =
		menu || !mode || mode === "token"
			? getToken().catch(() => null)
			: Promise.resolve(null);
	const [pat, cli, tokenCheck] = await Promise.all([
		manual,
		menu || mode === "gh" ? githubCli() : undefined,
		manual.then((token) =>
			token && (!mode || mode === "token") ? identify(token) : undefined,
		),
	]);
	if (startedAt !== revocation) throw new Error(changedAccount);
	const requested = mode ?? (pat ? "token" : "public");
	const check = requested === "gh" ? cli : tokenCheck;
	let identity = check?.identity;
	let notice = check?.notice;
	if (requested !== "public" && !identity && !notice) {
		notice =
			requested === "gh"
				? "Entre novamente no GitHub CLI."
				: "Token indisponível. Confira o Chaves e as Preferências.";
	}

	// Reopening is bound to the persisted ID. An explicit CLI choice must
	// still correspond to the account offered in the menu before the click.
	let expected = saved && saved.mode !== "public" ? saved.id : undefined;
	if (selection) expected = selection === "gh" ? offeredGhId : undefined;
	const mismatch =
		identity && expected !== undefined && identity.id !== expected;
	if (mismatch) {
		identity = undefined;
		notice = changedAccount;
	}
	const choice: Choice =
		identity && requested !== "public"
			? { mode: requested, id: identity.id }
			: { mode: "public" };
	// A temporary outage suspends access without losing the pinned account.
	if (selection || mismatch || (!saved && identity)) {
		try {
			await writeChoice(choice);
		} catch (error) {
			publish("public");
			throw error;
		}
	}
	if (startedAt !== revocation) throw new Error(changedAccount);
	const current = publish(choice.mode, identity);
	if (menu) {
		offeredGhId = cli?.identity?.id;
		menuOptions = {
			ghInstalled: !!cli?.installed,
			ghLogin: cli?.identity?.login,
			hasToken: !!pat,
		};
		if (!selection && !identity) notice ??= pendingNotice ?? cli?.notice;
		pendingNotice = undefined;
	} else if (mismatch) pendingNotice = changedAccount;
	return {
		mode: current.mode,
		generation: current.generation,
		login: current.login,
		...menuOptions,
		notice,
	};
}

function disconnect(): Promise<ConnectionStatus> {
	// Invalidate before waiting on disk or a pending network check. Disconnecting
	// never reads a secret or initiates another authenticated request.
	revoke();
	return serialized(async () => {
		await writeChoice({ mode: "public" });
		pendingNotice = undefined;
		return { mode: "public", generation: active!.generation, ...menuOptions };
	});
}

export function getConnection(): Promise<Connection> {
	return serialized(async () => {
		if (!active) await refresh(false);
		return active!;
	});
}

export function verifyConnection(): Promise<Connection> {
	return serialized(async () => {
		await refresh(false);
		return active!;
	});
}

export function connectionStatus(): Promise<ConnectionStatus> {
	return serialized(() => refresh(true));
}

export async function tokenChanged(saved: Identity | false): Promise<void> {
	menuOptions.hasToken = !!saved;
	if (saved) {
		revoke();
		const startedAt = revocation;
		await serialized(async () => {
			await writeChoice({ mode: "token", id: saved.id });
			if (startedAt !== revocation) throw new Error(changedAccount);
			pendingNotice = undefined;
			publish("token", saved);
		});
		return;
	}
	if (active?.mode === "token") revoke();
	await serialized(async () => {
		if ((await readChoice())?.mode === "gh") return;
		publish("public");
		await writeChoice({ mode: "public" });
	});
}

export async function changeConnection(
	action: AccountAction,
): Promise<ConnectionStatus> {
	switch (action) {
		case "public":
			return disconnect();
		case "gh":
		case "token":
			return serialized(() => refresh(true, action));
		case "login": {
			const result = await runOsascriptTerminal(
				"gh auth login --hostname github.com --web",
			);
			if (!result.ok) throw new Error("Não foi possível abrir o Terminal.");
			return {
				...(await connectionStatus()),
				notice: "Conclua o login no Terminal e atualize a conta.",
			};
		}
		case "install": {
			const launched = await Bun.spawn(
				["/usr/bin/open", "https://cli.github.com/"],
				{ stdout: "ignore", stderr: "ignore" },
			).exited;
			if (launched !== 0)
				throw new Error("Não foi possível abrir as instruções do GitHub CLI.");
			return connectionStatus();
		}
		default:
			throw new Error("Ação de conta inválida.");
	}
}
