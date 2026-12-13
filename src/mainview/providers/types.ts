import type { ComponentType, ReactNode, SVGProps } from "react";

export type IconComponent = ComponentType<
	SVGProps<SVGSVGElement> & { className?: string }
>;

export type ResultAction = {
	label: string;
	kind: "copy" | "reveal" | "open";
	run: () => void | boolean | Promise<void | boolean>;
};

export interface SearchResult {
	id: string;
	title: string;
	subtitle?: string;
	icon?: ReactNode;
	badge?: string;
	onSelect: ResultAction["run"];
	primaryLabel?:
		| "Abrir"
		| "Copiar valor"
		| "Retomar"
		| "Clonar…"
		| "Abrir no VS Code"
		| "Mostrar no Finder"
		| "Buscar";
	actions?: ResultAction[];
	copyTitle?: boolean;
	usageId?: string;
}

export interface SearchProvider {
	id: string;
	label: string;
	icon: IconComponent;
	placeholder: string;
	useSearchContext?: () => unknown;
	search: (
		query: string,
		signal?: AbortSignal,
		context?: unknown,
		onPartial?: (results: SearchResult[]) => void,
	) => Promise<SearchResult[]>;
	configComponent?: ComponentType;
}
