import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { validateRepositorySettings } from "../shared/github-rpc";
import {
	DEFAULT_LOCAL_SETTINGS,
	localPreferences,
} from "../shared/local-settings";
import { backupCorruptJson, writeJsonAtomic } from "./atomic-json";
import { CODEX_DEFAULT_MODEL } from "./codex/constants";
import { alephHome } from "./paths";

export const KNOWN_PLUGIN_IDS = [
	"general",
	"github",
	"claude",
	"codex",
	"devin",
] as const;
export type PluginId = (typeof KNOWN_PLUGIN_IDS)[number];

const LEGACY_PLUGIN_IDS = ["apps", "calc", "web"] as const;

export type GitHubSearchType = "repos" | "code" | "issues" | "users";

export type CustomFilter =
	| {
			id: string;
			kind: "team-repos";
			name: string;
			icon?: string;
			org: string;
			team: string;
	  }
	| {
			id: string;
			kind: "search";
			name: string;
			icon?: string;
			baseType: GitHubSearchType;
			qualifiers: string;
	  };

export interface GitHubSettings {
	repositories?: import("@/shared/github-rpc").RepositorySettings;
	customFilters: CustomFilter[];
	hasToken: boolean;
}

export interface AnalyticsSettings {
	consentGiven: boolean;
	anonymousId: string;
}

export type ClaudeAuthMode = "anthropic" | "bedrock";
export type ClaudePermissionMode =
	"dontAsk" | "acceptEdits" | "bypassPermissions" | "plan";

export interface ClaudeSettings {
	authMode: ClaudeAuthMode;
	model: string;
	permissionMode: ClaudePermissionMode;
}

/**
 * Codex sandbox modes Aleph exposes. `danger-full-access` is intentionally
 * absent: every conversation runs inside its own project directory and the
 * sandbox is what keeps Codex's writes there.
 */
export type CodexSandboxMode = "workspace-write" | "read-only";
/** Empty string means "use the Codex CLI's configured default". */
export type CodexReasoningEffort = "" | "low" | "medium" | "high" | "xhigh";

export interface CodexSettings {
	/** Model slug, or `CODEX_DEFAULT_MODEL` to defer to the Codex CLI config. */
	model: string;
	sandboxMode: CodexSandboxMode;
	reasoningEffort: CodexReasoningEffort;
}

export type ProxyMode = "auto" | "system" | "env" | "none" | "manual";

export type ManualProxyProtocol = "http" | "https";

export interface ManualProxySettings {
	protocol: ManualProxyProtocol;
	host: string;
	port: number;
	username?: string;
	/**
	 * Flag indicando que há uma senha salva no Keychain. A senha em si nunca
	 * aparece em settings.json — é armazenada via `security` CLI (service
	 * `com.aleph.app.proxy`, account `${protocol}://${host}:${port}`).
	 */
	hasPassword: boolean;
	noProxy: string[];
}

export interface ProxySettings {
	mode: ProxyMode;
	manual?: ManualProxySettings;
}

export interface Settings {
	local?: import("@/shared/local-settings").LocalSettings;
	version: 1;
	plugins: {
		enabledOrder: string[];
	};
	github: GitHubSettings;
	analytics: AnalyticsSettings;
	claude: ClaudeSettings;
	codex: CodexSettings;
	devin: { model: string };
	proxy: ProxySettings;
}

export const DEFAULT_GITHUB_SETTINGS: GitHubSettings = {
	customFilters: [],
	hasToken: false,
};

export const DEFAULT_ANALYTICS_SETTINGS: AnalyticsSettings = {
	consentGiven: false,
	anonymousId: crypto.randomUUID(),
};

export const DEFAULT_CLAUDE_SETTINGS: ClaudeSettings = {
	authMode: "anthropic",
	model: "claude-sonnet-4-6",
	permissionMode: "acceptEdits",
};

export const DEFAULT_CODEX_SETTINGS: CodexSettings = {
	model: CODEX_DEFAULT_MODEL,
	sandboxMode: "workspace-write",
	reasoningEffort: "",
};

export const DEFAULT_PROXY_SETTINGS: ProxySettings = {
	mode: "auto",
};

