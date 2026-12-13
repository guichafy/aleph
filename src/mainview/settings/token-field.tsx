import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { rpc } from "../providers/rpc";
import { ConfirmRemoval, PanelGroup, PanelRow } from "./panel-controls";

export function TokenField({
	hasToken,
	onChanged,
}: {
	hasToken: boolean | undefined;
	onChanged: () => void;
}) {
	const [editing, setEditing] = useState(false);
	const [value, setValue] = useState("");
	const [error, setError] = useState("");
	const [saving, setSaving] = useState(false);

	async function save() {
		if (!value.trim() || saving) return;
		setValue("");
		setError("");
		setSaving(true);
		try {
			const result = await rpc.request.githubSetToken({ token: value.trim() });
			if (!result.ok) {
				setError(result.error ?? "Falha ao validar o token.");
				return;
			}
			setEditing(false);
			onChanged();
		} catch {
			setError("Não foi possível salvar o token. Tente novamente.");
		} finally {
			setSaving(false);
		}
	}

	async function remove() {
		setSaving(true);
		setError("");
		try {
			if (!(await rpc.request.githubDeleteToken())) throw new Error();
			onChanged();
		} catch {
			setError("Não foi possível remover o token do Chaves.");
		} finally {
			setSaving(false);
		}
	}

	return (
		<PanelGroup title="Token de acesso pessoal">
			<PanelRow
				setting="token"
				label={
					hasToken === undefined
						? "Token não verificado"
						: hasToken
							? "Token salvo no Chaves"
							: "Nenhum token configurado"
				}
				hint="Salvar um novo token muda a conexão ativa do Aleph."
			>
				{!editing && (
					<>
						{hasToken && (
							<ConfirmRemoval
								title="Excluir token do Chaves?"
								description="O Aleph deixará de usar este token. A sessão do GitHub CLI será preservada."
								confirm="Excluir token"
								onConfirm={() => void remove()}
								trigger={
									<Button
										size="sm"
										variant="ghost"
										disabled={saving}
										className="text-destructive"
									>
										Excluir
									</Button>
								}
							/>
						)}
						<Button
							size="sm"
							variant="outline"
							onClick={() => {
								setEditing(true);
								setError("");
							}}
							disabled={saving}
						>
							{hasToken ? "Substituir" : "Adicionar token"}
						</Button>
					</>
				)}
			</PanelRow>
			{editing && (
				<form
					className="space-y-2 p-4"
					onSubmit={(event) => {
						event.preventDefault();
						void save();
					}}
				>
					<label htmlFor="pat-input" className="text-xs font-medium">
						Personal Access Token (classic ou fine-grained)
					</label>
					<Input
						id="pat-input"
						type="password"
						autoComplete="off"
						required
						value={value}
						disabled={saving}
						onChange={(event) => setValue(event.target.value)}
						placeholder="ghp_…"
					/>
					<div className="flex justify-end gap-2">
						<Button
							size="sm"
							type="button"
							variant="ghost"
							disabled={saving}
							onClick={() => {
								setValue("");
								setEditing(false);
								setError("");
							}}
						>
							Cancelar
						</Button>
						<Button type="submit" size="sm" disabled={saving || !value.trim()}>
							{saving ? "Validando…" : "Salvar e conectar"}
						</Button>
					</div>
				</form>
			)}
			{error && (
				<p className="p-3 text-xs text-destructive" role="alert">
					{error}
				</p>
			)}
		</PanelGroup>
	);
}
