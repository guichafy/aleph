import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import {
	DEFAULT_HOTKEY,
	HOTKEYS,
	isHotkey,
	type LocalSettings,
	type PaletteHotkey,
} from "@/shared/local-settings";
import { agentForProviderId } from "../providers/agent-sessions";
import { PanelGroup, PanelRow } from "./panel-controls";
import { useSettings } from "./settings-context";

function Option({
	name,
	label,
	hint,
}: {
	name: keyof LocalSettings;
	label: string;
	hint: string;
}) {
	const { localSettings, updateLocalSettings } = useSettings();
	return (
		<PanelRow setting={name} label={label} hint={hint}>
			<Switch
				aria-label={label}
				checked={localSettings[name]}
				onCheckedChange={(value) => updateLocalSettings({ [name]: value })}
			/>
		</PanelRow>
	);
}

export function LocalSection({ tab }: { tab: "sources" | "prefixes" }) {
	const { enabledOrder } = useSettings();
	if (tab === "prefixes")
		return (
			<PanelGroup title="Prefixos de busca">
				<Option
					name="gh"
					label="gh · Buscar no GitHub"
					hint={
						enabledOrder.includes("github")
							? "Digite “gh aleph” e pressione Enter para abrir a busca no GitHub."
							: "Ative o GitHub para usar este prefixo."
					}
				/>
				<Option
					name="sess"
					label="sess · Retomar conversa"
					hint={
						enabledOrder.some(agentForProviderId)
							? "Use “sess deploy” para buscar nos títulos dos agentes ativos."
							: "Ative o Claude Code, o Codex ou o Devin para usar este prefixo."
					}
				/>
				<Option
					name="files"
					label="arq · Arquivos e pastas"
					hint="Use “arq orçamento” para buscar no Spotlight. Escolha as pastas em Arquivos e pastas."
				/>
			</PanelGroup>
		);
	return (
		<PanelGroup title="Resultados na busca local">
			<Option
				name="apps"
				label="Aplicativos"
				hint="Encontre aplicativos pelo nome ou pelas iniciais."
			/>
			<Option
				name="calc"
				label="Calculadora"
				hint="Faça contas e copie o resultado com Enter."
			/>
			<Option
				name="bookmarks"
				label="Favoritos do Chrome"
				hint="Busque páginas pelo nome ou endereço."
			/>
		</PanelGroup>
	);
}

export function FilesSection() {
	const { localSettings, enabledOrder } = useSettings();
	return (
		<div className="flex flex-col gap-6">
			<PanelGroup title="Spotlight">
				<Option
					name="files"
					label="Ativar o prefixo arq"
					hint="Na Busca local, digite “arq orçamento” para pesquisar por nome. O Aleph consulta o índice do macOS sem ler o conteúdo dos arquivos."
				/>
			</PanelGroup>
			<PanelGroup title="Pastas incluídas">
				<Option name="documents" label="Documentos" hint="~/Documents" />
				<Option name="downloads" label="Downloads" hint="~/Downloads" />
			</PanelGroup>
			<p role="status" className="text-xs text-muted-foreground">
				{!enabledOrder.includes("general")
					? "Ative a Busca local para usar o prefixo arq."
					: !localSettings.documents && !localSettings.downloads
						? "Escolha pelo menos uma pasta para pesquisar."
						: "Use Enter para abrir ou ⌘K para mostrar no Finder ou copiar o caminho."}
			</p>
		</div>
	);
}

const commands = [
	["Trocar de plugin na busca", "Tab"],
	["Trocar de plugin em qualquer campo da paleta", "⌃ Tab"],
	["Selecionar resultado", "↑ ↓"],
	["Abrir ações", "⌘ K"],
	["Executar ação principal", "↵"],
	["Voltar ou fechar", "Esc"],
	["Buscar ajustes nas Configurações", "⌘ F"],
];

export function ShortcutsSection() {
	const { hotkeyStatus, updateHotkey } = useSettings();
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState("");
	async function change(key: PaletteHotkey) {
		setSaving(true);
		setError("");
		try {
			await updateHotkey(key);
		} catch (err) {
			setError(
				err instanceof Error
					? err.message
					: "Não foi possível trocar o atalho.",
			);
		} finally {
			setSaving(false);
		}
	}
	return (
		<div className="flex flex-col gap-6">
			<PanelGroup title="Atalho global">
				<PanelRow
					setting="hotkey"
					label="Mostrar ou ocultar o Aleph"
					hint="A alteração vale imediatamente neste Mac."
				>
					<select
						aria-label="Atalho global"
						className="rounded-lg border border-border bg-card px-3 py-1.5 text-sm"
						value={hotkeyStatus.key}
						disabled={saving}
						onChange={(event) => {
							const key = event.target.value;
							if (isHotkey(key)) void change(key);
						}}
					>
						{Object.entries(HOTKEYS).map(([key, { label }]) => (
							<option key={key} value={key}>
								{label}
							</option>
						))}
					</select>
					{!hotkeyStatus.available ? (
						<Button
							size="sm"
							variant="outline"
							disabled={saving}
							onClick={() => void change(hotkeyStatus.key)}
						>
							Tentar novamente
						</Button>
					) : (
						hotkeyStatus.key !== DEFAULT_HOTKEY && (
							<Button
								size="sm"
								variant="outline"
								disabled={saving}
								onClick={() => void change(DEFAULT_HOTKEY)}
							>
								Restaurar padrão
							</Button>
						)
					)}
				</PanelRow>
				{(error || !hotkeyStatus.available) && (
					<p role="alert" className="px-4 py-2 text-xs text-destructive">
						{error || "Atalho indisponível. Escolha outra combinação."}
					</p>
				)}
			</PanelGroup>
			<PanelGroup title="Navegação">
				{commands.map(([title, key]) => (
					<PanelRow key={title} label={title}>
						<kbd className="rounded-md border bg-muted/50 px-2 py-0.5 text-sm">
							{key}
						</kbd>
					</PanelRow>
				))}
			</PanelGroup>
		</div>
	);
}