const VALID_AUTH_MODES: readonly ClaudeAuthMode[] = ["anthropic", "bedrock"];
const VALID_PERMISSION_MODES: readonly ClaudePermissionMode[] = [
	"dontAsk",
	"acceptEdits",
	"bypassPermissions",
	"plan",
];
const VALID_CODEX_SANDBOX_MODES: readonly CodexSandboxMode[] = [
	"workspace-write",
	"read-only",
];
const VALID_CODEX_EFFORTS: readonly CodexReasoningEffort[] = [
	"",
	"low",
	"medium",
	"high",
	"xhigh",
];

/**
 * Field-by-field validation with per-field fallback: a bad value in one key
 * (e.g. a sandbox mode from a future build) resets only that key instead of
 * the whole block. A missing block (settings written before Codex support)
 * yields the defaults.
 */
function validateCodex(value: unknown): CodexSettings {
	if (!value || typeof value !== "object") return { ...DEFAULT_CODEX_SETTINGS };
	const c = value as Record<string, unknown>;
	return {
		model:
			typeof c.model === "string" && c.model.trim()
				? c.model.trim()
				: DEFAULT_CODEX_SETTINGS.model,
		sandboxMode:
			typeof c.sandboxMode === "string" &&
			(VALID_CODEX_SANDBOX_MODES as readonly string[]).includes(c.sandboxMode)
				? (c.sandboxMode as CodexSandboxMode)
				: DEFAULT_CODEX_SETTINGS.sandboxMode,
		reasoningEffort:
			typeof c.reasoningEffort === "string" &&
			(VALID_CODEX_EFFORTS as readonly string[]).includes(c.reasoningEffort)
				? (c.reasoningEffort as CodexReasoningEffort)
				: DEFAULT_CODEX_SETTINGS.reasoningEffort,
	};
}

const VALID_PROXY_MODES: readonly ProxyMode[] = [
	"auto",
	"system",
	"env",
	"none",
	"manual",
];

const VALID_MANUAL_PROTOCOLS: readonly ManualProxyProtocol[] = [
	"http",
	"https",
];

