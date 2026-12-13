import { useEffect, useState } from "react";
import { Switch } from "@/components/ui/switch";
import { rpc } from "../providers/rpc";
import { getUsage, invalidateUsage } from "../providers/usage";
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
		<div className="flex flex-col gap-2 rounded-lg border border-border/50 bg-card p-3">
			<div className="flex items-center justify-between gap-4">
				<label className="text-sm font-medium" htmlFor="palette-learning">
					Aprendizado local
				</label>
				<Switch
					id="palette-learning"
					disabled={pending || enabled === null}
					checked={enabled === true}
					onCheckedChange={(enabled) => void update({ enabled })}
				/>
			</div>
			<p className="text-xs text-muted-foreground">
				Priorizar apps e favoritos conforme suas escolhas nos últimos 30 dias.
				Desativar apaga o histórico deste Mac.
			</p>
			<button
				type="button"
				disabled={pending || !enabled}
				onClick={() => void update({ clear: true })}
				className="self-start text-xs text-primary hover:underline disabled:opacity-50"
			>
				Limpar histórico de escolhas
			</button>
			{message && (
				<p role="status" className="text-xs">
					{message}
				</p>
			)}
		</div>
	);
}
export function GeneralSection() {
	const { analyticsSettings, updateAnalyticsConsent } = useSettings();

	return (
		<div className="flex flex-col gap-5">
			<div className="flex flex-col gap-1">
				<h2 className="text-lg font-semibold">Geral</h2>
				<p className="text-xs text-muted-foreground/80">
					Configurações gerais do aplicativo.
				</p>
			</div>

			<LearningSettings />
			<div className="flex items-center justify-between gap-4 rounded-lg border border-border/50 bg-card p-3">
				<div className="flex flex-col gap-0.5">
					<label htmlFor="analytics-consent" className="text-sm font-medium">
						Análise de uso
					</label>
					<span className="text-xs text-muted-foreground">
						Enviar dados anônimos para melhorar o app. Nenhuma informação
						pessoal é coletada.
					</span>
				</div>
				<Switch
					id="analytics-consent"
					checked={analyticsSettings.consentGiven}
					onCheckedChange={updateAnalyticsConsent}
				/>
			</div>
		</div>
	);
}
