import { DEVIN_IMAGE_LIMIT } from "@/shared/devin";
/**
 * Chat pane composed from AI Elements primitives, backed by `useAgentChat`
 * and the typed `agentEvent` stream. Default (and only) chat experience.
 */

import { Bot, Orbit, Paperclip, Sparkles, SquareTerminal } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ConversationConfiguration } from "@/components/agents/conversation-configuration";
import {
	DevinStrip,
	devinModels,
	useDevinConnection,
} from "@/components/agents/devin-connection";
import { DevinMcp } from "@/components/agents/devin-mcp";
import { configureResourceRpc } from "@/components/agents/resource-rpc";
import {
	type Attachment,
	Attachments,
} from "@/components/ai-elements/attachments";
import {
	Conversation,
	ConversationContent,
	ConversationEmptyState,
	ConversationScrollButton,
} from "@/components/ai-elements/conversation";
import {
	PromptInput,
	PromptInputBody,
	PromptInputButton,
	PromptInputFooter,
	PromptInputSubmit,
	PromptInputTextarea,
	PromptInputTools,
} from "@/components/ai-elements/prompt-input";
import { Suggestion, Suggestions } from "@/components/ai-elements/suggestion";
import {
	CommandSuggestions,
	commandKeyDown,
} from "@/components/claude/command-suggestions";
import { ModelPicker } from "@/components/claude/model-picker";
import { emptyChoices } from "@/mainview/settings/agent-resources/model";
import { useResourceLibrary } from "@/mainview/settings/agent-resources/use-resource-library";
import type { ProtocolModelInfo } from "@/shared/agent-protocol";
import type {
	ExtensionCommandSummary,
	SessionResourceConfiguration,
} from "@/shared/extension-rpc";
import { computeTurnStatus, type SessionState } from "../../hooks/agent-state";
import { useAgentChat } from "../../hooks/use-agent-chat";
import { describeModel } from "../../lib/model-label";
import { onAgentEvent, onOpenSession, rpc } from "../../rpc";
import { ChatHeader } from "../chat-header";
import { AgentMessageView } from "./agent-message";
import { ConfirmationQueue } from "./confirmation-queue";
import { TurnIndicator } from "./turn-indicator";

const ACCEPTED_IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
const MAX_IMAGE_BYTES = DEVIN_IMAGE_LIMIT;
const EMPTY_SET: ReadonlySet<string> = new Set();

function toLegacySessionState(
	state: SessionState,
): "idle" | "streaming" | "tool_running" | "error" {
	switch (state) {
		case "running":
			return "streaming";
		case "requires_action":
			return "tool_running";
		case "error":
			return "error";
		default:
			return "idle";
	}
}

async function fileToAttachment(file: File): Promise<Attachment | null> {
	if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return null;
	if (file.size > MAX_IMAGE_BYTES) return null;
	const dataUrl = await new Promise<string>((resolve, reject) => {
		const reader = new FileReader();
		reader.onload = () => resolve(String(reader.result));
		reader.onerror = () => reject(reader.error);
		reader.readAsDataURL(file);
	});
	return {
		id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
		dataUrl,
		mimeType: file.type,
		name: file.name,
		sizeBytes: file.size,
	};
}

export function ChatPaneV2() {
	configureResourceRpc(rpc);
	const [sessionId, setSessionId] = useState<string | null>(null);
	useEffect(() => {
		onOpenSession(({ sessionId }) => setSessionId(sessionId));
	}, []);
	return sessionId ? (
		<SessionPane key={sessionId} sessionId={sessionId} />
	) : null;
}

