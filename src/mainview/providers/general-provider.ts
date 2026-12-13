import { Bookmark } from "lucide-react";
import { createElement } from "react";
import { AlephIcon } from "@/components/aleph-icon";
import { appsProvider } from "./apps-provider";
import { calculatorProvider } from "./calculator-provider";
import { rpc } from "./rpc";
import type { SearchProvider, SearchResult } from "./types";

type ChromeBookmark = { name: string; url: string };

let cachedBookmarks: ChromeBookmark[] | null = null;
let inFlightBookmarks: Promise<ChromeBookmark[]> | null = null;

function loadChromeBookmarks(): Promise<ChromeBookmark[]> {
	if (cachedBookmarks) return Promise.resolve(cachedBookmarks);
	if (inFlightBookmarks) return inFlightBookmarks;
	inFlightBookmarks = rpc.request
		.listChromeBookmarks()
		.then(({ bookmarks }) => {
			cachedBookmarks = bookmarks;
			return bookmarks;
		})
		.catch(() => [])
		.finally(() => {
			inFlightBookmarks = null;
		});
	return inFlightBookmarks;
}

function isLikelyMathExpression(query: string): boolean {
	const trimmed = query.trim();
	return (
		trimmed.length > 0 &&
		/\d/.test(trimmed) &&
		/^[\d\s+\-*/%().]+$/.test(trimmed)
	);
}

function rankResult(result: SearchResult, query: string): number {
	const title = result.title.toLowerCase();
	const lowerQuery = query.toLowerCase();
	if (title === lowerQuery) return 0;
	if (title.startsWith(lowerQuery)) return 1;
	if (title.includes(lowerQuery)) return 2;
	return 3;
}

export const generalProvider: SearchProvider = {
	id: "general",
	label: "Geral",
	icon: AlephIcon,
	placeholder: "Buscar apps, calcular ou abrir favoritos...",
	search: async (
		query: string,
		signal?: AbortSignal,
	): Promise<SearchResult[]> => {
		if (signal?.aborted) {
			throw new DOMException("Aborted", "AbortError");
		}

		const trimmed = query.trim();
		const [appResults, bookmarks] = await Promise.all([
			appsProvider.search(trimmed, signal),
			trimmed ? loadChromeBookmarks() : Promise.resolve([]),
		]);

		if (signal?.aborted) {
			throw new DOMException("Aborted", "AbortError");
		}

		const combined: SearchResult[] = [];

		if (isLikelyMathExpression(trimmed)) {
			const calcResults = await calculatorProvider.search(trimmed);
			const calcResult = calcResults.find(
				(result) => result.id === "calc-result",
			);
			if (calcResult) combined.push(calcResult);
		}

		for (const result of appResults) {
			if (result.id !== "error") combined.push(result);
		}

		if (trimmed) {
			const lowerQuery = trimmed.toLowerCase();
			for (const bookmark of bookmarks) {
				if (
					!bookmark.name.toLowerCase().includes(lowerQuery) &&
					!bookmark.url.toLowerCase().includes(lowerQuery)
				) {
					continue;
				}
				combined.push({
					id: `bookmark:${bookmark.url}`,
					title: bookmark.name,
					subtitle: bookmark.url,
					icon: createElement(Bookmark, {
						className: "h-4 w-4 text-muted-foreground",
					}),
					onSelect: () => {
						rpc.request.openUrl({ url: bookmark.url });
					},
				});
			}
		}

		const seen = new Set<string>();
		const unique = combined.filter((result) => {
			if (seen.has(result.id)) return false;
			seen.add(result.id);
			return true;
		});

		if (!trimmed) return unique.slice(0, 20);

		return unique
			.map((result, index) => ({ result, index }))
			.sort((a, b) => {
				if (a.result.id === "calc-result") return -1;
				if (b.result.id === "calc-result") return 1;
				const rankDiff =
					rankResult(a.result, trimmed) - rankResult(b.result, trimmed);
				return rankDiff !== 0 ? rankDiff : a.index - b.index;
			})
			.map(({ result }) => result)
			.slice(0, 20);
	},
};
