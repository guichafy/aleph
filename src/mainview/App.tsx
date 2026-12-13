import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { cn } from "@/lib/utils";

import { initRendererAnalytics, shutdownRendererAnalytics } from "./analytics";
import { AgentComposer } from "./components/agent-composer";
import { CalculatorResult } from "./components/calculator-result";
import { GitHubRepositories } from "./components/github-repositories";
import { ModeBar } from "./components/mode-bar";
import { ResultActions } from "./components/result-actions";
import { ResultItem } from "./components/result-item";
import { SearchInput } from "./components/search-input";
import {
	SearchTypeCombobox,
	type SearchTypeComboboxHandle,
} from "./components/search-type-combobox";
import { useAgentDrafts } from "./hooks/use-agent-drafts";
import { useLocalRoutes } from "./hooks/use-local-routes";
import { usePaletteSearch } from "./hooks/use-palette-search";
import { useWindowShown } from "./hooks/use-window-shown";
import { actionsFor } from "./providers/actions";
import { agentForProviderId } from "./providers/agent-sessions";
import { GitHubProvider, useGitHub } from "./providers/github-context";
import {
	ProviderContextProvider,
	useProvider,
} from "./providers/provider-context";
import { rpc, setDevinComposerHandler } from "./providers/rpc";
import type { SearchResult } from "./providers/types";
import { recordUse } from "./providers/usage";
import { SettingsProvider, useSettings } from "./settings/settings-context";
import { SettingsDialog, SettingsPanel } from "./settings/settings-dialog";

const COLLAPSED_HEIGHT = 160;
const EXPANDED_HEIGHT = 440;
const SETTINGS_HEIGHT = 760;
const SETTINGS_WIDTH = 1080;
const DEFAULT_WIDTH = 630;

