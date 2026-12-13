import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type {
	AccountAction,
	ConnectionStatus,
	RepoScope,
	RepositorySettings,
} from "@/shared/github-rpc";
import { githubError, useGitHubPages } from "../hooks/use-github-pages";
import { onGithubConnectionChange, rpc } from "../providers/rpc";
import { CustomFiltersList } from "./custom-filters-list";
import { PanelGroup, PanelRow } from "./panel-controls";
import { useSettings } from "./settings-context";
import { TokenField } from "./token-field";

type GitHubTab = "account" | "filters" | "repositories";

export function GitHubSection({ tab = "account" }: { tab?: GitHubTab } = {}) {
	if (tab === "filters")
		return (
			<div data-setting="filters">
				<CustomFiltersList />
			</div>
		);
	return <ConnectedGitHub tab={tab} />;
}

function ConnectedGitHub({ tab }: { tab: Exclude<GitHubTab, "filters"> }) {
	const [status, setStatus] = useState<ConnectionStatus>();
	const [error, setError] = useState("");
	const [loading, setLoading] = useState(true);
	const request = useRef(0);
	const generation = useRef(-1);
	const pending = useRef(false);
	const connect = useCallback(async (action?: AccountAction) => {
		const revision = ++request.current;
		pending.current = true;
		setLoading(true);
		setStatus(undefined);
		setError("");
		try {
			let next = await rpc.request.githubConnection({ action });
			if (request.current !== revision) return;
			// A token edit or account verification can finish while the old read is in flight.
			if (next.generation < generation.current)
				next = await rpc.request.githubConnection({});
			if (request.current !== revision) return;
			if (next.generation < generation.current)
				throw new Error("A conta mudou. Atualize a conexão.");
			generation.current = next.generation;
			setStatus(next);
		} catch (e) {
			if (request.current === revision) setError(githubError(e));
		} finally {
			if (request.current === revision) {
				pending.current = false;
				setLoading(false);
			}
		}
	}, []);
	useEffect(() => {
		const unsubscribe = onGithubConnectionChange((next) => {
			if (next <= generation.current) return;
			generation.current = next;
			if (!pending.current) void connect();
		});
		void connect();
		return () => {
			request.current++;
			unsubscribe();
		};
	}, [connect]);

	const retry = (
		<Button
			variant="outline"
			size="sm"
			disabled={loading}
			onClick={() => void connect()}
		>
			Atualizar conta
		</Button>
	);
	return (
		<div className="space-y-6">
			{error && (
				<div
					role="alert"
					className="flex items-center justify-between gap-3 text-sm text-destructive"
				>
					{error}
					{retry}
				</div>
			)}
			{status?.notice && (
				<p role="status" className="text-sm text-muted-foreground">
					{status.notice}
				</p>
			)}
			{tab === "account" ? (
				<>
					{!error && (
						<PanelGroup title="Conexão">
							<PanelRow
								setting="account"
								label={
									loading ? (
										"Verificando conexão…"
									) : status?.login ? (
										<span className="text-emerald-700 dark:text-emerald-300">
											@{status.login}
										</span>
									) : (
										"Busca pública"
									)
								}
								hint={
									status?.login
										? status.mode === "gh"
											? "GitHub CLI · github.com"
											: "Token de acesso · github.com"
										: "Conecte uma conta para acessar organizações, estrelas e listas."
								}
							>
								{retry}
							</PanelRow>
							{status && status.mode !== "gh" && (
								<PanelRow
									label="GitHub CLI"
									hint={
										status.ghLogin
											? "Usar a conta já autenticada neste Mac."
											: "Depois de entrar pelo Terminal, atualize a conta."
									}
								>
									<Button
										variant="outline"
										size="sm"
										onClick={() =>
											void connect(
												status.ghLogin
													? "gh"
													: status.ghInstalled
														? "login"
														: "install",
											)
										}
									>
										{status.ghLogin
											? `Usar @${status.ghLogin}`
											: status.ghInstalled
												? "Entrar pelo GitHub CLI…"
												: "Como instalar o GitHub CLI"}
									</Button>
								</PanelRow>
							)}
							{status?.hasToken && status.mode !== "token" && (
								<PanelRow label="Credencial do Chaves">
									<Button
										variant="outline"
										size="sm"
										onClick={() => void connect("token")}
									>
										Usar token salvo
									</Button>
								</PanelRow>
							)}
							{status && status.mode !== "public" && (
								<PanelRow
									label="Desconectar do Aleph"
									hint="Preserva a sessão da CLI e o token salvo."
								>
									<Button
										variant="outline"
										size="sm"
										onClick={() => void connect("public")}
									>
										Desconectar
									</Button>
								</PanelRow>
							)}
						</PanelGroup>
					)}
					<TokenField
						hasToken={status?.hasToken}
						onChanged={() => void connect()}
					/>
				</>
			) : (
				<RepositoryPreferences status={status} loading={loading} />
			)}
		</div>
	);
}

const selectStyle =
	"max-w-full rounded-lg border border-input bg-card px-2.5 py-1.5 text-[13px] shadow-xs focus-visible:ring-2 focus-visible:ring-ring";
