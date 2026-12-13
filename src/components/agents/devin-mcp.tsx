import { SlidersHorizontal } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";
import { ResourceRow } from "@/mainview/settings/agent-resources/controls";
import type { McpServerSummary } from "@/shared/mcp";

interface Props {
	servers: McpServerSummary[];
	ids: string[];
	loading: boolean;
	error: string | null;
	disabled?: boolean;
	onOpenChange: (open: boolean) => void;
	onRetry: () => void;
	onApply?: (ids: string[]) => void;
}

export function DevinMcp({
	servers,
	ids,
	onApply,
	onOpenChange,
	loading,
	error,
	onRetry,
	disabled,
}: Props) {
	const [draft, setDraft] = useState<string[]>([]);
	const standalone = servers.filter((s) => !s.packageId);
	const unavailable = draft.filter(
		(id) =>
			!standalone.some((s) => s.id === id && s.authentication?.ready !== false),
	);
	return (
		<Dialog
			onOpenChange={(open) => {
				if (open) setDraft(ids);
				onOpenChange(open);
			}}
		>
			<DialogTrigger asChild>
				<Button
					type="button"
					size="sm"
					variant="ghost"
					disabled={disabled}
					className="h-7 text-xs"
					aria-label={
						onApply
							? "Configurar recursos da conversa"
							: "Consultar servidores MCP da conversa"
					}
				>
					<SlidersHorizontal className="size-3.5" />
					{onApply ? "Configurar · " : ""}
					{loading ? "…" : error ? "?" : ids.length} MCP
				</Button>
			</DialogTrigger>
			<DialogContent>
				<DialogTitle>Servidores MCP</DialogTitle>
				<DialogDescription>
					{onApply
						? "Escolha os servidores que o Devin poderá usar nesta conversa."
						: "Esta seleção foi salva ao criar a conversa. Para alterá-la, inicie outra conversa."}
				</DialogDescription>
				<div className="max-h-[48vh] overflow-y-auto">
					{loading ? (
						<p role="status">Carregando servidores…</p>
					) : error ? (
						<p role="alert">
							{error}
							<Button size="sm" variant="ghost" onClick={onRetry}>
								Tentar novamente
							</Button>
						</p>
					) : onApply ? (
						<>
							{standalone.map((s) => {
								const checked = draft.includes(s.id);
								const pending = s.authentication?.ready === false;
								return (
									<ResourceRow
										key={s.id}
										name={s.name}
										checked={checked}
										origin={s.transport.toUpperCase()}
										unavailableReason={
											pending
												? (s.authentication?.reason ?? "Login necessário")
												: undefined
										}
										disabled={pending && !checked}
										onChange={(use) =>
											setDraft(
												use
													? [...draft, s.id]
													: draft.filter((id) => id !== s.id),
											)
										}
									/>
								);
							})}
							{unavailable
								.filter((id) => !standalone.some((s) => s.id === id))
								.map((id) => (
									<ResourceRow
										key={id}
										checked
										name={id}
										origin="Servidor indisponível"
										onChange={() =>
											setDraft(draft.filter((item) => item !== id))
										}
									/>
								))}
							{!standalone.length && !draft.length && (
								<p className="text-sm">
									Cadastre servidores em Preferências → Devin → MCP.
								</p>
							)}
						</>
					) : ids.length ? (
						<ul className="divide-y">
							{ids.map((id) => (
								<li className="break-words py-2 text-sm" key={id}>
									{standalone.find((s) => s.id === id)?.name ?? id}
								</li>
							))}
						</ul>
					) : (
						<p className="text-sm">Nenhum servidor selecionado.</p>
					)}
				</div>
				<DialogFooter>
					<DialogClose asChild>
						<Button variant="outline">{onApply ? "Cancelar" : "Fechar"}</Button>
					</DialogClose>
					{onApply && (
						<DialogClose asChild>
							<Button
								disabled={loading || !!error || !!unavailable.length}
								onClick={() => onApply(draft)}
							>
								Aplicar
							</Button>
						</DialogClose>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