function PaletteContent() {
	const {
		activeProvider,
		activeIndex,
		providers,
		cycleNext,
		cyclePrev,
		setIndex,
	} = useProvider();
	const agent = agentForProviderId(activeProvider.id);
	const {
		activeSubType,
		setSubType,
		customFilters,
		setLastSearchCached,
		lastSearchCached,
	} = useGitHub();
	const repositories =
		activeProvider.id === "github" &&
		activeSubType.kind === "native" &&
		activeSubType.type === "repos";
	const comboboxRef = useRef<SearchTypeComboboxHandle>(null);
	const {
		isOpen: isSettingsOpen,
		closeDialog,
		openDialog,
		localSettings,
	} = useSettings();
	const [isSettingsTabActive, setSettingsTabActive] = useState(false);
	const isSettingsViewActive = isSettingsTabActive && !isSettingsOpen;
	const [input, setInput] = useState<{ provider: string; text: string } | null>(
		null,
	);
	const modeTabCycleRef = useRef(false);
	const modeFocusFrameRef = useRef<number | null>(null);
	const cancelPendingModeFocus = useCallback(() => {
		if (modeFocusFrameRef.current === null) return;
		cancelAnimationFrame(modeFocusFrameRef.current);
		modeFocusFrameRef.current = null;
	}, []);
	useEffect(() => cancelPendingModeFocus, [cancelPendingModeFocus]);
	const actionRevision = useRef(0);
	const showProvider = useCallback(
		(id: string) => {
			const index = providers.findIndex((p) => p.id === id);
			if (index < 0) return false;
			actionRevision.current++;
			cancelPendingModeFocus();
			modeTabCycleRef.current = false;
			setSettingsTabActive(false);
			setIndex(index);
			modeFocusFrameRef.current = requestAnimationFrame(() => {
				modeFocusFrameRef.current = null;
				document
					.querySelector<HTMLElement>(
						"[data-palette-search], [data-palette-prompt]",
					)
					?.focus();
			});
			return true;
		},
		[providers, cancelPendingModeFocus, setIndex],
	);
	useEffect(() => {
		setDevinComposerHandler(() => {
			if (!showProvider("devin")) openDialog("plugin:devin:general");
			else if (isSettingsOpen) closeDialog();
		});
		return () => setDevinComposerHandler(null);
	}, [showProvider, openDialog, closeDialog, isSettingsOpen]);
	function tryPalette(id: string) {
		if (showProvider(id) && isSettingsOpen) closeDialog();
	}
	const {
		draft,
		update: updateDraft,
		rememberOptions,
		reviewActions,
		created,
	} = useAgentDrafts(agent, providers, showProvider);
	const query =
		draft?.text ?? (input?.provider === activeProvider.id ? input.text : "");
	const providerContext = useMemo(() => {
		if (activeProvider.id === "github")
			return {
				subType: activeSubType,
				onCacheStatus: setLastSearchCached,
				reviewActions,
			};
		if (activeProvider.id === "general") return localSettings;
	}, [
		activeProvider.id,
		activeSubType,
		setLastSearchCached,
		reviewActions,
		localSettings,
	]);
	const routes = useLocalRoutes(
		activeProvider.id === "general" && !isSettingsOpen && !isSettingsViewActive
			? query
			: "",
		providers,
		localSettings,
		(text) => {
			if (!showProvider("github")) return;
			setSubType({ kind: "native", type: "repos" });
			setInput({ provider: "github", text });
		},
	);
	const [isResourceConfigurationOpen, setResourceConfigurationOpen] =
		useState(false);
	const {
		results,
		resultsMatchQuery,
		selected,
		select,
		search: handleSearch,
		clear,
		isLoading,
		error,
		scope,
	} = usePaletteSearch(
		activeProvider,
		query,
		providerContext,
		isSettingsOpen || isSettingsViewActive || repositories,
		routes,
	);
	const [menu, setMenu] = useState<{
		id: string;
		returnFocus: HTMLElement | null;
	} | null>(null);
	const [actionError, setActionError] = useState<string | null>(null);
	const pending = useRef<number | null>(null);
	const menuResult = menu
		? results.find((item) => item.id === menu.id)
		: undefined;
	useLayoutEffect(() => {
		void scope;
		void query;
		actionRevision.current++;
		setMenu(null);
		setActionError(null);
	}, [scope, query]);
	useEffect(() => {
		if (menu && !menuResult) setMenu(null);
	}, [menu, menuResult]);
	const [isComboboxOpen, setIsComboboxOpen] = useState(false);
	const [windowShownRevision, setWindowShownRevision] = useState(0);

	const lastShownRefreshRef = useRef(Number.NEGATIVE_INFINITY);
	// Only agent prompts persist when switching tabs. A routed GitHub query is
	// already scoped to its destination before the provider change commits.
	useEffect(() => {
		setInput((current) =>
			current?.provider === activeProvider.id ? current : null,
		);
		setLastSearchCached(null);
	}, [activeProvider.id, setLastSearchCached]);
	const handleQueryChange = useCallback(
		(next: string) => {
			if (agent) updateDraft({ text: next });
			else setInput({ provider: activeProvider.id, text: next });
			setLastSearchCached(null);
		},
		[activeProvider.id, agent, setLastSearchCached, updateDraft],
	);
	const clearPalette = useCallback(() => {
		actionRevision.current++;
		handleQueryChange("");
		setActionError(null);
		setMenu(null);
		clear();
	}, [clear, handleQueryChange]);

	function openActions() {
		if (!selected) return;
		select(selected.id);
		setMenu({
			id: selected.id,
			returnFocus:
				document.activeElement instanceof HTMLElement
					? document.activeElement
					: null,
		});
	}
	async function selectResult(result: SearchResult, index = 0) {
		const revision = actionRevision.current;
		if (pending.current === revision || !results.includes(result)) return;
		const action = actionsFor(result)[index];
		if (!action) return;
		pending.current = revision;
		setActionError(null);
		setMenu(null);
		select(result.id);
		try {
			const ok = await action.run();
			if (ok === false) throw new Error();
			if (index === 0 && result.usageId)
				void recordUse(result.usageId, query).catch(() => {});
			if (actionRevision.current === revision && !(agent && query))
				clearPalette();
		} catch {
			if (actionRevision.current === revision)
				setActionError("Não foi possível concluir a ação. Tente novamente.");
		} finally {
			if (pending.current === revision) pending.current = null;
		}
	}

	// Fallback refresh on every window-shown signal. The hook combines the
	// authoritative bun-side push with DOM focus/visibility events; the
	// `claudeSessionsUpdate` push above is still the primary path (it carries
	// the session payload), this is only the no-payload "refresh now" hint.
	useWindowShown(() => {
		const now = performance.now();
		if (now - lastShownRefreshRef.current < 50) return;
		lastShownRefreshRef.current = now;
		setWindowShownRevision((revision) => revision + 1);
		if (activeProvider.id === "github" && !repositories) {
			clear();
			setMenu(null);
			setLastSearchCached(null);
		}
		if (
			activeProvider.id === "calc" ||
			activeProvider.id === "apps" ||
			activeProvider.id === "general" ||
			agentForProviderId(activeProvider.id) !== null
		) {
			handleSearch();
		}
	});

	const prevSubTypeRef = useRef(activeSubType);
	useEffect(() => {
		if (activeProvider.id !== "github") return;
		const prev = prevSubTypeRef.current;
		prevSubTypeRef.current = activeSubType;
		if (repositories || prev === activeSubType) return;
		if (!query.trim()) return;
		handleSearch();
	}, [activeProvider.id, activeSubType, handleSearch, query, repositories]);

	// Agent providers show recent sessions even with empty query
	const hasIdleResults =
		agentForProviderId(activeProvider.id) !== null &&
		results.length > 0 &&
		!query.trim();

	// Stable signal for window expansion: tracks user intent (typing) rather
	// than the in-flight fetch state, so the native window does not collapse
	// in the gap between keystroke and result arrival.
	const shouldShowResultsArea =
		agent !== null ||
		hasIdleResults ||
		query.trim().length > 0 ||
		activeProvider.id === "general" ||
		isComboboxOpen;
	const hasFreshResults = resultsMatchQuery && results.length > 0;
	const hasAnyResults = results.length > 0;

	// Defer the full-screen "Buscando..." flash so quick searches (calc, apps)
	// never show it. Only flips to true after isLoading stays true past 150ms.
	const [showLoadingState, setShowLoadingState] = useState(false);
	useEffect(() => {
		if (!isLoading) {
			setShowLoadingState(false);
			return;
		}
		const timer = setTimeout(() => setShowLoadingState(true), 150);
		return () => clearTimeout(timer);
	}, [isLoading]);

	// Resize native window only when typing intent or settings/combobox toggle.
	useEffect(() => {
		void windowShownRevision;
		const height =
			isSettingsOpen || isSettingsViewActive || isResourceConfigurationOpen
				? SETTINGS_HEIGHT
				: repositories
					? 500
					: agent
						? 540
						: shouldShowResultsArea
							? EXPANDED_HEIGHT
							: COLLAPSED_HEIGHT;
		const width =
			isSettingsOpen || isSettingsViewActive || isResourceConfigurationOpen
				? SETTINGS_WIDTH
				: repositories
					? 760
					: DEFAULT_WIDTH;
		rpc.request.resizeWindow({ height, width }).catch(() => {});
	}, [
		shouldShowResultsArea,
		repositories,
		isSettingsOpen,
		isResourceConfigurationOpen,
		isSettingsViewActive,
		agent,
		windowShownRevision,
	]);

	function handleKeyDown(e: React.KeyboardEvent) {
		if (
			e.defaultPrevented ||
			e.nativeEvent.isComposing ||
			e.nativeEvent.keyCode === 229
		)
			return;
		if (isSettingsOpen) return;
		const target = e.target;
		// React portals bubble through the owner tree. Popovers/dialogs have
		// their own focus scope and must never trigger palette actions.
		if (!(target instanceof HTMLElement) || !e.currentTarget.contains(target))
			return;
		if (
			e.key === "Escape" &&
			!e.ctrlKey &&
			!e.metaKey &&
			!e.altKey &&
			!e.shiftKey
		) {
			e.preventDefault();
			if (!e.repeat) rpc.request.hidePalette().catch(console.error);
			return;
		}
		if (
			isSettingsViewActive &&
			target.closest("#plugin-panel-settings") &&
			!(e.ctrlKey && e.key === "Tab")
		)
			return;
		const isSearch = target.matches("[data-palette-search]");
		const isPrompt = target.matches("[data-palette-prompt]");
		const isModeTab = target.matches('[role="tab"]');
		const isModifierKey = ["Alt", "Control", "Meta", "Shift"].includes(e.key);
		if (e.key !== "Tab" && !isModifierKey) modeTabCycleRef.current = false;
		if (
			e.key === "Tab" &&
			!e.metaKey &&
			!e.altKey &&
			(e.ctrlKey ||
				isSearch ||
				(isPrompt && (e.shiftKey || modeTabCycleRef.current)) ||
				(isModeTab && (e.shiftKey || modeTabCycleRef.current)))
		) {
			e.preventDefault();
			modeTabCycleRef.current = true;
			const surface = e.currentTarget;
			let nextIsSettings = false;
			if (isSettingsViewActive) {
				setSettingsTabActive(false);
				setIndex(e.shiftKey ? providers.length - 1 : 0);
			} else if (e.shiftKey && activeIndex === 0) {
				nextIsSettings = true;
				setSettingsTabActive(true);
			} else if (!e.shiftKey && activeIndex === providers.length - 1) {
				nextIsSettings = true;
				setSettingsTabActive(true);
			} else if (e.shiftKey) {
				cyclePrev();
			} else {
				cycleNext();
			}
			if (nextIsSettings) {
				document.getElementById("plugin-tab-settings")?.focus();
			} else {
				const input = surface.querySelector<HTMLElement>(
					"[data-palette-search], [data-palette-prompt]",
				);
				if (input) input.focus();
				cancelPendingModeFocus();
				modeFocusFrameRef.current = requestAnimationFrame(() => {
					modeFocusFrameRef.current = null;
					const focused = document.activeElement;
					if (focused instanceof HTMLElement && focused.closest('[role="tab"]'))
						return;
					surface
						.querySelector<HTMLElement>(
							"[data-palette-search], [data-palette-prompt]",
						)
						?.focus();
				});
			}
			return;
		}
		if (
			e.metaKey &&
			e.key.toLowerCase() === "k" &&
			!e.ctrlKey &&
			!e.altKey &&
			!e.shiftKey &&
			(isSearch || target.closest("[data-palette-result]")) &&
			selected
		) {
			e.preventDefault();
			openActions();
			return;
		}
		if (!isSettingsViewActive && activeProvider.id === "github" && e.metaKey) {
			if (e.key === "f" || e.key === "F") {
				e.preventDefault();
				comboboxRef.current?.open();
				return;
			}
			const digit = e.key;
			if (digit >= "0" && digit <= "9") {
				const num = Number(digit);
				if (num >= 1 && num <= 4) {
					e.preventDefault();
					const type = (["repos", "code", "issues", "users"] as const)[num - 1];
					setSubType({ kind: "native", type });
					return;
				}
				const customIdx = num === 0 ? 5 : num - 5;
				if (customIdx >= 0 && customFilters[customIdx]) {
					e.preventDefault();
					setSubType({ kind: "custom", filter: customFilters[customIdx] });
					return;
				}
			}
		}
		if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
		const result = target.closest<HTMLElement>("[data-palette-result]");
		if (!isSearch && !isPrompt && !result) return;
		if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			// A multiline draft owns its caret; empty prompts can reach recents.
			if (isPrompt && query.length > 0) return;
			const items = Array.from(
				e.currentTarget.querySelectorAll<HTMLElement>("[data-palette-result]"),
			);
			if (!items.length) return;
			e.preventDefault();
			const current = result ? items.indexOf(result) : -1;
			if (e.key === "ArrowUp" && current === 0) {
				e.currentTarget
					.querySelector<HTMLElement>(
						"[data-palette-search], [data-palette-prompt]",
					)
					?.focus();
			} else {
				const next =
					current < 0
						? e.key === "ArrowDown"
							? 0
							: items.length - 1
						: Math.min(
								current + (e.key === "ArrowDown" ? 1 : -1),
								items.length - 1,
							);
				items[next].focus();
			}
			return;
		}
		// Buttons activate via their native click, and the composer submits its form.
		if (e.key === "Enter" && isSearch) {
			e.preventDefault();
			if (selected) {
				void selectResult(selected);
			} else if (activeProvider.id !== "calc" && activeProvider.id !== "apps") {
				handleSearch();
			}
			return;
		}
	}

	const isCalc = activeProvider.id === "calc";
	const calcResult = isCalc && results.length > 0 ? results[0] : null;

	return (
		<div
			role="application"
			className="palette-surface flex flex-col h-screen overflow-hidden"
			onKeyDown={handleKeyDown}
			onPointerDownCapture={() => {
				cancelPendingModeFocus();
				modeTabCycleRef.current = false;
			}}
		>
			<ModeBar
				isSettingsActive={isSettingsViewActive}
				onSelectProvider={(index) => {
					cancelPendingModeFocus();
					modeTabCycleRef.current = false;
					setSettingsTabActive(false);
					setIndex(index);
				}}
				onSelectSettings={() => {
					cancelPendingModeFocus();
					modeTabCycleRef.current = false;
					setSettingsTabActive(true);
				}}
			/>
			{isSettingsViewActive ? (
				<div
					role="tabpanel"
					id="plugin-panel-settings"
					aria-labelledby="plugin-tab-settings"
					className="flex min-h-0 flex-1"
				>
					<SettingsPanel onTryPalette={tryPalette} />
				</div>
			) : (
				<div
					role="tabpanel"
					id={`plugin-panel-${activeProvider.id}`}
					aria-labelledby={`plugin-tab-${activeProvider.id}`}
					className="flex min-h-0 flex-1 flex-col"
				>
					{repositories && isSettingsOpen ? null : repositories ? (
						<GitHubRepositories
							query={query}
							onChange={handleQueryChange}
							typePicker={
								<SearchTypeCombobox
									ref={comboboxRef}
									onOpenChange={setIsComboboxOpen}
								/>
							}
						/>
					) : agent ? (
						<AgentComposer
							initialOptions={draft?.options}
							pending={draft?.pending}
							onPendingChange={(pending) => updateDraft({ pending })}
							onOptionsChange={rememberOptions}
							key={agent}
							agent={agent}
							value={query}
							onChange={handleQueryChange}
							onCreated={created}
							onResume={
								agent === "devin" && selected
									? () => void selectResult(selected)
									: undefined
							}
							onConfigurationOpenChange={setResourceConfigurationOpen}
						/>
					) : (
						<div className="border-b px-4 py-3 flex items-center gap-2">
							{activeProvider.id === "github" && (
								<SearchTypeCombobox
									ref={comboboxRef}
									onOpenChange={setIsComboboxOpen}
								/>
							)}
							<SearchInput
								placeholder={activeProvider.placeholder}
								value={query}
								onChange={handleQueryChange}
							/>
						</div>
					)}

					{repositories ? null : isCalc && shouldShowResultsArea ? (
						<div className="flex-1">
							<CalculatorResult
								expression={query}
								result={calcResult?.title ?? null}
								error={
									calcResult?.id === "calc-error"
										? (calcResult.subtitle ?? null)
										: (error ?? null)
								}
							/>
						</div>
					) : shouldShowResultsArea ? (
						<div className="flex-1 flex flex-col overflow-hidden">
							{agent && (
								<p className="px-5 pt-3 pb-1 text-xs text-muted-foreground">
									Sessões recentes
								</p>
							)}
							{hasAnyResults ? (
								<ScrollArea
									className={cn(
										"flex-1 transition-opacity duration-150",
										isLoading && !hasFreshResults && "opacity-70",
									)}
								>
									<div className="p-2">
										{results.map((result) => (
											<ResultItem
												key={result.id}
												result={result}
												isSelected={result.id === selected?.id}
												onSelect={() => selectResult(result)}
												onFocus={() => select(result.id)}
											/>
										))}
									</div>
								</ScrollArea>
							) : showLoadingState ? (
								<div className="flex-1 flex items-center justify-center">
									<p className="text-sm text-muted-foreground animate-pulse">
										Buscando...
									</p>
								</div>
							) : error ? (
								<div className="flex-1 flex items-center justify-center px-4">
									<p className="text-sm text-destructive text-center">
										{error}
									</p>
								</div>
							) : !isLoading && resultsMatchQuery ? (
								<div className="flex-1 flex items-center justify-center">
									<p className="text-sm text-muted-foreground">
										{agent
											? "Sua próxima conversa começa acima."
											: "Nenhum resultado encontrado"}
									</p>
								</div>
							) : (
								<div className="flex-1" />
							)}
						</div>
					) : null}

					{menuResult && menu && (
						<ResultActions
							result={menuResult}
							returnFocus={menu.returnFocus}
							onDismiss={() => setMenu(null)}
							onChoose={(index) => void selectResult(menuResult, index)}
						/>
					)}
					{actionError && (
						<p role="alert" className="px-4 py-1 text-xs text-destructive">
							{actionError}
						</p>
					)}
					{!repositories && shouldShowResultsArea && (
						<div className="flex items-center justify-between px-4 py-1.5 border-t border-border/40">
							<span className="text-[10px] text-muted-foreground/60">
								{agent === "devin"
									? "↑↓ navegar"
									: agent
										? "Recursos configuráveis por conversa"
										: "↑↓ navegar"}
							</span>
							{activeProvider.id === "github" && lastSearchCached === true && (
								<span className="text-[10px] text-amber-300/80">⚡ cache</span>
							)}
							{activeProvider.id === "github" && lastSearchCached === false && (
								<span className="text-[10px] text-blue-300/70">🌐 rede</span>
							)}
							<div className="flex items-center gap-3 text-[11px] text-muted-foreground">
								{selected && (
									<button
										type="button"
										className="rounded px-2 py-0.5 hover:bg-accent hover:text-foreground"
										onClick={openActions}
									>
										Ações <kbd>⌘K</kbd>
									</button>
								)}
								<span>
									{agent === "devin" && selected && !query.trim()
										? "↵ retomar"
										: agent
											? "↵ iniciar · ⇧↵ nova linha"
											: selected
												? `↵ ${(selected.primaryLabel ?? "Abrir").toLowerCase()}`
												: "↵ buscar"}
								</span>
							</div>
						</div>
					)}
				</div>
			)}
			<SettingsDialog onTryPalette={tryPalette} />
		</div>
	);
}

function AnalyticsInitializer() {
	const { analyticsSettings } = useSettings();

	useEffect(() => {
		if (analyticsSettings.consentGiven && analyticsSettings.anonymousId) {
			initRendererAnalytics(analyticsSettings.anonymousId);
		} else {
			shutdownRendererAnalytics();
		}
	}, [analyticsSettings.consentGiven, analyticsSettings.anonymousId]);

	return null;
}

function App() {
	return (
		<SettingsProvider>
			<AnalyticsInitializer />
			<ProviderContextProvider>
				<GitHubProvider>
					<PaletteContent />
				</GitHubProvider>
			</ProviderContextProvider>
		</SettingsProvider>
	);
}

export default App;
