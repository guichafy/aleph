import { Folder, Orbit } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import type { ProtocolModelInfo } from "@/shared/agent-protocol";
import type { DevinAuthStatus, DevinModel } from "@/shared/devin";

export function devinModels(models: DevinModel[]): {
	models: ProtocolModelInfo[];
} {
	return {
		models: [
			{
				value: "default",
				displayName: "Padrão do Devin",
				description: "Modelo padrão da conta",
			},
			...models
				.filter((m) => m.id !== "default")
				.map((m) => ({ value: m.id, displayName: m.name, description: m.id })),
		],
	};
}

const labels = {
	authenticated: "Conectado",
	"not-installed": "CLI ausente",
	"not-authenticated": "Login necessário",
	error: "Conexão indisponível",
};

// Each webview supplies its own transport. Poll only after an explicit login.
// The next attempt is scheduled after the previous request finishes.
export function useDevinConnection(
	enabled: boolean,
	request: { devinGetAuthStatus: () => Promise<DevinAuthStatus> },
) {
	const [status, setStatus] = useState<DevinAuthStatus>();
	const [attempt, setAttempt] = useState({ deadline: 0 });
	const [waiting, setWaiting] = useState(false);
	const [expired, setExpired] = useState(false);
	const check = useCallback((login = false) => {
		setStatus(undefined);
		setExpired(false);
		setWaiting(login);
		setAttempt({ deadline: login ? Date.now() + 120000 : 0 });
	}, []);
	useEffect(() => {
		if (!enabled) return;
		let cancelled = false;
		let timer: ReturnType<typeof setTimeout>;
		async function verify() {
			const next = await request
				.devinGetAuthStatus()
				.catch((): DevinAuthStatus => ({ status: "error", isolated: false }));
			if (cancelled) return;
			setStatus(next);
			if (attempt.deadline && next.status === "not-authenticated") {
				if (Date.now() < attempt.deadline) {
					timer = setTimeout(verify, 3000);
					return;
				}
				setExpired(true);
			}
			setWaiting(false);
		}
		void verify();
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [enabled, request, attempt]);
	return {
		status,
		check,
		waiting,
		expired,
		connected: status?.status === "authenticated",
		label: status ? labels[status.status] : "Verificando…",
	};
}

export function DevinStrip({
	connection,
	folder,
	onPreferences,
}: {
	connection: ReturnType<typeof useDevinConnection>;
	folder?: string;
	onPreferences: () => void;
}) {
	return (
		<div className="flex shrink-0 items-center gap-2 border-b border-border/70 bg-muted/20 px-4 py-2 text-xs">
			<Orbit className="size-4 shrink-0 text-indigo-600 dark:text-indigo-300" />
			<strong className="shrink-0 font-medium">Devin local</strong>
			<span
				role="status"
				className={
					connection.connected
						? "shrink-0 text-emerald-700 dark:text-emerald-300"
						: "shrink-0 text-muted-foreground"
				}
			>
				{connection.label}
			</span>
			{connection.connected && (
				<span className="shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">
					Ask · sem edição de código
				</span>
			)}
			<span className="ml-auto flex min-w-0 items-center gap-1.5 text-muted-foreground">
				<Folder className="size-3.5 shrink-0" />
				<span className="truncate" title={folder}>
					{folder ?? "Uma pasta por conversa"}
				</span>
			</span>
			{!connection.connected && connection.status && (
				<>
					<button
						type="button"
						className="shrink-0 underline"
						onClick={() => connection.check()}
					>
						Verificar
					</button>
					<button
						type="button"
						className="shrink-0 underline"
						onClick={onPreferences}
					>
						Preferências
					</button>
				</>
			)}
		</div>
	);
}
