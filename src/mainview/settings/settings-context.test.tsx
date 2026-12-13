import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const loadSettings = vi.fn();
const getPaletteHotkey = vi.fn();
const setPaletteHotkey = vi.fn();
const saveSettings = vi.fn();
const saveManualProxyRpc = vi.fn();
const clearManualProxyRpc = vi.fn();
const testProxyConnection = vi.fn();
const setAnalyticsConsent = vi.fn();
let openPreferencesHandler:
	| ((args?: { section?: string | null }) => void)
	| null = null;

vi.mock("../providers/rpc", () => ({
	rpc: {
		request: {
			loadSettings,
			getPaletteHotkey,
			setPaletteHotkey,
			saveSettings,
			saveManualProxy: saveManualProxyRpc,
			clearManualProxy: clearManualProxyRpc,
			testProxyConnection,
			setAnalyticsConsent,
		},
	},
	setOpenPreferencesHandler: (handler: typeof openPreferencesHandler) => {
		openPreferencesHandler = handler;
	},
}));

vi.mock("../providers/registry", () => ({
	KNOWN_PLUGIN_IDS: ["general", "github", "claude", "codex", "devin"],
	DEFAULT_ENABLED_ORDER: ["general", "github", "claude"],
}));

const { SettingsProvider, useSettings } = await import("./settings-context");

function defaultRemoteSettings() {
	return {
		version: 1,
		plugins: { enabledOrder: ["github", "general"] },
		github: { customFilters: [], hasToken: false },
		analytics: { consentGiven: false, anonymousId: "anon-1" },
		claude: {
			authMode: "anthropic" as const,
			model: "claude-sonnet-4-6",
			permissionMode: "acceptEdits" as const,
		},
		proxy: { mode: "auto" as const },
	};
}

function wrapper({ children }: { children: React.ReactNode }) {
	return <SettingsProvider>{children}</SettingsProvider>;
}

