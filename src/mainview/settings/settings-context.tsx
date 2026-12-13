import {
	createContext,
	type ReactNode,
	useCallback,
	useContext,
	useEffect,
	useRef,
	useState,
} from "react";
import type { RepositorySettings } from "@/shared/github-rpc";
import {
	DEFAULT_HOTKEY,
	DEFAULT_LOCAL_SETTINGS,
	HOTKEYS,
	type HotkeyStatus,
	isHotkey,
	type LocalSettings,
	type PaletteHotkey,
} from "@/shared/local-settings";
import { DEFAULT_ENABLED_ORDER, KNOWN_PLUGIN_IDS } from "../providers/registry";
import {
	type AnalyticsSettings,
	type ClaudeSettings,
	type CodexSettings,
	type CustomFilter,
	type ManualProxyProtocol,
	type ProxyMode,
	type ProxySettings,
	rpc,
	type Settings,
	type SettingsSection,
	setOpenPreferencesHandler,
} from "../providers/rpc";

export interface ManualProxyDraft {
	protocol: ManualProxyProtocol;
	host: string;
	port: number;
	username: string;
	/** string vazia = não alterar senha; usado quando hasPassword já é true. */
	password: string;
	noProxy: string;
}

export interface TestProxyResult {
	ok: boolean;
	status?: number;
	latencyMs: number;
	error?: string;
}

