import { useCallback, useEffect, useRef, useState } from "react";
import { ConversationConfiguration } from "@/components/agents/conversation-configuration";
import {
	DevinStrip,
	devinModels,
	useDevinConnection,
} from "@/components/agents/devin-connection";
import { DevinMcp } from "@/components/agents/devin-mcp";
import { configureResourceRpc } from "@/components/agents/resource-rpc";
import {
	PromptInput,
	PromptInputFooter,
	PromptInputSubmit,
	PromptInputTextarea,
	PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import {
	CommandSuggestions,
	commandKeyDown,
} from "@/components/claude/command-suggestions";
import { ModelPicker } from "@/components/claude/model-picker";
import type { AgentKind, ProtocolModelInfo } from "@/shared/agent-protocol";
import type {
	ExtensionChoices,
	ExtensionCommandSummary,
	ExtensionInventory,
} from "@/shared/extension-rpc";
import type { McpServerSummary } from "@/shared/mcp";
import type { SkillSummary } from "@/shared/skills";
import { useWindowShown } from "../hooks/use-window-shown";
import { rpc } from "../providers/rpc";
import { usePackageReview } from "../settings/agent-resources/use-resource-library";
import { useSettings } from "../settings/settings-context";

export interface AgentDraftOptions {
	modelOverride: string | null;
	defaults: string;
	choices: ExtensionChoices;
}

interface AgentComposerProps {
	pending?: boolean;
	onPendingChange?: (pending: boolean) => void;
	initialOptions?: AgentDraftOptions;
	onOptionsChange?: (options: AgentDraftOptions) => void;
	agent: AgentKind;
	value: string;
	onChange: (value: string) => void;
	onCreated: () => void;
	onResume?: () => void;
	onConfigurationOpenChange?: (open: boolean) => void;
}

export function AgentComposer({
	agent,
	value,
	onChange,
	onCreated,
	onResume,
	onConfigurationOpenChange,
	initialOptions,
	pending,
	onPendingChange,
	onOptionsChange,
}: AgentComposerProps) {
	configureResourceRpc(rpc);
	const { settings, codexSettings, isOpen, openDialog } = useSettings();
	const devin = agent === "devin";
	const connection = useDevinConnection(devin && !isOpen, rpc.request);
	const offline = devin && !connection.connected;
	const wasSettingsOpen = useRef(isOpen);
	const defaultSignature = useRef(initialOptions?.defaults ?? "");
	const [modelOverride, setModelOverride] = useState<string | null>(
		initialOptions?.modelOverride ?? null,
	);
	const model =
		modelOverride ??
		(devin
			? (settings?.devin?.model ?? "default")
			: agent === "codex"
				? codexSettings.model
				: settings?.claude.model);
	const [models, setModels] = useState<ProtocolModelInfo[]>([]);
	const [modelError, setModelError] = useState<string | null>(null);
	const [modelAttempt, setModelAttempt] = useState(0);
	const [skills, setSkills] = useState<SkillSummary[]>([]);
	const [selected, setSelected] = useState<string[]>(
		initialOptions?.choices.skillIds ?? [],
	);
	const [inventory, setInventory] = useState<ExtensionInventory | null>(null);
	const [servers, setServers] = useState<McpServerSummary[]>([]);
	const [extra, setExtra] = useState<Omit<ExtensionChoices, "skillIds">>({
		extensionSelections: initialOptions?.choices.extensionSelections ?? [],
		builtinCommandNames: initialOptions?.choices.builtinCommandNames ?? [],
		mcpServerIds: initialOptions?.choices.mcpServerIds ?? [],
	});
	const [selectionError, setSelectionError] = useState<string | null>(null);

	const [checking, setChecking] = useState(false);
	const [commands, setCommands] = useState<ExtensionCommandSummary[]>([]);
	const [commandIndex, setCommandIndex] = useState(0);
	const [dismissCommands, setDismissCommands] = useState(false);
	const commandMatches =
		dismissCommands || !/^\/[^\s]*$/.test(value)
			? []
			: commands.filter((c) => `/${c.name}`.startsWith(value));
	const libraryReview = usePackageReview(
		agent,
		inventory?.installed ?? [],
		extra.extensionSelections,
	);

	const [loading, setLoading] = useState(true);
	const [sending, setSubmitting] = useState(false);
	const submitting = sending || !!pending;
	const [configuring, setConfiguring] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [catalogError, setCatalogError] = useState<string | null>(null);
	const textarea = useRef<HTMLTextAreaElement>(null);
	const inFlight = useRef(false);
	const mounted = useRef(true);
	const catalogRequest = useRef(0);
	const selectionInitialized = useRef<AgentKind | null>(
		initialOptions ? agent : null,
	);
	const label = devin ? "Devin" : agent === "claude" ? "Claude" : "Codex";
	const resolvedId = models.find((item) => item.value === model)?.resolvesTo;
	const resolvedLabel =
		models.find((item) => item.value === resolvedId)?.displayName ?? resolvedId;
	// biome-ignore lint/correctness/useExhaustiveDependencies: modelAttempt restarts discovery only after an explicit retry.
	useEffect(() => {
		let cancelled = false;
		setModelError(null);
		const load = async () => {
			try {
				const result =
					agent === "devin"
						? devinModels(offline ? [] : await rpc.request.devinListModels())
						: agent === "codex"
							? await rpc.request.codexListModels()
							: await rpc.request.claudeListSupportedModels();
				if (!cancelled) setModels(result.models);
			} catch (err) {
				if (!cancelled)
					setModelError(
						err instanceof Error
							? err.message
							: "Não foi possível carregar os modelos.",
					);
			}
		};
		void load();
		return () => {
			cancelled = true;
		};
	}, [agent, modelAttempt, offline]);
	const loadCatalog = useCallback(
		async (preserveSelection = false) => {
			const requestId = ++catalogRequest.current;
			setLoading(true);
			setCatalogError(null);
			try {
				if (agent === "devin") {
					const servers = await rpc.request.agentMcpList();
					if (!mounted.current || requestId !== catalogRequest.current) return;
					setServers(servers.filter((s) => !s.packageId));
					return;
				}
				const [catalog, library, mcp] = await Promise.all([
					rpc.request.agentListSkills({ agent }),
					rpc.request.agentExtensionInventory({ agent }),
					rpc.request.agentMcpList(),
				]);
				if (!mounted.current || requestId !== catalogRequest.current) return;
				setSkills(catalog);
				setInventory(library);
				setServers(mcp);
				const signature = JSON.stringify({
					agent,
					extensions: library.defaults ?? null,
					skills: library.skillDefaults ?? null,
					mcp: mcp
						.filter((s) => s.defaults[agent] && !s.packageId)
						.map((s) => s.id),
				});
				const wasInitialized = selectionInitialized.current === agent;
				selectionInitialized.current = agent;
				const applyDefaults =
					!preserveSelection || signature !== defaultSignature.current;
				defaultSignature.current = signature;
				if (applyDefaults) {
					setExtra((previous) => ({
						extensionSelections: library.defaults?.selections ?? [],
						builtinCommandNames:
							library.defaults?.builtinCommandNames ??
							(preserveSelection && wasInitialized
								? previous.builtinCommandNames
								: library.builtins.map((b) => b.name)),
						mcpServerIds: mcp
							.filter((s) => s.defaults[agent] && !s.packageId)
							.map((s) => s.id),
					}));
					setSelected(
						catalog
							.filter(
								(skill) =>
									!skill.unavailableReason && skill.defaultFor.includes(agent),
							)
							.map((skill) => skill.id),
					);
				}
			} catch (err) {
				if (mounted.current && requestId === catalogRequest.current)
					setCatalogError(
						err instanceof Error
							? err.message
							: devin
								? "Não foi possível carregar os servidores MCP."
								: "Não foi possível carregar as Skills.",
					);
			} finally {
				if (mounted.current && requestId === catalogRequest.current)
					setLoading(false);
			}
		},
		[agent, devin],
	);
	useEffect(() => {
		mounted.current = true;
		void loadCatalog(selectionInitialized.current === agent);
		return () => {
			mounted.current = false;
		};
	}, [loadCatalog, agent]);

	// Keep drafts in memory per agent. Revalidate restored selections against the
	// current inventory and apply new defaults if preferences changed while away.
	useEffect(() => {
		if (loading || catalogError || (!inventory && agent !== "devin")) return;
		onOptionsChange?.({
			modelOverride,
			defaults: defaultSignature.current,
			choices: { skillIds: selected, ...extra },
		});
	}, [
		agent,
		loading,
		catalogError,
		inventory,
		modelOverride,
		selected,
		extra,
		onOptionsChange,
	]);
	useEffect(() => {
		if (wasSettingsOpen.current && !isOpen) void loadCatalog(true);
		wasSettingsOpen.current = isOpen;
	}, [isOpen, loadCatalog]);

	useEffect(() => {
		if (loading || catalogError || (!inventory && agent !== "devin")) return;
		let cancelled = false;
		const stale =
			inventory &&
			extra.extensionSelections.some(
				(selection) =>
					!inventory.installed.some(
						(pkg) =>
							pkg.id === selection.packageId &&
							pkg.revision === selection.revision,
					),
			);
		const unavailableMcp = extra.mcpServerIds.find(
			(id) =>
				!servers.some(
					(s) =>
						s.id === id && !s.packageId && s.authentication?.ready !== false,
				),
		);
		if (
			selected.some(
				(id) =>
					!skills.some((skill) => skill.id === id && !skill.unavailableReason),
			)
		) {
			setSelectionError("Skill indisponível. Revise em Configurar → Skills.");
			setChecking(false);
			return;
		}
		if (unavailableMcp) {
			setSelectionError(
				servers.find((s) => s.id === unavailableMcp)?.authentication?.reason ??
					"Servidor MCP indisponível. Revise em Configurar → MCP.",
			);
			setChecking(false);
			return;
		}
		if (agent === "devin") {
			setSelectionError(null);
			return;
		}
		if (stale) {
			setSelectionError(
				"Extensão removida ou atualizada. Remova a seleção antiga e selecione a revisão instalada; autorize seus hooks novamente.",
			);
			setChecking(false);
			return;
		}
		setChecking(true);
		setSelectionError(null);
		Promise.all([
			rpc.request.agentExtensionCapabilities({
				agent,
				selections: extra.extensionSelections,
			}),
			rpc.request.agentExtensionCommands({
				agent,
				selections: extra.extensionSelections,
			}),
		])
			.then(([caps, cmds]) => {
				if (cancelled) return;
				const unavailable = caps.find((c) =>
					["incompatible", "requires-configuration"].includes(c.status),
				);
				if (unavailable) setSelectionError(unavailable.reason);
				setCommands([
					...cmds,
					...(inventory?.builtins
						.filter((b) => extra.builtinCommandNames.includes(b.name))
						.map((b) => ({ name: b.name, description: b.description })) ?? []),
				]);
			})
			.catch((err) => {
				if (!cancelled)
					setSelectionError(
						err instanceof Error ? err.message : "Falha ao validar extensões.",
					);
			})
			.finally(() => {
				if (!cancelled) setChecking(false);
			});
		return () => {
			cancelled = true;
		};
	}, [
		agent,
		extra,
		inventory,
		loading,
		catalogError,
		servers,
		selected,
		skills,
	]);

	useWindowShown(() => {
		textarea.current?.focus();
	});
	async function submit() {
		if (
			offline ||
			inFlight.current ||
			submitting ||
			loading ||
			configuring ||
			checking ||
			selectionError ||
			catalogError ||
			!value.trim()
		)
			return;
		inFlight.current = true;
		onPendingChange?.(true);
		setSubmitting(true);
		setError(null);
		try {
			await rpc.request.claudeCreateSession({
				agent,
				prompt: value.trim(),
				skillIds: selected,
				...extra,
				...(model && { model }),
			});
			if (devin) {
				setModelOverride(null);
				setExtra({
					mcpServerIds: [],
					extensionSelections: [],
					builtinCommandNames: [],
				});
			}
			onCreated();
		} catch (err) {
			if (mounted.current)
				setError(
					err instanceof Error
						? err.message
						: "Não foi possível iniciar a conversa.",
				);
		} finally {
			inFlight.current = false;
			onPendingChange?.(false);
			if (mounted.current) setSubmitting(false);
		}
	}
	const configurationOpenChanged = useCallback(
		(open: boolean) => {
			setConfiguring(open);
			onConfigurationOpenChange?.(open);
		},
		[onConfigurationOpenChange],
	);
	return (
		<fieldset
			aria-label={`Nova conversa com ${label}`}
			data-agent-composer
			className="min-w-0 border-b px-4 py-3"
		>
			{devin && (
				<div className="-mx-4 -mt-3 mb-3">
					<DevinStrip
						connection={connection}
						onPreferences={() => openDialog("plugin:devin:general")}
					/>
				</div>
			)}
			<PromptInput
				onSubmit={() => void submit()}
				className="rounded-xl border-border/70 bg-background/60 p-2.5 shadow-none"
			>
				<PromptInputTextarea
					data-palette-prompt
					ref={textarea}
					autoFocus={!document.activeElement?.closest('[role="tablist"]')}
					rows={2}
					maxHeight={128}
					aria-label={`Mensagem para ${label}`}
					placeholder={`O que vamos fazer com ${label}?`}
					value={value}
					disabled={submitting}
					onChange={(event) => {
						onChange(event.target.value);
						setDismissCommands(false);
						setCommandIndex(0);
					}}
					onKeyDown={(event) => {
						// Holding Enter while choosing a review action must not send it.
						if (event.key === "Enter" && event.repeat) {
							event.preventDefault();
							return;
						}
						if (
							event.key === "Enter" &&
							!event.shiftKey &&
							!event.altKey &&
							!event.metaKey &&
							!event.ctrlKey &&
							!event.nativeEvent.isComposing &&
							event.nativeEvent.keyCode !== 229 &&
							!value.trim() &&
							!submitting &&
							!configuring &&
							onResume
						) {
							event.preventDefault();
							onResume();
							return;
						}
						if (
							commandKeyDown(
								event,
								commandMatches,
								commandIndex,
								setCommandIndex,
								(name) => {
									onChange(`/${name} `);
									setDismissCommands(false);
								},
								() => setDismissCommands(true),
							)
						)
							return;
						if (
							event.nativeEvent.isComposing ||
							event.nativeEvent.keyCode === 229
						) {
							if (event.key === "Enter") event.preventDefault();
						}
					}}
					className="min-h-16 px-2 py-1.5 text-[15px]"
					autoComplete="off"
					autoCorrect="off"
					autoCapitalize="off"
				/>
				<CommandSuggestions
					commands={commandMatches}
					index={commandIndex}
					onSelect={(name) => {
						onChange(`/${name} `);
						textarea.current?.focus();
					}}
				/>
				<PromptInputFooter className="justify-between p-0">
					<PromptInputTools>
						<ModelPicker
							sessionDefault={
								devin ? (settings?.devin?.model ?? "default") : undefined
							}
							variant="turn-override"
							value={model ?? null}
							models={models}
							onChange={(value) =>
								setModelOverride(
									devin && value === (settings?.devin?.model ?? "default")
										? null
										: value,
								)
							}
							disabled={submitting}
							resolvedLabel={resolvedLabel}
							emptyLabel={modelError ? (model ?? "Modelo padrão") : undefined}
						/>
						{devin ? (
							<DevinMcp
								ids={extra.mcpServerIds}
								servers={servers}
								disabled={submitting}
								loading={loading}
								error={catalogError}
								onRetry={() => void loadCatalog(true)}
								onOpenChange={configurationOpenChanged}
								onApply={(mcpServerIds) => setExtra({ ...extra, mcpServerIds })}
							/>
						) : (
							<ConversationConfiguration
								agent={agent}
								library={{
									skills,
									inventory,
									servers,
									loading,
									error: catalogError,
								}}
								choices={{ skillIds: selected, ...extra }}
								review={libraryReview}
								disabled={submitting}
								onOpenChange={configurationOpenChanged}
								onRefresh={() => void loadCatalog(true)}
								onApply={({ skillIds, ...rest }) => {
									setSelected(skillIds);
									setExtra(rest);
								}}
							/>
						)}
					</PromptInputTools>
					<div className="flex items-center gap-3">
						<span className="text-[10px] text-muted-foreground">
							⇧↵ nova linha
						</span>
						<PromptInputSubmit
							aria-label="Iniciar conversa"
							disabled={
								offline ||
								loading ||
								submitting ||
								configuring ||
								checking ||
								!!selectionError ||
								!!catalogError ||
								!value.trim()
							}
						/>
					</div>
				</PromptInputFooter>
			</PromptInput>
			{modelError && (
				<div role="alert" className="mt-2 text-xs text-destructive">
					{modelError}
					<button
						type="button"
						className="ml-2 underline"
						aria-label="Tentar carregar modelos novamente"
						onClick={() => setModelAttempt((attempt) => attempt + 1)}
					>
						Tentar novamente
					</button>
				</div>
			)}
			{(error || catalogError || selectionError) && (
				<div role="alert" className="mt-2 text-xs text-destructive">
					{error || catalogError || selectionError}
					{catalogError && (
						<button
							type="button"
							className="ml-2 underline"
							onClick={() => void loadCatalog()}
						>
							Tentar novamente
						</button>
					)}
				</div>
			)}
		</fieldset>
	);
}