describe("SettingsProvider", () => {
	beforeEach(() => {
		loadSettings.mockReset();
		getPaletteHotkey
			.mockReset()
			.mockResolvedValue({ key: "cmd-shift", available: true });
		setPaletteHotkey.mockReset();
		saveSettings.mockReset().mockResolvedValue(true);
		saveManualProxyRpc.mockReset().mockResolvedValue({ ok: true });
		clearManualProxyRpc.mockReset().mockResolvedValue(true);
		testProxyConnection.mockReset();
		setAnalyticsConsent.mockReset().mockResolvedValue(true);
		openPreferencesHandler = null;
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it("preserves all five plugins and saves Devin's model through the shared debounce", async () => {
		const enabledOrder = ["general", "codex", "github", "claude", "devin"];
		loadSettings.mockResolvedValue({
			...defaultRemoteSettings(),
			plugins: { enabledOrder },
		});
		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() =>
			expect(result.current.enabledOrder).toEqual(enabledOrder),
		);
		expect(result.current.settings?.devin).toEqual({ model: "default" });
		act(() => result.current.updateDevinModel("test-model"));
		await waitFor(() =>
			expect(saveSettings).toHaveBeenCalledWith(
				expect.objectContaining({
					plugins: { enabledOrder },
					devin: { model: "test-model" },
				}),
			),
		);
	});

	it("coalesces independent Claude, local, plugin and repository preferences", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());
		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());
		vi.useFakeTimers({ shouldAdvanceTime: true });
		act(() => {
			result.current.updateLocalSettings({ apps: false });
			result.current.updateRepositorySettings({ scope: "stars" });
			result.current.updateEnabledOrder(["general", "codex"]);
			result.current.updateClaudeSettings({ model: "opus" });
			result.current.updateLocalSettings({ calc: false });
		});
		await act(async () => {
			await vi.advanceTimersByTimeAsync(160);
		});
		expect(saveSettings).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({
				plugins: { enabledOrder: ["general", "codex"] },
				local: expect.objectContaining({
					apps: false,
					calc: false,
					bookmarks: true,
				}),
				claude: expect.objectContaining({
					model: "opus",
					permissionMode: "acceptEdits",
				}),
				github: {
					customFilters: [],
					hasToken: false,
					repositories: { scope: "stars" },
				},
			}),
		);
	});
	it("merges GitHub edits into the latest preferences when a directory picker returns", async () => {
		const base = defaultRemoteSettings();
		const filters = [
			{
				id: "team",
				name: "Equipe",
				kind: "team-repos",
				org: "org",
				team: "devs",
			},
		];
		loadSettings.mockResolvedValue({
			...base,
			github: {
				...base.github,
				customFilters: filters,
				repositories: {
					directory: "/old",
					scope: "org",
					organization: "example",
				},
			},
		});
		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());
		vi.useFakeTimers({ shouldAdvanceTime: true });
		const choose = result.current.updateRepositorySettings;
		act(() => {
			result.current.updateRepositorySettings({ editor: "finder" });
			choose({ directory: "/new" });
		});
		await act(async () => {
			await vi.advanceTimersByTimeAsync(160);
		});
		const preferences = {
			scope: "org",
			organization: "example",
			editor: "finder",
			directory: "/new",
		};
		expect(result.current.repositorySettings).toEqual(preferences);
		expect(saveSettings.mock.calls[0][0].github).toEqual({
			...base.github,
			customFilters: filters,
			repositories: preferences,
		});
		act(() =>
			result.current.updateRepositorySettings({ directory: undefined }),
		);
		expect(result.current.repositorySettings).toEqual({
			...preferences,
			directory: undefined,
		});
	});
	it("does not let a delayed shortcut read overwrite a confirmed replacement", async () => {
		const pending = Promise.withResolvers<unknown>();
		getPaletteHotkey.mockReturnValueOnce(pending.promise);
		setPaletteHotkey.mockResolvedValue({ key: "cmd-option", available: true });
		loadSettings.mockResolvedValue(defaultRemoteSettings());
		const { result } = renderHook(() => useSettings(), { wrapper });
		await act(async () => {
			await result.current.updateHotkey("cmd-option");
			pending.resolve({ key: "cmd-shift", available: true });
		});
		expect(result.current.hotkey).toBe("⌘⌥Espaço");
		expect(setPaletteHotkey).toHaveBeenCalledWith({ key: "cmd-option" });
		expect(saveSettings).not.toHaveBeenCalled();
	});
	it("surfaces a refused or rejected save and retries the latest state", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());
		saveSettings
			.mockResolvedValueOnce(false)
			.mockRejectedValueOnce(new Error("storage unavailable"));
		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());
		vi.useFakeTimers({ shouldAdvanceTime: true });
		act(() => result.current.updateLocalSettings({ apps: false }));
		await act(async () => {
			await vi.advanceTimersByTimeAsync(160);
		});
		expect(result.current.settingsSaveError).toMatch(/salvar/);
		await act(async () => result.current.retrySaveSettings());
		expect(result.current.settingsSaveError).toMatch(/salvar/);
		await act(async () => {
			result.current.updateClaudeSettings({ model: "opus" });
			result.current.retrySaveSettings();
		});
		expect(saveSettings).toHaveBeenCalledTimes(3);
		expect(saveSettings.mock.calls[2][0]).toMatchObject({
			local: { apps: false },
			claude: { model: "opus" },
		});
		expect(result.current.settingsSaveError).toBeNull();
	});
	it("merges proxy reloads without erasing concurrent analytics, local or mode changes", async () => {
		const snapshot = defaultRemoteSettings();
		const pending = Promise.withResolvers<{ ok: true }>();
		saveManualProxyRpc.mockReturnValueOnce(pending.promise);
		loadSettings.mockResolvedValueOnce(snapshot).mockResolvedValue({
			...snapshot,
			proxy: { mode: "manual", manual: { host: "new.example" } },
		});
		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());
		vi.useFakeTimers({ shouldAdvanceTime: true });
		await act(async () => {
			const write = result.current.saveManualProxy({
				host: "new.example",
				port: 8888,
				username: "",
				password: "",
				changePassword: false,
				noProxy: "",
				protocol: "http",
			});
			result.current.updateAnalyticsConsent(true);
			result.current.updateLocalSettings({ bookmarks: false });
			result.current.updateProxyMode("system");
			await vi.advanceTimersByTimeAsync(160);
			expect(saveSettings).not.toHaveBeenCalled();
			pending.resolve({ ok: true });
			await write;
		});
		expect(saveSettings).toHaveBeenCalledOnce();
		expect(saveSettings.mock.calls[0][0]).toMatchObject({
			analytics: { consentGiven: true },
			proxy: { mode: "system", manual: { host: "new.example" } },
			local: { bookmarks: false },
		});
		expect(result.current.analyticsSettings.consentGiven).toBe(true);
		expect(result.current.proxySettings.mode).toBe("system");
		expect(result.current.localSettings.bookmarks).toBe(false);
	});
	it("keeps newer edits and only reports the latest save result", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());
		const pending = Promise.withResolvers<boolean>();
		saveSettings.mockReturnValueOnce(pending.promise);
		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());
		vi.useFakeTimers({ shouldAdvanceTime: true });
		await act(async () => {
			result.current.updateLocalSettings({ apps: false });
			await vi.advanceTimersByTimeAsync(160);
			result.current.updateLocalSettings({ bookmarks: false });
			await vi.advanceTimersByTimeAsync(160);
			expect(saveSettings).toHaveBeenCalledOnce();
			pending.resolve(false);
		});
		expect(saveSettings).toHaveBeenCalledTimes(2);
		expect(result.current.settingsSaveError).toBeNull();
		expect(saveSettings.mock.calls[1][0]).toMatchObject({
			local: { apps: false, bookmarks: false },
		});
	});
	it("loads settings on mount and exposes enabledOrder", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());

		const { result } = renderHook(() => useSettings(), { wrapper });

		await waitFor(() => {
			expect(result.current.enabledOrder).toEqual(["github", "general"]);
		});
		expect(result.current.settings).not.toBeNull();
	});

	it("falls back to defaults when loadSettings rejects", async () => {
		loadSettings.mockRejectedValue(new Error("fs broken"));

		const { result } = renderHook(() => useSettings(), { wrapper });

		await waitFor(() => {
			expect(result.current.settings).not.toBeNull();
		});
		expect(result.current.enabledOrder).toEqual([
			"general",
			"github",
			"claude",
		]);
	});

	it("sanitizes unknown plugin ids and duplicates out of enabledOrder", async () => {
		loadSettings.mockResolvedValue({
			...defaultRemoteSettings(),
			plugins: {
				enabledOrder: ["github", "github", "does-not-exist", "calc"],
			},
		});

		const { result } = renderHook(() => useSettings(), { wrapper });

		await waitFor(() => {
			expect(result.current.enabledOrder).toEqual(["github", "general"]);
		});
	});

	it("debounces saveSettings on updateEnabledOrder", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());

		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());

		vi.useFakeTimers({ shouldAdvanceTime: true });
		act(() => {
			result.current.updateEnabledOrder(["calc", "github"]);
		});
		expect(saveSettings).not.toHaveBeenCalled();

		await act(async () => {
			await vi.advanceTimersByTimeAsync(160);
		});

		expect(saveSettings).toHaveBeenCalledTimes(1);
		expect(saveSettings.mock.calls[0][0].plugins.enabledOrder).toEqual([
			"general",
			"github",
		]);
	});

	it("coalesces rapid updates into a single save call", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());

		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());

		vi.useFakeTimers({ shouldAdvanceTime: true });
		act(() => {
			result.current.updateEnabledOrder(["github"]);
			result.current.updateEnabledOrder(["calc", "github"]);
			result.current.updateEnabledOrder(["apps", "github"]);
		});

		await act(async () => {
			await vi.advanceTimersByTimeAsync(160);
		});

		expect(saveSettings).toHaveBeenCalledTimes(1);
		expect(saveSettings.mock.calls[0][0].plugins.enabledOrder).toEqual([
			"general",
			"github",
		]);
	});

	it("updateCustomFilters persists new filters", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());
		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());

		vi.useFakeTimers({ shouldAdvanceTime: true });
		act(() => {
			result.current.updateCustomFilters([
				{
					id: "f1",
					kind: "search",
					name: "Aleph issues",
					baseType: "issues",
					qualifiers: "repo:guichafy/aleph",
				},
			]);
		});

		await act(async () => {
			await vi.advanceTimersByTimeAsync(160);
		});

		expect(result.current.customFilters).toHaveLength(1);
		expect(saveSettings.mock.calls[0][0].github.customFilters[0].id).toBe("f1");
	});

	it("updateAnalyticsConsent also calls setAnalyticsConsent RPC", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());
		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());

		vi.useFakeTimers({ shouldAdvanceTime: true });
		act(() => {
			result.current.updateAnalyticsConsent(true);
		});

		expect(setAnalyticsConsent).toHaveBeenCalledWith({ consentGiven: true });

		await act(async () => {
			await vi.advanceTimersByTimeAsync(160);
		});
		expect(saveSettings.mock.calls[0][0].analytics.consentGiven).toBe(true);
	});

	it("saveManualProxy forwards trimmed host and parsed noProxy list, then reloads settings", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());
		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());

		loadSettings.mockResolvedValue({
			...defaultRemoteSettings(),
			proxy: {
				mode: "manual",
				manual: {
					protocol: "http",
					host: "proxy.local",
					port: 8080,
					hasPassword: false,
					noProxy: ["localhost", "127.0.0.1"],
				},
			},
		});

		await act(async () => {
			await result.current.saveManualProxy({
				protocol: "http",
				host: "  proxy.local  ",
				port: 8080,
				username: " user ",
				password: "secret",
				noProxy: "localhost\n127.0.0.1,  ,",
				changePassword: true,
			});
		});

		expect(saveManualProxyRpc).toHaveBeenCalledWith({
			protocol: "http",
			host: "proxy.local",
			port: 8080,
			username: "user",
			password: "secret",
			noProxy: ["localhost", "127.0.0.1"],
		});
		expect(result.current.proxySettings.mode).toBe("manual");
	});

	it("saveManualProxy omits password when changePassword is false", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());
		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());

		await act(async () => {
			await result.current.saveManualProxy({
				protocol: "http",
				host: "proxy.local",
				port: 8080,
				username: "",
				password: "will-be-ignored",
				noProxy: "",
				changePassword: false,
			});
		});

		expect(saveManualProxyRpc.mock.calls[0][0].password).toBeUndefined();
	});

	it("testProxyConnection returns error shape when RPC throws", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());
		testProxyConnection.mockRejectedValue(new Error("boom"));

		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());

		let probe: Awaited<ReturnType<typeof result.current.testProxyConnection>>;
		await act(async () => {
			probe = await result.current.testProxyConnection();
		});

		expect(probe!.ok).toBe(false);
		expect(probe!.error).toBe("boom");
	});

	it("openDialog / closeDialog toggle isOpen", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());
		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());

		expect(result.current.isOpen).toBe(false);

		act(() => result.current.openDialog("plugins"));
		expect(result.current.isOpen).toBe(true);
		expect(result.current.initialSection).toBe("plugins");

		act(() => result.current.closeDialog());
		expect(result.current.isOpen).toBe(false);
		expect(result.current.initialSection).toBeNull();
	});

	it("openPreferences message from main process opens dialog", async () => {
		loadSettings.mockResolvedValue(defaultRemoteSettings());
		const { result } = renderHook(() => useSettings(), { wrapper });
		await waitFor(() => expect(result.current.settings).not.toBeNull());

		act(() => {
			openPreferencesHandler?.({ section: "network" });
		});

		expect(result.current.isOpen).toBe(true);
		expect(result.current.initialSection).toBe("network");
	});
});
