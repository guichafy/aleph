import { Folder, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useDevinConnection } from "@/components/agents/devin-connection";
import { configureResourceRpc } from "@/components/agents/resource-rpc";
import { Button } from "@/components/ui/button";
import { rpc } from "../providers/rpc";
import {
	AgentModel,
	type AgentPanelProps,
	SessionHistory,
} from "./agent-panel";
import { emptyChoices } from "./agent-resources/model";
import { useResourceLibrary } from "./agent-resources/use-resource-library";
import { ResourceWorkspace } from "./agent-resources/workspace";
import { PanelGroup, PanelRow } from "./panel-controls";
import { useSettings } from "./settings-context";

export function DevinSection({ tab, onResources }: AgentPanelProps) {
	if (tab === "sessions") return <SessionHistory agent="devin" />;
	return <DevinPreferences onResources={onResources} />;
}
function DevinPreferences({ onResources }: AgentPanelProps) {
	const { settings, updateDevinModel } = useSettings();
	const { status, label, connected, check, waiting, expired } =
		useDevinConnection(true, rpc.request);
	const [opening, setOpening] = useState(false);
	const [error, setError] = useState(false);
	const [install, setInstall] = useState(false);
	async function login() {
		setError(false);
		setOpening(true);
		try {
			await rpc.request.devinOpenLogin();
			check(true);
		} catch {
			setError(true);
		} finally {
			setOpening(false);
		}
	}
	const missing = status?.status === "not-installed";
	const required = status?.status === "not-authenticated";
	const profile = status?.isolated ? "Perfil isolado" : "Perfil do CLI";
	return (
		<div className="space-y-6">
			<PanelGroup title="Conexão">
				<PanelRow
					setting="auth"
					label={
						<span
							className={
								connected ? "text-emerald-700 dark:text-emerald-300" : undefined
							}
						>
							{label}
						</span>
					}
					hint={
						missing
							? "O comando devin não foi encontrado neste Mac."
							: required
								? status.isolated
									? "O perfil separado evita carregar configurações globais do CLI. O histórico local continua disponível sem login."
									: "Autorize o acesso à conta do Devin no Terminal."
								: connected
									? [profile, "ACP", status?.version]
											.filter(Boolean)
											.join(" · ")
									: status
										? "Não foi possível confirmar o login e a conexão ACP."
										: undefined
					}
				>
					{missing && (
						<Button
							size="sm"
							onClick={() => setInstall(!install)}
							aria-expanded={install}
						>
							Ver instalação
						</Button>
					)}
					{required && (
						<Button size="sm" disabled={opening || waiting} onClick={login}>
							{status.isolated ? "Entrar em perfil isolado" : "Entrar no Devin"}
						</Button>
					)}
					<Button
						size="sm"
						variant="outline"
						disabled={!status || opening || waiting}
						onClick={() => {
							setError(false);
							check();
						}}
					>
						Verificar
					</Button>
				</PanelRow>
				{missing && install && (
					<p className="px-4 py-2 text-xs">
						Instale o Devin CLI seguindo a documentação do Devin. Confirme que o
						comando <code>devin --version</code> funciona no Terminal e clique
						em Verificar.
					</p>
				)}
				{waiting && (
					<p role="status" className="px-4 py-2 text-xs">
						Conclua o login no Terminal aberto.
					</p>
				)}
				{(error || expired) && (
					<p role="alert" className="px-4 py-2 text-xs text-destructive">
						{error
							? "Falha ao abrir o Terminal."
							: "Tempo de espera esgotado. Verifique a conexão novamente."}
					</p>
				)}
			</PanelGroup>
			<PanelGroup title="Novas conversas">
				<AgentModel
					key={String(connected)}
					agent="devin"
					value={settings?.devin?.model ?? "default"}
					onChange={updateDevinModel}
				/>
				<PanelRow
					setting="permission"
					label="Permissões"
					hint="No modo Ask, o Devin responde sem editar código. Revise os pedidos no chat."
				>
					<ShieldCheck className="size-4" />
					<span className="text-xs">Permitir uma vez ou recusar</span>
				</PanelRow>
				<PanelRow
					setting="folder"
					label="Pasta da conversa"
					hint="Cada conversa usa uma pasta própria neste Mac."
				>
					<Folder className="size-4" />
					<code className="text-xs">projects/…</code>
				</PanelRow>
			</PanelGroup>
			<PanelGroup title="Servidores MCP">
				<PanelRow
					setting="resources"
					label="Seleção por conversa"
					hint="Escolha os servidores em Configurar antes de enviar a primeira mensagem."
				>
					<Button size="sm" variant="outline" onClick={onResources}>
						Gerenciar servidores
					</Button>
				</PanelRow>
			</PanelGroup>
		</div>
	);
}

export function DevinMcpPreferences() {
	configureResourceRpc(rpc);
	const { library, refresh } = useResourceLibrary("devin");
	return (
		<div className="settings-resources flex min-h-0 flex-1 flex-col">
			<ResourceWorkspace
				preferences
				agent="devin"
				page="mcp"
				library={library}
				choices={emptyChoices()}
				onChange={() => {}}
				onRefresh={refresh}
			/>
		</div>
	);
}