function RepositoryPreferences({
	status,
	loading,
}: {
	status?: ConnectionStatus;
	loading: boolean;
}) {
	const { repositorySettings: settings, updateRepositorySettings: update } =
		useSettings();
	const [folderError, setFolderError] = useState("");
	const [choosing, setChoosing] = useState(false);
	const [draftScope, setDraftScope] = useState<"org" | "list">();
	const [org, setOrg] = useState(settings.organization ?? "");
	const scope = draftScope ?? settings.scope ?? "all";
	const connected = !!status?.login;
	const generation =
		connected && scope === "list" ? status.generation : undefined;
	const loadLists = useCallback(
		(cursor?: string) =>
			rpc.request.githubChoices({
				generation: generation ?? -1,
				kind: "list",
				cursor,
			}),
		[generation],
	);
	const lists = useGitHubPages(generation !== undefined ? loadLists : null);
	const mounted = useRef(false);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);
	async function choose() {
		setChoosing(true);
		setFolderError("");
		try {
			const directory = await rpc.request.githubChooseDirectory(
				{},
				{ maxRequestTime: Infinity },
			);
			if (mounted.current && directory) update({ ...settings, directory });
		} catch {
			setFolderError("Não foi possível selecionar a pasta. Tente novamente.");
		} finally {
			setChoosing(false);
		}
	}
	function changeScope(next: RepoScope["kind"]) {
		if (next === "org" || next === "list") {
			setDraftScope(next);
			return;
		}
		setDraftScope(undefined);
		update({ ...settings, scope: next });
	}
	function apply(next: RepositorySettings) {
		setDraftScope(undefined);
		update({ ...settings, ...next });
	}
	const showRestricted = connected || scope === "all" || scope === "local";
	return (
		<fieldset disabled={choosing} className="min-w-0 space-y-6">
			<PanelGroup title="Busca">
				<PanelRow
					setting="scope"
					label="Origem inicial"
					hint={
						loading
							? "Verificando a conta…"
							: connected
								? "Usada ao abrir a busca de repositórios."
								: "Conecte uma conta para acessar organizações, estrelas e listas."
					}
				>
					<select
						className={selectStyle}
						aria-label="Origem inicial"
						disabled={loading}
						value={showRestricted ? scope : "all"}
						onChange={(e) => changeScope(e.target.value as RepoScope["kind"])}
					>
						<option value="all">Todos</option>
						<option value="org" disabled={!connected}>
							Organizações
						</option>
						<option value="stars" disabled={!connected}>
							Stars
						</option>
						<option value="list" disabled={!connected}>
							Listas
						</option>
						<option value="local">Locais</option>
					</select>
				</PanelRow>
				{connected && scope === "org" && (
					<PanelRow
						setting="organization"
						label="Organização"
						hint="Informe o login da organização e clique em Aplicar."
					>
						<form
							className="flex min-w-0 gap-2"
							onSubmit={(e) => {
								e.preventDefault();
								apply({ scope: "org", organization: org.trim() });
							}}
						>
							<Input
								className="h-8 max-w-52"
								aria-label="Organização"
								required
								pattern="[a-zA-Z0-9][a-zA-Z0-9\-]{0,38}"
								maxLength={39}
								value={org}
								onChange={(e) => setOrg(e.target.value)}
							/>
							<Button
								type="submit"
								size="sm"
								variant="outline"
								disabled={
									!org.trim() || (!draftScope && org === settings.organization)
								}
							>
								Aplicar
							</Button>
						</form>
					</PanelRow>
				)}
				{connected && scope === "list" && (
					<PanelRow
						setting="list"
						label="Lista de Stars"
						hint={
							lists.error ? (
								<span role="alert">{lists.error}</span>
							) : lists.loading ? (
								"Carregando listas…"
							) : !lists.items.length ? (
								"Nenhuma lista encontrada."
							) : (
								"Selecione uma lista para aplicar."
							)
						}
					>
						<select
							className={selectStyle}
							aria-label="Lista de Stars"
							disabled={!lists.items.length}
							value={draftScope ? "" : (settings.list ?? "")}
							onChange={(e) => apply({ scope: "list", list: e.target.value })}
						>
							<option value="" disabled>
								Escolha uma lista
							</option>
							{lists.items.map((item) => (
								<option key={item.value} value={item.value}>
									{item.label}
								</option>
							))}
						</select>
						{(lists.more || lists.error) && (
							<Button
								variant="outline"
								size="sm"
								disabled={lists.loading}
								onClick={lists.error ? lists.refresh : lists.next}
							>
								{lists.error ? "Tentar novamente" : "Carregar mais"}
							</Button>
						)}
					</PanelRow>
				)}
			</PanelGroup>
			<PanelGroup title="Projetos locais">
				<PanelRow
					setting="folder"
					label="Pasta para clonar"
					hint={settings.directory ?? "Escolher o destino ao clonar."}
				>
					{settings.directory && (
						<Button
							size="sm"
							variant="ghost"
							onClick={() => update({ ...settings, directory: undefined })}
						>
							Limpar
						</Button>
					)}
					<Button variant="outline" size="sm" onClick={() => void choose()}>
						{choosing ? "Selecionando…" : "Escolher pasta"}
					</Button>
				</PanelRow>
				{folderError && (
					<p role="alert" className="p-3 text-xs text-destructive">
						{folderError}
					</p>
				)}
				<PanelRow
					setting="editor"
					label="Abrir projetos com"
					hint="Ação principal para um repositório já vinculado."
				>
					<select
						className={selectStyle}
						aria-label="Abrir projetos com"
						value={settings.editor ?? "vscode"}
						onChange={(e) =>
							update({
								...settings,
								editor: e.target.value as RepositorySettings["editor"],
							})
						}
					>
						<option value="vscode">VS Code</option>
						<option value="finder">Finder</option>
					</select>
				</PanelRow>
			</PanelGroup>
		</fieldset>
	);
}
