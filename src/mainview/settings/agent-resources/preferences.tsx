import { useEffect, useState } from "react";
import { configureResourceRpc } from "@/components/agents/resource-rpc";
import { Button } from "@/components/ui/button";
import type { ExtensionAgent } from "@/shared/agent-protocol";
import type { ExtensionChoices } from "@/shared/extension-rpc";
import { rpc } from "../../providers/rpc";
import { errorText } from "../extensions-common";
import {
	defaultChoices,
	emptyChoices,
	type ResourcePage,
	resourceLabels,
} from "./model";
import { useResourceLibrary } from "./use-resource-library";
import { ResourceWorkspace } from "./workspace";
export function AgentResourcePreferences(props: {
	agent: ExtensionAgent;
	page: ResourcePage;
}) {
	return <ScopedAgentResourcePreferences key={props.agent} {...props} />;
}
function ScopedAgentResourcePreferences({
	agent,
	page,
}: {
	agent: ExtensionAgent;
	page: ResourcePage;
}) {
	configureResourceRpc(rpc);
	const { library, refresh } = useResourceLibrary(agent);
	const [choices, setChoices] = useState<ExtensionChoices>(emptyChoices);
	const [initialized, setInitialized] = useState(false);
	const [saving, setSaving] = useState(false);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	useEffect(() => {
		if (library.loading || library.error || initialized) return;
		setInitialized(true);
		setChoices(defaultChoices(agent, library));
	}, [agent, library, initialized]);
	async function save() {
		setSaving(true);
		setMessage(null);
		setError(null);
		try {
			if (!(await rpc.request.agentExtensionSetDefaults({ agent, ...choices })))
				throw new Error("Não foi possível salvar o padrão. Tente novamente.");
			setMessage("Padrão salvo para novas conversas.");
		} catch (e) {
			setError(errorText(e));
		} finally {
			setSaving(false);
		}
	}
	return (
		<div className="settings-resources flex min-h-0 flex-1 flex-col">
			<header className="sr-only">
				<h2 className="text-lg font-semibold">
					{resourceLabels[page]} do {agent === "claude" ? "Claude" : "Codex"}
				</h2>
				<p className="mt-1 text-sm text-muted-foreground">
					Configure os recursos disponíveis e o padrão de novas conversas.
				</p>
			</header>
			<div className="flex min-h-0 flex-1 flex-col" inert={saving}>
				<ResourceWorkspace
					preferences
					key={page}
					agent={agent}
					page={page}
					library={library}
					choices={choices}
					onChange={(c) => {
						setChoices(c);
						setError(null);
						setMessage(null);
					}}
					onRefresh={refresh}
					onBusyChange={setBusy}
				/>
			</div>
			<footer className="mt-3 flex shrink-0 flex-wrap items-center justify-between gap-3 border-t pt-3">
				<div className="min-w-0 flex-[1_1_14rem]">
					{!error && !message && (
						<p className="text-xs leading-relaxed text-muted-foreground">
							Biblioteca compartilhada. Salvar altera apenas o padrão de novas
							conversas do {agent === "claude" ? "Claude Code" : "Codex"}.
						</p>
					)}
					{error && (
						<p role="alert" className="mb-2 text-sm text-destructive">
							{error}
						</p>
					)}
					{message && (
						<p role="status" className="mb-2 text-sm text-muted-foreground">
							{message}
						</p>
					)}
				</div>
				<Button
					size="sm"
					disabled={
						!initialized || saving || busy || library.loading || !!library.error
					}
					onClick={() => void save()}
				>
					{saving ? "Salvando…" : "Usar seleção como padrão"}
				</Button>
			</footer>
		</div>
	);
}