// A new session must not inherit pending permissions, connection status, or drafts.
function SessionPane({ sessionId }: { sessionId: string }) {
	const { state, sendMessage, cancel, approveTool, rejectTool } =
		useAgentChat(sessionId);
	const [draft, setDraft] = useState("");
	const [resume, setResume] = useState<"pending" | "ready" | "failed">(
		"pending",
	);
	const resuming = useRef<Promise<boolean> | null>(null);
	const resumeSession = useCallback(() => {
		setResume("pending");
		resuming.current ??= rpc.request.claudeResumeSession({ sessionId });
		resuming.current
			.then(
				(ok) => setResume(ok ? "ready" : "failed"),
				() => setResume("failed"),
			)
			.finally(() => {
				resuming.current = null;
			});
	}, [sessionId]);
	// Subscribe before asking the backend to start a deferred first turn.
	useEffect(resumeSession, [resumeSession]);
	const [commands, setCommands] = useState<ExtensionCommandSummary[]>([]);
	const [commandError, setCommandError] = useState<string | null>(null);
	const [commandAttempt, setCommandAttempt] = useState(0);
	const [commandIndex, setCommandIndex] = useState(0);
	const [commandDismissed, setCommandDismissed] = useState(false);
	const [selectionLabel, setSelectionLabel] = useState("");
	const commandMatches =
		commandDismissed || !/^\/[^\s]*$/.test(draft)
			? []
			: commands.filter((c) => `/${c.name}`.startsWith(draft));
	useEffect(() => {
		void commandAttempt; // explicit retry
		let cancelled = false;
		setCommands([]);
		setCommandError(null);
		setSelectionLabel("");
		if (!state.sessionAgent || state.sessionAgent === "devin") return;
		Promise.all([
			rpc.request.agentSessionCommands({ sessionId }),
			rpc.request.agentSessionResources({ sessionId }),
		])
			.then(([items, resources]) => {
				if (cancelled) return;
				setCommands(items);
				setSelectionLabel(
					resources.legacy
						? "Conversa anterior à seleção explícita de extensões."
						: `${resources.skillCount} Skills · ${resources.componentCount} componentes · ${resources.mcpCount} MCP · ${resources.builtinCount} internos`,
				);
				if (resources.unavailableReasons.length)
					setCommandError(resources.unavailableReasons.join(" "));
			})
			.catch((err) => {
				if (!cancelled)
					setCommandError(
						err instanceof Error
							? err.message
							: "Não foi possível carregar comandos.",
					);
			});
		return () => {
			cancelled = true;
		};
	}, [sessionId, commandAttempt, state.sessionAgent]);
	const [attachmentError, setAttachmentError] = useState(false);
	const [attachments, setAttachments] = useState<Attachment[]>([]);
	const [models, setModels] = useState<ProtocolModelInfo[]>([]);
	const fileInputRef = useRef<HTMLInputElement>(null);
	const [resourceConfiguration, setResourceConfiguration] = useState<{
		sessionId: string;
		value: SessionResourceConfiguration;
	} | null>(null);
	const currentResourceConfiguration =
		resourceConfiguration?.sessionId === sessionId
			? resourceConfiguration.value
			: undefined;
	// Configuration and transcript load independently; the session's resource
	// snapshot is authoritative about its harness as soon as it arrives.
	const agent = currentResourceConfiguration?.agent ?? state.sessionAgent;
	const devin = agent === "devin";
	const connection = useDevinConnection(devin, rpc.request);
	const lost = devin && state.lastError?.code === "devin-session-lost";
	const blocked =
		resume !== "ready" ||
		!agent ||
		(devin &&
			(!connection.connected ||
				lost ||
				!state.projectId ||
				!currentResourceConfiguration));
	const verify = connection.check;
	useEffect(() => {
		if (!devin || lost || !state.lastError) return;
		verify();
	}, [devin, lost, state.lastError, verify]);
	useEffect(() => {
		if (!devin || connection.connected || lost) return;
		const refresh = () => verify();
		window.addEventListener("focus", refresh);
		return () => window.removeEventListener("focus", refresh);
	}, [devin, connection.connected, lost, verify]);
	const { library: resourceLibrary, refresh: refreshResources } =
		useResourceLibrary(devin ? null : agent);
	const [resourceError, setResourceError] = useState<string | null>(null);
	const [resourceAttempt, setResourceAttempt] = useState(0);
	const [resourceDialogSessionId, setResourceDialogSessionId] = useState<
		string | null
	>(null);
	const resourceDialogOpen =
		resourceDialogSessionId === sessionId && !!sessionId;
	const setResourceDialogOpen = useCallback(
		(open: boolean) => {
			setResourceDialogSessionId((current) =>
				open ? sessionId : current === sessionId ? null : current,
			);
		},
		[sessionId],
	);

	useEffect(() => {
		void resourceAttempt;
		let cancelled = false;
		setResourceError(null);
		if (!sessionId) return;
		rpc.request
			.agentSessionConfiguration({ sessionId })
			.then((value) => {
				if (!cancelled) setResourceConfiguration({ sessionId, value });
			})
			.catch((e) => {
				if (!cancelled)
					setResourceError(
						e instanceof Error
							? e.message
							: "Não foi possível carregar a configuração da conversa.",
					);
			});
		return () => {
			cancelled = true;
		};
	}, [sessionId, resourceAttempt]);

	useEffect(() => {
		let cancelled = false;
		setModels([]);
		if (!agent) return;
		const refresh = async () => {
			try {
				const res =
					agent === "devin"
						? devinModels(await rpc.request.devinListModels())
						: agent === "codex"
							? await rpc.request.codexListModels()
							: await rpc.request.claudeListSupportedModels();
				if (!cancelled) setModels(res.models);
			} catch (err) {
				console.warn(`[chat-pane] list models (${agent}) failed:`, err);
			}
		};
		void refresh();
		if (agent !== "claude")
			return () => {
				cancelled = true;
			};
		const unsubscribe = onAgentEvent((args) => {
			if (args.event.type === "models-cache-invalidated") refresh();
		});
		return () => {
			cancelled = true;
			unsubscribe();
		};
	}, [agent]);

	const handleSubmit = async () => {
		const text = draft.trim();
		if (resourceDialogOpen) return;
		if (
			state.sessionState === "running" ||
			(devin && state.sessionState === "requires_action")
		) {
			await cancel();
			return;
		}
		if (
			blocked ||
			state.sessionState === "requires_action" ||
			(!text && attachments.length === 0)
		)
			return;

		if (devin) {
			setDraft("");
			setAttachments([]);
			setAttachmentError(false);
			const devinImages = attachments.map(({ mimeType, dataUrl }) => ({
				mimeType,
				data: dataUrl.slice(dataUrl.indexOf(",") + 1),
			}));
			if (!(await sendMessage(text, { devinImages }))) {
				setDraft((current) => current || draft);
				setAttachments((current) => (current.length ? current : attachments));
			}
			return;
		}
		// Claude and Codex attachments are staged client-side today. Wiring them into the
		// SDK's MessageParam[] content is a follow-up (session-manager needs a
		// sendMessageParts path). For now, prefix the text with a reminder.
		const prefix =
			attachments.length > 0
				? `[${attachments.length} anexo${attachments.length > 1 ? "s" : ""} pendente${attachments.length > 1 ? "s" : ""} — envio multimodal chega em um follow-up]\n`
				: "";
		setDraft("");
		setAttachments([]);
		if (!(await sendMessage(`${prefix}${text}`)))
			setDraft((current) => current || draft);
	};

	// The composer's picker is the only model selector: it changes the
	// session model (persisted, applies from the next turn on).
	const handleModelChange = async (model: string) => {
		if (!sessionId || model === state.sessionModel) return;
		try {
			await rpc.request.claudeSetSessionModel({ sessionId, model });
		} catch (err) {
			console.error("[chat-pane] setSessionModel failed:", err);
		}
	};

	const handleFilesSelected = async (files: FileList | null) => {
		if (!files) return;
		const selected = Array.from(files);
		if (devin) {
			const total =
				attachments.reduce((sum, item) => sum + (item.sizeBytes ?? 0), 0) +
				selected.reduce((sum, file) => sum + file.size, 0);
			if (
				selected.length + attachments.length > 8 ||
				total > DEVIN_IMAGE_LIMIT ||
				selected.some(
					(file) => !file.size || !ACCEPTED_IMAGE_TYPES.includes(file.type),
				)
			) {
				setAttachmentError(true);
				return;
			}
			setAttachmentError(false);
		}
		const next: Attachment[] = [];
		for (const file of selected) {
			const attachment = await fileToAttachment(file);
			if (attachment) next.push(attachment);
		}
		if (next.length > 0) setAttachments((prev) => [...prev, ...next]);
	};

	const removeAttachment = (id: string) =>
		setAttachments((prev) => prev.filter((a) => a.id !== id));

	const turnStatus = computeTurnStatus(state);
	const isRunning = state.sessionState === "running";
	const status =
		isRunning || (devin && state.sessionState === "requires_action")
			? turnStatus.status === "waiting"
				? "submitted"
				: "streaming"
			: "ready";
	const hasSubmittableContent = Boolean(draft.trim()) || attachments.length > 0;
	const awaitingToolIds = useMemo<ReadonlySet<string>>(
		() =>
			state.pendingPermissions.length > 0
				? new Set(state.pendingPermissions.map((p) => p.toolCallId))
				: EMPTY_SET,
		[state.pendingPermissions],
	);
	const agentName = devin ? "Devin" : agent === "codex" ? "Codex" : "Claude";
	const sessionModelInfo = describeModel(
		state.sessionModel,
		state.resolvedModel,
		models,
	);
	const sessionModelLabel = sessionModelInfo?.isAlias
		? sessionModelInfo.primary
		: null;
	const isEmpty = state.messages.length === 0 && !state.currentMessage;

	if (!agent)
		return <p role="status">{resourceError ?? "Carregando conversa…"}</p>;
	return (
		<div className="flex h-screen flex-col bg-background text-foreground">
			<ChatHeader
				agent={agent}
				sessionId={sessionId}
				sessionState={toLegacySessionState(state.sessionState)}
				sessionModel={state.sessionModel}
				resolvedModel={state.resolvedModel}
				contextUsage={state.contextUsage}
				stats={state.stats}
				models={models}
			/>
			{agent === "claude" && <PlanModeBanner />}
			{devin && (
				<DevinStrip
					connection={connection}
					folder={
						state.projectId
							? `projects/${state.projectId}`
							: "Carregando pasta…"
					}
					onPreferences={() =>
						void rpc.request.devinOpenPalette({ section: "general" })
					}
				/>
			)}
			{resume === "failed" && (
				<p role="alert" className="px-4 py-2 text-xs text-destructive">
					Falha ao retomar a conversa.{" "}
					<button type="button" className="underline" onClick={resumeSession}>
						Tentar novamente
					</button>
				</p>
			)}
			<Conversation>
				<ConversationContent className="mx-auto w-full max-w-3xl gap-6 px-5 py-6">
					{isEmpty && (
						<ConversationEmptyState
							className="min-h-[50vh]"
							icon={
								devin ? (
									<Orbit className="size-8" />
								) : agent === "codex" ? (
									<SquareTerminal className="size-8" />
								) : (
									<Bot className="size-8" />
								)
							}
							title={`Converse com o ${agentName}`}
							description="Digite sua mensagem abaixo para começar."
						/>
					)}
					{state.messages.map((message) => (
						<AgentMessageView
							key={message.id}
							message={message}
							models={models}
						/>
					))}
					{state.currentMessage && (
						<AgentMessageView
							key={state.currentMessage.id}
							message={state.currentMessage}
							models={models}
							isStreaming
							awaitingToolIds={awaitingToolIds}
						/>
					)}
					<TurnIndicator
						status={turnStatus.status}
						toolName={turnStatus.toolName}
						agent={agent}
					/>
				</ConversationContent>
				<ConversationScrollButton />
			</Conversation>

			<div className="shrink-0 bg-background px-4 pt-2 pb-4">
				<div className="mx-auto flex w-full max-w-3xl flex-col gap-2">
					{state.lastError && !isRunning && (
						<p
							role="alert"
							className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-destructive text-xs"
						>
							{state.lastError.message}
							{lost && (
								<button
									type="button"
									className="ml-2 underline"
									onClick={() =>
										void rpc.request.devinOpenPalette({ section: "composer" })
									}
								>
									Nova conversa
								</button>
							)}
						</p>
					)}
					<ConfirmationQueue
						agent={agent}
						projectId={state.projectId}
						pending={state.pendingPermissions}
						onApprove={approveTool}
						onReject={rejectTool}
					/>
					{state.suggestions.length > 0 && !isRunning && (
						<Suggestions>
							{state.suggestions.map((suggestion) => (
								<Suggestion
									key={suggestion}
									suggestion={suggestion}
									onSuggestionClick={(s) => setDraft(s)}
								/>
							))}
						</Suggestions>
					)}
					{attachmentError && (
						<p role="alert" className="text-xs text-destructive">
							Escolha até 8 imagens PNG, JPEG ou WebP, com até 5 MB no total.
						</p>
					)}
					<Attachments items={attachments} onRemove={removeAttachment} />
					<PromptInput onSubmit={handleSubmit}>
						<PromptInputBody>
							<CommandSuggestions
								commands={commandMatches}
								index={commandIndex}
								onSelect={(name) => setDraft(`/${name} `)}
							/>
							{commandError && (
								<p role="alert" className="text-xs text-destructive">
									{commandError}
									<button
										type="button"
										className="ml-2 underline"
										onClick={() => setCommandAttempt((a) => a + 1)}
									>
										Tentar carregar comandos novamente
									</button>
								</p>
							)}
							{selectionLabel && (
								<p className="sr-only">
									Recursos desta conversa: {selectionLabel}
								</p>
							)}
							<PromptInputTextarea
								value={draft}
								onChange={(e) => {
									setDraft(e.target.value);
									setCommandIndex(0);
									setCommandDismissed(false);
								}}
								onKeyDown={(e) => {
									if (
										devin &&
										e.key === "Enter" &&
										(e.repeat ||
											state.sessionState === "requires_action" ||
											isRunning)
									) {
										e.preventDefault();
										return;
									}
									commandKeyDown(
										e,
										commandMatches,
										commandIndex,
										setCommandIndex,
										(name) => setDraft(`/${name} `),
										() => setCommandDismissed(true),
									);
								}}
								placeholder={`Pergunte algo ao ${agentName}...`}
								disabled={!devin && state.sessionState === "error"}
								autoFocus
							/>
						</PromptInputBody>
						<PromptInputFooter>
							<PromptInputTools>
								<input
									ref={fileInputRef}
									type="file"
									accept={ACCEPTED_IMAGE_TYPES.join(",")}
									multiple
									className="hidden"
									onChange={(e) => {
										handleFilesSelected(e.target.files).catch(() => {});
										e.target.value = "";
									}}
								/>
								<PromptInputButton
									onClick={() => fileInputRef.current?.click()}
									aria-label="Anexar imagem"
								>
									<Paperclip className="size-4" />
								</PromptInputButton>
								<ModelPicker
									variant="turn-override"
									value={state.sessionModel}
									models={models}
									onChange={handleModelChange}
									disabled={state.sessionState !== "idle" || !sessionId}
									placeholder="Selecionar modelo"
									resolvedLabel={sessionModelLabel}
								/>
								{devin ? (
									<DevinMcp
										ids={
											currentResourceConfiguration?.choices.mcpServerIds ?? []
										}
										servers={currentResourceConfiguration?.servers ?? []}
										loading={!currentResourceConfiguration && !resourceError}
										error={resourceError}
										onOpenChange={setResourceDialogOpen}
										onRetry={() => setResourceAttempt((a) => a + 1)}
									/>
								) : (
									<ConversationConfiguration
										key={sessionId ?? "loading"}
										scopeKey={sessionId ?? "loading"}
										configurationReady={!!currentResourceConfiguration}
										agent={agent}
										library={{
											...resourceLibrary,
											error: resourceError ?? resourceLibrary.error,
											loading:
												resourceLibrary.loading ||
												!currentResourceConfiguration,
										}}
										choices={
											currentResourceConfiguration?.choices ?? emptyChoices()
										}
										archived={currentResourceConfiguration}
										disabled={!sessionId}
										blocked={
											state.sessionState !== "idle"
												? "Aguarde a resposta terminar para aplicar a configuração."
												: null
										}
										onOpenChange={setResourceDialogOpen}
										onRefresh={() => {
											refreshResources();
											setResourceAttempt((a) => a + 1);
										}}
										onApply={async (choices) => {
											if (!sessionId || !currentResourceConfiguration)
												throw Error("Configuração ainda não carregada.");
											const value =
												await rpc.request.agentSessionSetConfiguration({
													sessionId,
													expectedRevision:
														currentResourceConfiguration.revision,
													choices,
												});
											setResourceConfiguration((current) =>
												current?.sessionId === sessionId
													? { sessionId, value }
													: current,
											);
											setCommandAttempt((a) => a + 1);
										}}
									/>
								)}
							</PromptInputTools>
							<PromptInputSubmit
								status={status}
								disabled={
									(!hasSubmittableContent ||
										blocked ||
										state.sessionState === "requires_action") &&
									status === "ready"
								}
							/>
						</PromptInputFooter>
					</PromptInput>
				</div>
			</div>
		</div>
	);
}

/**
 * Banner surfaced above the conversation when the session runs under
 * `permissionMode: "plan"`. Reads settings once at mount — the setting is
 * only consulted at session creation so a live update wouldn't affect the
 * current session anyway.
 */
function PlanModeBanner() {
	const [planMode, setPlanMode] = useState(false);
	useEffect(() => {
		rpc.request
			.loadSettings()
			.then((settings) =>
				setPlanMode(settings.claude.permissionMode === "plan"),
			)
			.catch(() => {});
	}, []);
	if (!planMode) return null;
	return (
		<div className="flex shrink-0 items-center gap-2 border-b border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-600 dark:text-amber-300">
			<Sparkles className="h-3 w-3" />
			<span>
				Modo Planejamento ativo — o agente apenas descreve um plano, sem
				executar ferramentas.
			</span>
		</div>
	);
}
