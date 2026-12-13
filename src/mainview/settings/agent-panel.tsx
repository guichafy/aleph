import { Loader2, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { devinModels } from "@/components/agents/devin-connection";
import { ModelPicker } from "@/components/claude/model-picker";
import { Button } from "@/components/ui/button";
import type { AgentKind, ProtocolModelInfo } from "@/shared/agent-protocol";
import { sessionsForAgent } from "../providers/agent-sessions";
import { type CodexAuthStatus, onAgentEvent, rpc } from "../providers/rpc";
import { ConfirmRemoval, PanelGroup, PanelRow } from "./panel-controls";
import { useSettings } from "./settings-context";

export interface AgentPanelProps {
	tab?: "preferences" | "sessions";
	onResources?: () => void;
}

const names = {
	claude: "Claude Code",
	codex: "Codex",
	devin: "Devin",
} as const;
type TerminalAction = "install" | "login";

export function CliConnection({
	agent,
}: {
	agent: Exclude<AgentKind, "devin">;
}) {
	const { isOpen } = useSettings();
	const [status, setStatus] = useState<CodexAuthStatus>();
	const [running, setRunning] = useState(false);
	const [poll, setPoll] = useState<TerminalAction>();
	const pending = useRef<TerminalAction>(undefined);
	const [error, setError] = useState("");
	const [attempt, setAttempt] = useState(0);
	const claude = agent === "claude";
	const name = names[agent];

	useEffect(() => {
		// Serial polling avoids stale responses overwriting a later successful login.
		void attempt;
		void isOpen;
		let cancelled = false;
		let timeout: ReturnType<typeof setTimeout>;
		const start = Date.now();
		const poll = pending.current;
		const install = poll === "install";
		const check = async () => {
			try {
				const next = claude
					? (await rpc.request.claudeGetAuthStatus()).anthropic
					: await rpc.request.codexGetAuthStatus();
				if (cancelled) return;
				if (!next) throw new Error();
				setStatus(next);
				setError("");
				if (!poll) return;
				if (
					install
						? next.cliStatus !== "not-installed"
						: next.cliStatus === "authenticated"
				) {
					pending.current = undefined;
					setPoll(undefined);
					return;
				}
				if (Date.now() - start >= (install ? 300000 : 120000)) {
					pending.current = undefined;
					setPoll(undefined);
					setError("Tempo de espera esgotado. Verifique a conexão novamente.");
					return;
				}
				timeout = setTimeout(check, install ? 5000 : 3000);
			} catch {
				if (cancelled) return;
				setStatus(undefined);
				pending.current = undefined;
				setPoll(undefined);
				setError("Não foi possível verificar a conexão.");
			}
		};
		if (poll) timeout = setTimeout(check, install ? 5000 : 3000);
		else void check();
		return () => {
			cancelled = true;
			clearTimeout(timeout);
		};
	}, [attempt, claude, isOpen]);

	async function startTerminal(action: TerminalAction) {
		setError("");
		setRunning(true);
		try {
			const result =
				action === "install"
					? claude
						? await rpc.request.claudeInstallCli()
						: await rpc.request.codexInstallCli()
					: claude
						? await rpc.request.claudeOpenLogin()
						: await rpc.request.codexOpenLogin();
			if (!result.ok) {
				setError(result.error ?? "Falha ao abrir o Terminal");
				return;
			}
			pending.current = action;
			setPoll(action);
			setAttempt((n) => n + 1);
		} catch {
			setError("Falha ao abrir o Terminal");
		} finally {
			setRunning(false);
		}
	}

	const connected = status?.cliStatus === "authenticated";
	const install = status?.cliStatus === "not-installed";
	const account = claude
		? "Claude Code"
		: status?.method === "api-key"
			? "API key"
			: "ChatGPT";
	const checkButton = (
		<Button
			variant="outline"
			size="sm"
			disabled={running}
			onClick={() => {
				setError("");
				setStatus(undefined);
				setAttempt((a) => a + 1);
			}}
		>
			Verificar
		</Button>
	);
	return (
		<>
			<PanelRow
				setting={claude ? "login" : "auth"}
				label={
					!status ? (
						error ? (
							"Conexão indisponível"
						) : (
							"Verificando…"
						)
					) : connected ? (
						<span className="text-emerald-700 dark:text-emerald-300">
							Conectado via {account}
						</span>
					) : install ? (
						"CLI não instalada"
					) : (
						"Login necessário"
					)
				}
				hint={
					!status ? null : connected ? (
						<>
							Para desconectar, execute{" "}
							<code>{claude ? "claude /logout" : "codex logout"}</code> no
							Terminal.
						</>
					) : install ? (
						claude ? (
							"O Terminal instalará o Claude Code usando claude.ai/install.sh."
						) : (
							"O Terminal executará npm install -g @openai/codex. Requer Node.js."
						)
					) : (
						`Autorize o acesso pelo Terminal usando sua conta do ${name}.`
					)
				}
			>
				{!status ? (
					error ? (
						checkButton
					) : (
						<Loader2 className="size-4 animate-spin" />
					)
				) : connected ? (
					checkButton
				) : (
					<Button
						size="sm"
						disabled={running || !!poll}
						onClick={() => void startTerminal(install ? "install" : "login")}
					>
						{(running || poll) && <Loader2 className="size-3 animate-spin" />}
						{install
							? claude
								? "Instalar Claude Code"
								: "Instalar Codex CLI"
							: `Abrir ${name} para conectar`}
					</Button>
				)}
			</PanelRow>
			{poll && (
				<p role="status" className="px-4 py-2 text-xs text-muted-foreground">
					{poll === "install"
						? "Instalando pelo Terminal…"
						: "Conclua o login no Terminal aberto."}
				</p>
			)}
			{error && (
				<p role="alert" className="px-4 py-2 text-xs text-destructive">
					{error}
				</p>
			)}
		</>
	);
}

export function AgentModel({
	agent,
	value,
	onChange,
}: {
	agent: AgentKind;
	value: string;
	onChange: (value: string) => void;
}) {
	const [models, setModels] = useState<ProtocolModelInfo[]>([]);
	const [loading, setLoading] = useState(true);
	const [attempt, setAttempt] = useState(0);
	useEffect(() => {
		void attempt;
		let current = true;
		setLoading(true);
		const request =
			agent === "claude"
				? rpc.request.claudeListSupportedModels()
				: agent === "devin"
					? rpc.request.devinListModels().then(devinModels)
					: rpc.request.codexListModels();
		request
			.then((result) => {
				if (current) setModels(result.models);
			})
			.catch(() => {
				if (current) setModels([]);
			})
			.finally(() => {
				if (current) setLoading(false);
			});
		return () => {
			current = false;
		};
	}, [agent, attempt]);
	useEffect(() => {
		if (agent === "claude")
			return onAgentEvent(({ event }) => {
				if (event.type === "models-cache-invalidated") setAttempt((a) => a + 1);
			});
	}, [agent]);
	return (
		<PanelRow
			setting="model"
			label="Modelo padrão"
			hint="Pode ser alterado por conversa."
		>
			{!loading && !models.length ? (
				<Button
					size="sm"
					variant="outline"
					onClick={() => setAttempt((a) => a + 1)}
				>
					Tentar carregar modelos
				</Button>
			) : (
				<ModelPicker
					variant="default"
					value={value}
					models={models}
					onChange={onChange}
					disabled={loading}
					placeholder="Modelo padrão"
				/>
			)}
		</PanelRow>
	);
}

export function ResourceDefaults({
	onResources,
}: Pick<AgentPanelProps, "onResources">) {
	if (!onResources) return null;
	return (
		<PanelGroup title="Recursos padrão">
			<PanelRow
				setting="resources"
				label="Skills, extensões e MCP"
				hint="Escolha o que usar em novas conversas deste agente."
			>
				<Button size="sm" variant="outline" onClick={onResources}>
					Revisar seleção
				</Button>
			</PanelRow>
		</PanelGroup>
	);
}

export function SessionHistory({
	agent,
	onResources,
}: {
	agent: AgentKind;
	onResources?: () => void;
}) {
	const [ids, setIds] = useState<string[]>();
	const [error, setError] = useState("");
	const [clearing, setClearing] = useState(false);
	const epoch = useRef(0);
	const refresh = useCallback(async () => {
		const revision = ++epoch.current;
		try {
			const sessions = await rpc.request.claudeListSessions();
			if (epoch.current === revision)
				setIds(sessionsForAgent(sessions, agent).map((s) => s.id));
		} catch {
			if (epoch.current === revision) {
				setIds(undefined);
				setError("Não foi possível carregar as conversas.");
			}
		}
	}, [agent]);
	useEffect(() => {
		void refresh();
		return () => {
			epoch.current++;
		};
	}, [refresh]);

	async function clear() {
		if (!ids || clearing) return;
		setClearing(true);
		setError("");
		try {
			// Only delete the IDs presented to the user when they confirmed.
			for (const sessionId of ids) {
				if (!(await rpc.request.claudeDeleteSession({ sessionId })))
					throw new Error();
			}
		} catch {
			setError("Não foi possível excluir todas as conversas. Tente novamente.");
		} finally {
			await refresh();
			setClearing(false);
		}
	}
	const count =
		ids?.length === 1 ? "1 conversa" : `${ids?.length ?? 0} conversas`;
	return (
		<div className="space-y-6">
			<PanelGroup title="Histórico">
				<PanelRow
					setting="sessions"
					label={
						ids
							? count
							: !error
								? "Carregando conversas…"
								: "Histórico indisponível"
					}
					hint={`Somente conversas do ${names[agent]} neste Mac.`}
				>
					{!ids && error ? (
						<Button
							variant="outline"
							size="sm"
							onClick={() => {
								setError("");
								void refresh();
							}}
						>
							Tentar novamente
						</Button>
					) : (
						<ConfirmRemoval
							title={`Limpar histórico do ${names[agent]}?`}
							description={
								"Você vai excluir " +
								count +
								" e os arquivos dos projetos que ficarem sem conversas. Essa ação não pode ser desfeita."
							}
							confirm="Excluir conversas"
							onConfirm={() => void clear()}
							trigger={
								<Button
									variant="outline"
									size="sm"
									disabled={!ids?.length || clearing}
									className="text-destructive"
								>
									{clearing ? (
										<Loader2 className="size-3 animate-spin" />
									) : (
										<Trash2 className="size-3" />
									)}
									Limpar histórico
								</Button>
							}
						/>
					)}
				</PanelRow>
				{error && (
					<p role="alert" className="px-4 py-2 text-xs text-destructive">
						{error}
					</p>
				)}
			</PanelGroup>
			<ResourceDefaults onResources={onResources} />
		</div>
	);
}
