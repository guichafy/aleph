import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import type { CodexReasoningEffort, CodexSandboxMode } from "../providers/rpc";
import {
	AgentModel,
	type AgentPanelProps,
	CliConnection,
	ResourceDefaults,
	SessionHistory,
} from "./agent-panel";
import { PanelGroup, PanelRow } from "./panel-controls";
import { useSettings } from "./settings-context";

// Radix Select forbids empty values, so map the CLI default to a sentinel.
const EFFORT_DEFAULT = "cli-default";
export function CodexSection({
	tab = "preferences",
	onResources,
}: AgentPanelProps = {}) {
	const { codexSettings, updateCodexSettings } = useSettings();
	if (tab === "sessions")
		return (
			<SessionHistory key="codex" agent="codex" onResources={onResources} />
		);
	return (
		<div className="space-y-6">
			<PanelGroup title="Conexão">
				<CliConnection agent="codex" />
			</PanelGroup>
			<PanelGroup title="Novas conversas">
				<AgentModel
					agent="codex"
					value={codexSettings.model}
					onChange={(model) => updateCodexSettings({ model })}
				/>
				<PanelRow setting="effort" label="Esforço de raciocínio">
					<Select
						value={codexSettings.reasoningEffort || EFFORT_DEFAULT}
						onValueChange={(value) =>
							updateCodexSettings({
								reasoningEffort: (value === EFFORT_DEFAULT
									? ""
									: value) as CodexReasoningEffort,
							})
						}
					>
						<SelectTrigger
							className="h-8 text-xs"
							aria-label="Esforço de raciocínio"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value={EFFORT_DEFAULT}>Padrão do Codex</SelectItem>
							<SelectItem value="low">Baixo</SelectItem>
							<SelectItem value="medium">Médio</SelectItem>
							<SelectItem value="high">Alto</SelectItem>
							<SelectItem value="xhigh">Muito alto</SelectItem>
						</SelectContent>
					</Select>
				</PanelRow>
				<PanelRow
					setting="sandbox"
					label="Acesso aos arquivos"
					hint="O Codex limita as edições ao projeto da conversa e não pede aprovação por ferramenta."
				>
					<Select
						value={codexSettings.sandboxMode}
						onValueChange={(value) =>
							updateCodexSettings({ sandboxMode: value as CodexSandboxMode })
						}
					>
						<SelectTrigger
							className="h-8 text-xs"
							aria-label="Acesso aos arquivos"
						>
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="workspace-write">
								Editar arquivos do projeto
							</SelectItem>
							<SelectItem value="read-only">Somente leitura</SelectItem>
						</SelectContent>
					</Select>
				</PanelRow>
			</PanelGroup>
			<ResourceDefaults onResources={onResources} />
		</div>
	);
}
