import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { getPaletteTheme, setPaletteTheme } from "@/lib/system-appearance";
import { rpc } from "../providers/rpc";
import { getUsage, invalidateUsage } from "../providers/usage";
import { ConfirmRemoval, PanelGroup, PanelRow } from "./panel-controls";
import { useSettings } from "./settings-context";

function LearningSettings() {
	const [enabled, setEnabled] = useState<boolean | null>(null);
	const [pending, setPending] = useState(false);
	const [message, setMessage] = useState("");
	useEffect(() => {
		let mounted = true;
		getUsage()
			.then((data) => {
				if (mounted) setEnabled(data.enabled);
			})
			.catch(() => {
				if (mounted) setMessage("Não foi possível carregar o aprendizado.");
			});
		return () => {
			mounted = false;
		};
	}, []);
	async function update(options: { enabled: boolean } | { clear: true }) {
		setPending(true);
		setMessage("");
		try {
			if (!(await rpc.request.configurePaletteUsage(options)))
				throw new Error();
			invalidateUsage();
			if ("enabled" in options) setEnabled(options.enabled);
			else setMessage("Histórico apagado.");
		} catch {
			setMessage("Não foi possível salvar. Tente novamente.");
		} finally {
			setPending(false);
		}
	}
	return (
		<>
			<PanelRow
				setting="learn"
				label={<label htmlFor="palette-learning">Aprendizado local</label>}
				hint="Priorizar apps e favoritos conforme suas escolhas nos últimos 30 dias. Desativar apaga o histórico deste Mac."
			>
				<Switch
					id="palette-learning"
					disabled={pending || enabled === null}
					checked={enabled === true}
					onCheckedChange={(next) => void update({ enabled: next })}
				/>
			</PanelRow>
			<PanelRow
				label="Histórico de escolhas"
				hint={
					message ? (
						<span role="status">{message}</span>
					) : (
						"Limpar mantém o aprendizado ativo."
					)
				}
			>
				<ConfirmRemoval
					title="Limpar histórico de escolhas?"
					description="As preferências aprendidas neste Mac serão apagadas."
					confirm="Limpar histórico"
					onConfirm={() => void update({ clear: true })}
					trigger={
						<Button variant="outline" size="sm" disabled={pending || !enabled}>
							Limpar histórico de escolhas
						</Button>
					}
				/>
			</PanelRow>
		</>
	);
}
export function GeneralSection({
	onShortcuts,
}: {
	onShortcuts?: () => void;
} = {}) {
	const { analyticsSettings, updateAnalyticsConsent, hotkey } = useSettings();
	const [theme, setTheme] = useState(getPaletteTheme);
	return (
		<div className="flex flex-col gap-6">
			<PanelGroup title="Paleta">
				<PanelRow label="Atalho global" hint="Mostrar ou ocultar o Aleph.">
					<kbd className="rounded-md border bg-background px-2 py-1 text-xs">
						{hotkey}
					</kbd>
					{onShortcuts && (
						<Button size="sm" variant="outline" onClick={onShortcuts}>
							Editar atalho
						</Button>
					)}
				</PanelRow>
				<PanelRow
					setting="appearance"
					label="Aparência"
					hint="Tema da paleta e das configurações. O chat segue o macOS."
				>
					<select
						aria-label="Aparência"
						className="rounded-lg border bg-background px-2 py-1.5 text-sm"
						value={theme}
						onChange={(e) => {
							const value = e.target.value;
							if (value === "light" || value === "dark" || value === "system") {
								setTheme(value);
								setPaletteTheme(value);
							}
						}}
					>
						<option value="system">Sistema</option>
						<option value="light">Claro</option>
						<option value="dark">Escuro</option>
					</select>
				</PanelRow>
			</PanelGroup>
			<PanelGroup title="Privacidade">
				<LearningSettings />
				<PanelRow
					setting="analytics"
					label={<label htmlFor="analytics-consent">Análise de uso</label>}
					hint="Enviar métricas anônimas para melhorar o Aleph."
				>
					<Switch
						id="analytics-consent"
						checked={analyticsSettings.consentGiven}
						onCheckedChange={updateAnalyticsConsent}
					/>
				</PanelRow>
			</PanelGroup>
		</div>
	);
}
