import { AppWindow } from "lucide-react";
import { createElement, useEffect, useState } from "react";
import type { AppEntry } from "@/shared/palette-rpc";
import { copyAction } from "./actions";
import {
	indexTitle,
	localCatalog,
	matchTitle,
	normalizeSearch,
} from "./local-catalog";
import { rpc } from "./rpc";
import type { SearchProvider, SearchResult } from "./types";

function AppIcon({ appPath }: { appPath: string }) {
	const [src, setSrc] = useState<string | null>(null);

	useEffect(() => {
		let cancelled = false;
		rpc.request
			.getAppIcon({ path: appPath })
			.then(({ icon }) => {
				if (!cancelled && icon) {
					setSrc(`data:image/png;base64,${icon}`);
				}
			})
			.catch(() => {});
		return () => {
			cancelled = true;
		};
	}, [appPath]);

	if (!src) {
		return createElement(AppWindow, {
			className: "h-5 w-5 text-muted-foreground",
		});
	}
	return createElement("img", { src, className: "h-5 w-5 rounded", alt: "" });
}

export const appsCatalog = localCatalog(async () =>
	(await rpc.request.listApps()).map((app) => ({
		...app,
		...indexTitle(app.name),
	})),
);

export function appToResult(app: AppEntry): SearchResult {
	return {
		id: app.path,
		title: app.name,
		subtitle: app.path,
		icon: createElement(AppIcon, { appPath: app.path }),
		usageId: app.usageId,
		onSelect: () => rpc.request.openApp({ path: app.path }),
		actions: [
			{
				label: "Revelar no Finder",
				kind: "reveal",
				run: () => rpc.request.revealApp({ path: app.path }),
			},
			copyAction("Copiar caminho", app.path),
		],
	};
}

export const appsProvider: SearchProvider = {
	id: "apps",
	label: "Apps",
	icon: AppWindow,
	placeholder: "Buscar aplicativos...",
	search: async (
		query: string,
		signal?: AbortSignal,
	): Promise<SearchResult[]> => {
		if (signal?.aborted) {
			throw new DOMException("Aborted", "AbortError");
		}
		try {
			const apps = await appsCatalog.read();
			if (signal?.aborted) {
				throw new DOMException("Aborted", "AbortError");
			}

			if (!query.trim()) {
				return apps.slice(0, 20).map(appToResult);
			}

			const lowerQuery = normalizeSearch(query);
			return apps
				.filter((app) => Number.isFinite(matchTitle(app, lowerQuery)))
				.map(appToResult);
		} catch (err) {
			if (err instanceof DOMException && err.name === "AbortError") {
				throw err;
			}
			return [
				{
					id: "error",
					title: "Erro ao listar apps",
					subtitle: "Verifique a conexão RPC",
					onSelect: () => {},
				},
			];
		}
	},
};