interface SettingsContextValue {
	settingsSaveError: string | null;
	retrySaveSettings: () => void;
	localSettings: LocalSettings;
	updateLocalSettings: (patch: Partial<LocalSettings>) => void;
	repositorySettings: RepositorySettings;
	updateRepositorySettings: (patch: RepositorySettings) => void;
	updateClaudeSettings: (patch: Partial<ClaudeSettings>) => void;
	hotkey: string;
	hotkeyStatus: HotkeyStatus;
	updateHotkey: (key: PaletteHotkey) => Promise<void>;
	settings: Settings | null;
	enabledOrder: string[];
	updateEnabledOrder: (next: string[]) => void;
	customFilters: CustomFilter[];
	updateCustomFilters: (next: CustomFilter[]) => void;
	analyticsSettings: AnalyticsSettings;
	updateAnalyticsConsent: (consentGiven: boolean) => void;
	proxySettings: ProxySettings;
	updateProxyMode: (mode: ProxyMode) => void;
	codexSettings: CodexSettings;
	updateDevinModel: (model: string) => void;
	updateCodexSettings: (patch: Partial<CodexSettings>) => void;
	saveManualProxy: (
		draft: ManualProxyDraft & { changePassword: boolean },
	) => Promise<{ ok: boolean; error?: string }>;
	clearManualProxy: () => Promise<void>;
	testProxyConnection: () => Promise<TestProxyResult>;
	isOpen: boolean;
	initialSection: SettingsSection | null;
	openDialog: (section?: SettingsSection) => void;
	closeDialog: () => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

const SAVE_DEBOUNCE_MS = 150;
const MIN_ACTIVE = 1;

const DEFAULT_REPOSITORIES: RepositorySettings = {};
const DEFAULT_GITHUB = {
	customFilters: [] as CustomFilter[],
	hasToken: false,
};

const DEFAULT_ANALYTICS: AnalyticsSettings = {
	consentGiven: false,
	anonymousId: "",
};

const DEFAULT_CLAUDE: ClaudeSettings = {
	authMode: "anthropic",
	model: "claude-sonnet-4-6",
	permissionMode: "acceptEdits",
};

const DEFAULT_CODEX: CodexSettings = {
	model: "default",
	sandboxMode: "workspace-write",
	reasoningEffort: "",
};

const DEFAULT_PROXY: ProxySettings = {
	mode: "auto",
};

function sanitizeOrder(order: string[]): string[] {
	const seen = new Set<string>();
	const clean: string[] = [];
	for (const id of order) {
		const normalized = id === "apps" || id === "calc" ? "general" : id;
		if (!KNOWN_PLUGIN_IDS.includes(normalized)) continue;
		if (seen.has(normalized)) continue;
		seen.add(normalized);
		clean.push(normalized);
	}
	if (clean.length < MIN_ACTIVE) {
		for (const fallback of KNOWN_PLUGIN_IDS) {
			if (clean.length >= MIN_ACTIVE) break;
			if (!seen.has(fallback)) {
				clean.push(fallback);
				seen.add(fallback);
			}
		}
	}
	return clean.slice(0, KNOWN_PLUGIN_IDS.length);
}

function normalizeSettings(loaded: Settings): Settings {
	return {
		...loaded,
		plugins: {
			...loaded.plugins,
			enabledOrder: sanitizeOrder(loaded.plugins.enabledOrder),
		},
		github: loaded.github ?? DEFAULT_GITHUB,
		analytics: loaded.analytics ?? DEFAULT_ANALYTICS,
		claude: loaded.claude ?? DEFAULT_CLAUDE,
		codex: loaded.codex ?? DEFAULT_CODEX,
		devin: loaded.devin ?? { model: "default" },
		proxy: loaded.proxy ?? DEFAULT_PROXY,
	};
}

function fallbackSettings(
	order: string[] = [...DEFAULT_ENABLED_ORDER],
): Settings {
	return {
		version: 1,
		plugins: { enabledOrder: order },
		github: DEFAULT_GITHUB,
		analytics: DEFAULT_ANALYTICS,
		claude: DEFAULT_CLAUDE,
		codex: DEFAULT_CODEX,
		devin: { model: "default" },
		proxy: DEFAULT_PROXY,
	};
}

export function SettingsProvider({ children }: { children: ReactNode }) {
	const [settings, setSettings] = useState<Settings | null>(null);
	const [settingsSaveError, setSettingsSaveError] = useState<string | null>(
		null,
	);
	// Event handlers can run back-to-back before the next React render. Keep
	// a single current snapshot for patches, retries and proxy completions.
	const snapshot = useRef<Settings | null>(null);
	const publish = useCallback((next: Settings) => {
		snapshot.current = next;
		setSettings(next);
	}, []);
	const saveRevision = useRef(0);
	const proxyRevision = useRef(0);
	const queue = useRef(Promise.resolve());
	const enqueue = useCallback(<T,>(task: () => Promise<T>) => {
		const result = queue.current.then(task);
		queue.current = result.then(
			() => {},
			() => {},
		);
		return result;
	}, []);
	const [isOpen, setIsOpen] = useState(false);
	const [hotkeyStatus, setHotkeyStatus] = useState<HotkeyStatus>({
		key: DEFAULT_HOTKEY,
		available: true,
	});
	const hotkeyRequest = useRef(0);
	useEffect(() => {
		const rev = ++hotkeyRequest.current;
		rpc.request
			.getPaletteHotkey?.()
			.then((status) => {
				if (rev === hotkeyRequest.current && isHotkey(status?.key))
					setHotkeyStatus(status);
			})
			.catch(() => {});
		return () => {
			hotkeyRequest.current++;
		};
	}, []);
	const updateHotkey = useCallback(async (key: PaletteHotkey) => {
		const rev = ++hotkeyRequest.current;
		const status = await rpc.request.setPaletteHotkey({ key });
		if (rev === hotkeyRequest.current && isHotkey(status?.key))
			setHotkeyStatus(status);
		if (status.error) throw new Error(status.error);
	}, []);
	const [initialSection, setInitialSection] = useState<SettingsSection | null>(
		null,
	);
	const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

	useEffect(() => {
		let cancelled = false;
		rpc.request
			.loadSettings()
			.then((loaded) => {
				if (!cancelled && !snapshot.current) publish(normalizeSettings(loaded));
			})
			.catch(() => {
				if (!cancelled && !snapshot.current) {
					publish(fallbackSettings());
				}
			});
		return () => {
			cancelled = true;
		};
	}, [publish]);

	useEffect(() => {
		setOpenPreferencesHandler((args) => {
			setInitialSection(args?.section ?? null);
			setIsOpen(true);
		});
		return () => setOpenPreferencesHandler(null);
	}, []);

	const retrySaveSettings = useCallback(() => {
		if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
		const revision = ++saveRevision.current;
		void enqueue(async () => {
			if (revision !== saveRevision.current || !snapshot.current) return;
			const saved = await rpc.request
				.saveSettings(snapshot.current)
				.catch(() => false);
			if (revision === saveRevision.current)
				setSettingsSaveError(
					saved ? null : "Não foi possível salvar os ajustes neste Mac.",
				);
		});
	}, [enqueue]);
	const updateSection = useCallback(
		(change: (base: Settings) => Partial<Settings>) => {
			const base = snapshot.current ?? fallbackSettings();
			publish({ ...base, ...change(base) });
			saveRevision.current++;
			if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
			saveTimerRef.current = setTimeout(retrySaveSettings, SAVE_DEBOUNCE_MS);
		},
		[publish, retrySaveSettings],
	);
	const updateEnabledOrder = useCallback(
		(order: string[]) =>
			updateSection((base) => ({
				plugins: { ...base.plugins, enabledOrder: sanitizeOrder(order) },
			})),
		[updateSection],
	);
	const updateLocalSettings = useCallback(
		(patch: Partial<LocalSettings>) =>
			updateSection((base) => ({
				local: { ...(base.local ?? DEFAULT_LOCAL_SETTINGS), ...patch },
			})),
		[updateSection],
	);
	const updateRepositorySettings = useCallback(
		(patch: RepositorySettings) =>
			updateSection((base) => ({
				github: {
					...base.github,
					repositories: { ...base.github.repositories, ...patch },
				},
			})),
		[updateSection],
	);
	const updateClaudeSettings = useCallback(
		(patch: Partial<ClaudeSettings>) =>
			updateSection((base) => ({
				claude: { ...(base.claude ?? DEFAULT_CLAUDE), ...patch },
			})),
		[updateSection],
	);

	const updateCustomFilters = useCallback(
		(customFilters: CustomFilter[]) =>
			updateSection((base) => ({ github: { ...base.github, customFilters } })),
		[updateSection],
	);
	const updateAnalyticsConsent = useCallback(
		(consentGiven: boolean) => {
			updateSection((base) => ({
				analytics: { ...base.analytics, consentGiven },
			}));
			rpc.request.setAnalyticsConsent({ consentGiven }).catch(() => {});
		},
		[updateSection],
	);
	const updateDevinModel = useCallback(
		(model: string) => updateSection(() => ({ devin: { model } })),
		[updateSection],
	);
	const updateCodexSettings = useCallback(
		(patch: Partial<CodexSettings>) =>
			updateSection((base) => ({
				codex: { ...(base.codex ?? DEFAULT_CODEX), ...patch },
			})),
		[updateSection],
	);
	const updateProxyMode = useCallback(
		(mode: ProxyMode) => {
			proxyRevision.current++;
			updateSection((base) => ({ proxy: { ...base.proxy, mode } }));
		},
		[updateSection],
	);

	// Merge only the proxy after a Keychain operation. Other changes made
	// while it was pending (including a newer mode choice) must survive.
	const mergeProxy = useCallback(
		(proxy: ProxySettings, revision: number) => {
			const base = snapshot.current ?? fallbackSettings();
			publish({
				...base,
				proxy:
					proxyRevision.current === revision
						? proxy
						: { ...proxy, mode: base.proxy.mode },
			});
		},
		[publish],
	);

	const saveManualProxy = useCallback(
		(draft: ManualProxyDraft & { changePassword: boolean }) => {
			const revision = ++proxyRevision.current;
			return enqueue(async () => {
				const noProxy = draft.noProxy
					.split(/\r?\n|,/)
					.map((s) => s.trim())
					.filter((s) => s.length > 0);
				const result = await rpc.request.saveManualProxy({
					protocol: draft.protocol,
					host: draft.host.trim(),
					port: draft.port,
					username: draft.username.trim() || undefined,
					// Apenas envia password quando o usuário explicitamente quer alterar.
					password: draft.changePassword ? draft.password : undefined,
					noProxy,
				});
				if (result.ok) {
					const loaded = await rpc.request.loadSettings().catch(() => null);
					mergeProxy(
						loaded?.proxy ?? { ...snapshot.current?.proxy, mode: "manual" },
						revision,
					);
				}
				return result;
			}).catch(() => ({
				ok: false,
				error: "Não foi possível salvar o proxy.",
			}));
		},
		[enqueue, mergeProxy],
	);

	const clearManualProxy = useCallback(() => {
		const revision = ++proxyRevision.current;
		return enqueue(async () => {
			if (!(await rpc.request.clearManualProxy()))
				throw new Error("Não foi possível remover o proxy.");
			mergeProxy({ mode: "auto" }, revision);
		});
	}, [enqueue, mergeProxy]);

	const testProxyConnection =
		useCallback(async (): Promise<TestProxyResult> => {
			try {
				return await rpc.request.testProxyConnection({});
			} catch (err) {
				return {
					ok: false,
					latencyMs: 0,
					error: err instanceof Error ? err.message : String(err),
				};
			}
		}, []);

	const openDialog = useCallback((section?: SettingsSection) => {
		setInitialSection(section ?? null);
		setIsOpen(true);
	}, []);
	const closeDialog = useCallback(() => {
		setIsOpen(false);
		setInitialSection(null);
	}, []);

	const enabledOrder = settings?.plugins.enabledOrder ?? [];
	const customFilters = settings?.github.customFilters ?? [];
	const analyticsSettings = settings?.analytics ?? DEFAULT_ANALYTICS;
	const proxySettings = settings?.proxy ?? DEFAULT_PROXY;
	const codexSettings = settings?.codex ?? DEFAULT_CODEX;

	return (
		<SettingsContext.Provider
			value={{
				settings,
				settingsSaveError,
				retrySaveSettings,
				updateClaudeSettings,
				localSettings: settings?.local ?? DEFAULT_LOCAL_SETTINGS,
				updateLocalSettings,
				repositorySettings:
					settings?.github.repositories ?? DEFAULT_REPOSITORIES,
				updateRepositorySettings,
				hotkey: HOTKEYS[hotkeyStatus.key].label,
				hotkeyStatus,
				updateHotkey,
				enabledOrder,
				updateEnabledOrder,
				customFilters,
				updateCustomFilters,
				analyticsSettings,
				updateAnalyticsConsent,
				proxySettings,
				updateProxyMode,
				codexSettings,
				updateCodexSettings,
				updateDevinModel,
				saveManualProxy,
				clearManualProxy,
				testProxyConnection,
				isOpen,
				initialSection,
				openDialog,
				closeDialog,
			}}
		>
			{children}
		</SettingsContext.Provider>
	);
}

export function useSettings() {
	const ctx = useContext(SettingsContext);
	if (!ctx) throw new Error("useSettings must be used within SettingsProvider");
	return ctx;
}
