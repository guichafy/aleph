import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import {
	type BedrockConfig,
	type ClaudeAuthMode,
	type ClaudePermissionMode,
	rpc,
} from "../providers/rpc";
import {
	AgentModel,
	type AgentPanelProps,
	CliConnection,
	ResourceDefaults,
	SessionHistory,
} from "./agent-panel";
import { PanelGroup, PanelRow } from "./panel-controls";
import { useSettings } from "./settings-context";

function Bedrock() {
	const [config, setConfig] = useState<BedrockConfig>();
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");
	const [saved, setSaved] = useState(false);
	const [attempt, setAttempt] = useState(0);
	useEffect(() => {
		void attempt;
		let current = true;
		rpc.request
			.claudeGetBedrock()
			.then((result) => {
				if (current)
					setConfig(result ?? { endpoint: "", region: "", profile: "" });
			})
			.catch(() => {
				if (current)
					setError("Não foi possível ler a configuração do Bedrock.");
			});
		return () => {
			current = false;
		};
	}, [attempt]);
	async function save() {
		if (!config || saving) return;
		setError("");
		setSaved(false);
		setSaving(true);
		try {
			const ok = await rpc.request.claudeSetBedrock({
				endpoint: config.endpoint.trim(),
				profile: config.profile.trim(),
				region: config.region.trim(),
			});
			if (!ok) throw new Error();
			setSaved(true);
		} catch {
			setError(
				"Não foi possível salvar. Confira os dados do Bedrock e tente novamente.",
			);
		} finally {
			setSaving(false);
		}
	}
	return (
		<form
			className="space-y-3 p-4"
			onSubmit={(e) => {
				e.preventDefault();
				void save();
			}}
		>
			{config ? (
				<>
					<div className="grid grid-cols-2 gap-3">
						{(["endpoint", "profile", "region"] as const).map((field) => (
							<label
								key={field}
								htmlFor={`bedrock-${field}`}
								className={field === "endpoint" ? "col-span-2" : "min-w-0"}
							>
								<span className="mb-1.5 block text-xs font-medium">
									{
										{
											endpoint: "URL do endpoint",
											profile: "Perfil AWS",
											region: "Região",
										}[field]
									}
								</span>
								<Input
									id={`bedrock-${field}`}
									required
									disabled={saving}
									type={field === "endpoint" ? "url" : "text"}
									autoComplete="off"
									value={config[field]}
									placeholder={
										{
											endpoint:
												"https://bedrock-runtime.us-east-1.amazonaws.com",
											profile: "default",
											region: "us-east-1",
										}[field]
									}
									onChange={(e) => {
										setSaved(false);
										setConfig({ ...config, [field]: e.target.value });
									}}
								/>
							</label>
						))}
					</div>
					<Button
						type="submit"
						size="sm"
						disabled={saving || Object.values(config).some((v) => !v.trim())}
					>
						{saving ? "Salvando…" : "Salvar configuração"}
					</Button>
				</>
			) : error ? (
				<Button
					size="sm"
					type="button"
					onClick={() => {
						setError("");
						setAttempt((n) => n + 1);
					}}
				>
					Tentar novamente
				</Button>
			) : (
				<p role="status" className="text-xs">
					Carregando configuração…
				</p>
			)}
			{error && (
				<p role="alert" className="text-xs text-destructive">
					{error}
				</p>
			)}
			{saved && (
				<p role="status" className="text-xs text-muted-foreground">
					Configuração salva.
				</p>
			)}
		</form>
	);
}

export function ClaudeSection({
	tab = "preferences",
	onResources,
}: AgentPanelProps = {}) {
	const { settings, updateClaudeSettings } = useSettings();
	if (tab === "sessions")
		return (
			<SessionHistory key="claude" agent="claude" onResources={onResources} />
		);
	const claude = settings?.claude;
	const authMode = claude?.authMode ?? "anthropic";
	return (
		<div className="space-y-6">
			<PanelGroup title="Conexão">
				<PanelRow setting="auth" label="Autenticação">
					<Select
						value={authMode}
						onValueChange={(value) =>
							updateClaudeSettings({ authMode: value as ClaudeAuthMode })
						}
					>
						<SelectTrigger aria-label="Autenticação" className="h-8 text-xs">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="anthropic">Claude Code CLI</SelectItem>
							<SelectItem value="bedrock">Amazon Bedrock</SelectItem>
						</SelectContent>
					</Select>
				</PanelRow>
				{authMode === "bedrock" ? (
					<Bedrock />
				) : (
					<CliConnection agent="claude" />
				)}
			</PanelGroup>
			<PanelGroup title="Novas conversas">
				<AgentModel
					agent="claude"
					value={claude?.model ?? "default"}
					onChange={(model) => updateClaudeSettings({ model })}
				/>
				<PanelRow
					setting="permission"
					label="Permissões"
					hint={
						claude?.permissionMode === "bypassPermissions"
							? "O Claude pode executar ações sem solicitar aprovação."
							: "Modo usado pelo Claude Code."
					}
				>
					<Select
						value={claude?.permissionMode ?? "acceptEdits"}
						onValueChange={(v) =>
							updateClaudeSettings({
								permissionMode: v as ClaudePermissionMode,
							})
						}
					>
						<SelectTrigger aria-label="Permissões" className="h-8 text-xs">
							<SelectValue />
						</SelectTrigger>
						<SelectContent>
							<SelectItem value="dontAsk">Não perguntar</SelectItem>
							<SelectItem value="acceptEdits">Aceitar edições</SelectItem>
							<SelectItem value="bypassPermissions">
								Automático completo
							</SelectItem>
							<SelectItem value="plan">Apenas planejar</SelectItem>
						</SelectContent>
					</Select>
				</PanelRow>
			</PanelGroup>
			<ResourceDefaults onResources={onResources} />
		</div>
	);
}
