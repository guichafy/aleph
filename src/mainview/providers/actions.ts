import type { ResultAction, SearchResult } from "./types";
export function copyAction(label: string, text: string): ResultAction {
	return {
		label,
		kind: "copy",
		run: () => navigator.clipboard.writeText(text),
	};
}
export function actionsFor(result: SearchResult): ResultAction[] {
	const primary: ResultAction = {
		kind: result.primaryLabel === "Copiar valor" ? "copy" : "open",
		label: result.primaryLabel ?? "Abrir",
		run: result.onSelect,
	};
	const extra = result.actions ?? [];
	if (result.copyTitle)
		return [primary, ...extra, copyAction("Copiar título", result.title)];
	return [primary, ...extra];
}