function validateManualProxy(value: unknown): ManualProxySettings | null {
	if (!value || typeof value !== "object") return null;
	const m = value as Record<string, unknown>;
	if (
		typeof m.protocol !== "string" ||
		!(VALID_MANUAL_PROTOCOLS as readonly string[]).includes(m.protocol)
	)
		return null;
	if (typeof m.host !== "string") return null;
	const host = m.host.trim();
	if (!host || /\s|\//.test(host)) return null;
	if (
		typeof m.port !== "number" ||
		!Number.isInteger(m.port) ||
		m.port < 1 ||
		m.port > 65535
	)
		return null;
	let username: string | undefined;
	if (m.username !== undefined) {
		if (typeof m.username !== "string" || !m.username) return null;
		username = m.username;
	}
	if (typeof m.hasPassword !== "boolean") return null;
	if (!Array.isArray(m.noProxy)) return null;
	const noProxy: string[] = [];
	for (const entry of m.noProxy) {
		if (typeof entry !== "string") return null;
		noProxy.push(entry);
	}
	return {
		protocol: m.protocol as ManualProxyProtocol,
		host,
		port: m.port,
		username,
		hasPassword: m.hasPassword,
		noProxy,
	};
}

const DEFAULT_SETTINGS: Settings = {
	local: DEFAULT_LOCAL_SETTINGS,
	version: 1,
	plugins: {
		enabledOrder: ["general", "github", "claude"],
	},
	github: DEFAULT_GITHUB_SETTINGS,
	analytics: DEFAULT_ANALYTICS_SETTINGS,
	claude: DEFAULT_CLAUDE_SETTINGS,
	codex: DEFAULT_CODEX_SETTINGS,
	devin: { model: "default" },
	proxy: DEFAULT_PROXY_SETTINGS,
};

const MIN_ACTIVE = 1;
const MAX_ACTIVE = KNOWN_PLUGIN_IDS.length;
const VALID_BASE_TYPES: readonly GitHubSearchType[] = [
	"repos",
	"code",
	"issues",
	"users",
];

export interface ValidateResult {
	ok: boolean;
	value?: Settings;
}

function isCustomFilter(value: unknown): value is CustomFilter {
	if (!value || typeof value !== "object") return false;
	const f = value as Record<string, unknown>;
	if (typeof f.id !== "string" || !f.id) return false;
	if (typeof f.name !== "string" || !f.name) return false;
	if (f.icon !== undefined && typeof f.icon !== "string") return false;
	if (f.kind === "team-repos") {
		return (
			typeof f.org === "string" &&
			!!f.org &&
			typeof f.team === "string" &&
			!!f.team
		);
	}
	if (f.kind === "search") {
		return (
			typeof f.qualifiers === "string" &&
			typeof f.baseType === "string" &&
			(VALID_BASE_TYPES as readonly string[]).includes(f.baseType)
		);
	}
	return false;
}

function validateGithub(value: unknown): GitHubSettings | null {
	if (value === undefined) return { ...DEFAULT_GITHUB_SETTINGS };
	if (!value || typeof value !== "object") return null;
	const g = value as Record<string, unknown>;
	if (typeof g.hasToken !== "boolean") return null;
	if (!Array.isArray(g.customFilters)) return null;
	const seen = new Set<string>();
	const filters: CustomFilter[] = [];
	for (const f of g.customFilters) {
		if (!isCustomFilter(f)) return null;
		if (seen.has(f.id)) return null;
		seen.add(f.id);
		filters.push(f);
	}
	return {
		customFilters: filters,
		hasToken: g.hasToken,
		...validateRepositorySettings(g.repositories),
	};
}

export function normalizePluginOrder(order: readonly string[]): string[] {
	const seen = new Set<string>();
	const normalized: string[] = [];
	for (const id of order) {
		if (id === "web") continue;
		const next = id === "apps" || id === "calc" ? "general" : id;
		if (seen.has(next)) continue;
		seen.add(next);
		normalized.push(next);
	}
	if (order.length > 0 && normalized.length === 0) normalized.push("general");
	return normalized;
}

export function validDevinModel(model: unknown): model is string {
	return (
		typeof model === "string" &&
		model.length > 0 &&
		model.length <= 256 &&
		!/\s|\p{Cc}/u.test(model)
	);
}
export function validateSettings(value: unknown): ValidateResult {
	if (!value || typeof value !== "object") return { ok: false };
	const s = value as Partial<Settings>;
	if (s.version !== 1) return { ok: false };
	if (!s.plugins || typeof s.plugins !== "object") return { ok: false };
	const order = s.plugins.enabledOrder;
	if (!Array.isArray(order)) return { ok: false };
	for (const id of order) {
		if (typeof id !== "string") return { ok: false };
		if (
			!(KNOWN_PLUGIN_IDS as readonly string[]).includes(id) &&
			!(LEGACY_PLUGIN_IDS as readonly string[]).includes(id)
		)
			return { ok: false };
	}
	const normalizedOrder = normalizePluginOrder(order);
	if (
		normalizedOrder.length < MIN_ACTIVE ||
		normalizedOrder.length > MAX_ACTIVE
	)
		return { ok: false };
	const github = validateGithub((s as Record<string, unknown>).github);
	if (!github) return { ok: false };
	const raw = (s as Record<string, unknown>).analytics;
	let analytics: AnalyticsSettings;
	if (
		raw &&
		typeof raw === "object" &&
		typeof (raw as Record<string, unknown>).consentGiven === "boolean" &&
		typeof (raw as Record<string, unknown>).anonymousId === "string" &&
		(raw as Record<string, unknown>).anonymousId
	) {
		const a = raw as Record<string, unknown>;
		analytics = {
			consentGiven: a.consentGiven as boolean,
			anonymousId: a.anonymousId as string,
		};
	} else {
		analytics = { consentGiven: false, anonymousId: crypto.randomUUID() };
	}
	const rawClaude = (s as Record<string, unknown>).claude;
	let claude: ClaudeSettings;
	if (
		rawClaude &&
		typeof rawClaude === "object" &&
		typeof (rawClaude as Record<string, unknown>).authMode === "string" &&
		(VALID_AUTH_MODES as readonly string[]).includes(
			(rawClaude as Record<string, unknown>).authMode as string,
		) &&
		typeof (rawClaude as Record<string, unknown>).model === "string" &&
		(rawClaude as Record<string, unknown>).model &&
		typeof (rawClaude as Record<string, unknown>).permissionMode === "string" &&
		(VALID_PERMISSION_MODES as readonly string[]).includes(
			(rawClaude as Record<string, unknown>).permissionMode as string,
		)
	) {
		const c = rawClaude as Record<string, unknown>;
		// Older settings files may include additional fields (e.g. the retired
		// `useAiElements` flag). Read only the known ones — unknown keys are
		// dropped on the next save without invalidating the claude block.
		claude = {
			authMode: c.authMode as ClaudeAuthMode,
			model: c.model as string,
			permissionMode: c.permissionMode as ClaudePermissionMode,
		};
	} else {
		claude = { ...DEFAULT_CLAUDE_SETTINGS };
	}
	const codex = validateCodex((s as Record<string, unknown>).codex);
	const rawProxy = (s as Record<string, unknown>).proxy;
	let proxy: ProxySettings;
	if (
		rawProxy &&
		typeof rawProxy === "object" &&
		typeof (rawProxy as Record<string, unknown>).mode === "string" &&
		(VALID_PROXY_MODES as readonly string[]).includes(
			(rawProxy as Record<string, unknown>).mode as string,
		)
	) {
		const mode = (rawProxy as Record<string, unknown>).mode as ProxyMode;
		const rawManual = (rawProxy as Record<string, unknown>).manual;
		const manual =
			rawManual !== undefined ? validateManualProxy(rawManual) : null;
		// Degradação graciosa: mode="manual" sem config válida volta para "auto"
		// em vez de rejeitar o arquivo inteiro.
		if (mode === "manual" && !manual) {
			proxy = { mode: "auto" };
		} else {
			proxy = manual ? { mode, manual } : { mode };
		}
	} else {
		proxy = { ...DEFAULT_PROXY_SETTINGS };
	}
	return {
		ok: true,
		value: {
			version: 1,
			plugins: { enabledOrder: normalizedOrder },
			local: localPreferences(s.local),
			github,
			analytics,
			claude,
			codex,
			devin: {
				model: validDevinModel(s.devin?.model) ? s.devin.model : "default",
			},
			proxy,
		},
	};
}

const settingsIn = (bundleId: string) =>
	join(
		alephHome(),
		"Library",
		"Application Support",
		bundleId,
		"settings.json",
	);

export function getSettingsPath(): string {
	return settingsIn("com.aleph.app");
}

/** Settings written by releases that used the `com.ptolomeu.app` bundle ID. */
export function getLegacySettingsPath(): string {
	return settingsIn("com.ptolomeu.app");
}

// Copy valid legacy settings into the Aleph location once. The legacy file is
// left untouched so an older build can still start with its own settings.
async function migrateLegacySettings(path: string): Promise<Settings | null> {
	const legacy = getLegacySettingsPath();
	if (!existsSync(legacy)) return null;
	try {
		const result = validateSettings(JSON.parse(await readFile(legacy, "utf8")));
		if (!result.ok || !result.value) return null;
		await writeJsonAtomic(path, result.value);
		return result.value;
	} catch {
		return null;
	}
}

async function writeDefaults(
	path: string,
	options: { backupExisting?: boolean } = {},
): Promise<Settings> {
	const defaults = structuredClone(DEFAULT_SETTINGS);
	if (options.backupExisting) {
		await backupCorruptJson(path);
	}
	await writeJsonAtomic(path, defaults);
	return defaults;
}

export async function loadSettings(): Promise<Settings> {
	const path = getSettingsPath();
	if (!existsSync(path)) {
		return (await migrateLegacySettings(path)) ?? writeDefaults(path);
	}
	try {
		const parsed = JSON.parse(await readFile(path, "utf8"));
		const result = validateSettings(parsed);
		if (!result.ok || !result.value) {
			return writeDefaults(path, { backupExisting: true });
		}
		return result.value;
	} catch {
		return writeDefaults(path, { backupExisting: true });
	}
}

export async function saveSettings(next: Settings): Promise<boolean> {
	const result = validateSettings(next);
	if (!result.ok) return false;
	const path = getSettingsPath();
	try {
		await writeJsonAtomic(path, result.value);
		return true;
	} catch {
		return false;
	}
}
