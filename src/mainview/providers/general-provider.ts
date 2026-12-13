import { Bookmark } from "lucide-react";
import { createElement } from "react";
import { AlephIcon } from "@/components/aleph-icon";
import { type LocalSettings, localPreferences } from "@/shared/local-settings";
import type { BookmarkEntry, PaletteUsage } from "@/shared/palette-rpc";
import { copyAction } from "./actions";
import { appsCatalog, appToResult } from "./apps-provider";
import { calculatorProvider } from "./calculator-provider";
import { fileSearch } from "./file-search";
import {
	indexTitle,
	localCatalog,
	matchTitle,
	normalizeSearch,
} from "./local-catalog";
import { rpc } from "./rpc";
import type { SearchProvider, SearchResult } from "./types";
import { getUsage } from "./usage";

const bookmarksCatalog = localCatalog(async () =>
	(await rpc.request.listChromeBookmarks()).bookmarks.map((b) => ({
		...b,
		...indexTitle(b.name),
		link: normalizeSearch(b.url),
	})),
);
function bookmarkResult(b: BookmarkEntry): SearchResult {
	return {
		id: `bookmark:${b.url}`,
		title: b.name,
		subtitle: b.url,
		usageId: b.usageId,
		icon: createElement(Bookmark, {
			className: "h-4 w-4 text-muted-foreground",
		}),
		onSelect: () => rpc.request.openUrl({ url: b.url }),
		copyTitle: true,
		actions: [copyAction("Copiar URL", b.url)],
	};
}

interface Candidate {
	rank: number;
	affinity: number;
	frequency: number;
	result: () => SearchResult;
}
function ranked(
	q: string,
	sources: LocalSettings,
	calc?: SearchResult,
	usage?: PaletteUsage,
) {
	const candidates: Candidate[] = [];
	function add(
		rank: number,
		id: string | undefined,
		result: () => SearchResult,
	) {
		if (!Number.isFinite(rank)) return;
		const score = id && usage?.enabled ? usage.scores[id] : undefined;
		candidates.push({
			rank,
			affinity: score?.affinity ?? 0,
			frequency: score?.frequency ?? 0,
			result,
		});
	}
	for (const app of sources.apps ? (appsCatalog.peek() ?? []) : [])
		add(matchTitle(app, q), app.usageId, () => appToResult(app));
	for (const b of sources.bookmarks ? (bookmarksCatalog.peek() ?? []) : []) {
		if (!q && !(b.usageId && usage?.scores[b.usageId])) continue;
		const rank = matchTitle(b, q);
		add(
			!Number.isFinite(rank) && b.link.includes(q) ? 5 : rank,
			b.usageId,
			() => bookmarkResult(b),
		);
	}
	candidates.sort(
		(a, b) =>
			Number(b.rank === 0) - Number(a.rank === 0) ||
			b.affinity - a.affinity ||
			b.frequency - a.frequency ||
			a.rank - b.rank,
	);
	const output = calc ? [calc] : [];
	const seen = new Set<string>();
	for (const candidate of candidates) {
		const result = candidate.result();
		if (seen.has(result.id)) continue;
		seen.add(result.id);
		output.push(result);
		if (output.length === 20) break;
	}
	return output;
}

export const generalProvider: SearchProvider = {
	id: "general",
	label: "Busca local",
	icon: AlephIcon,
	placeholder: "Buscar apps, calcular ou abrir favoritos...",
	search: async (query, signal, context, onPartial) => {
		signal?.throwIfAborted();
		const sources = localPreferences(context);
		if (sources.files && /^arq /i.test(query)) {
			if (!sources.documents && !sources.downloads)
				throw new Error(
					"Escolha uma pasta em Configurações → Arquivos e pastas.",
				);
			return fileSearch(query.slice(4).trim(), signal);
		}
		const trimmed = query.trim();
		const q = normalizeSearch(trimmed);
		let calc: SearchResult | undefined;
		if (
			sources.calc &&
			/\d/.test(trimmed) &&
			/^[\d\s+\-*/%().]+$/.test(trimmed)
		) {
			calc = (await calculatorProvider.search(trimmed)).find(
				(r) => r.id === "calc-result",
			);
			signal?.throwIfAborted();
			if (calc) onPartial?.([calc]);
		}
		if (!sources.apps && !sources.bookmarks) return calc ? [calc] : [];
		let usage: PaletteUsage | undefined;
		// Batch sources settling in the same turn. Reuse the last list when
		// only the loading state changes, avoiding repeated scans on warm searches.
		let last: SearchResult[] | undefined;
		let dirty = true;
		let queued = false;
		const snapshot = () => {
			if (dirty || !last) last = ranked(q, sources, calc, usage);
			dirty = false;
			return last;
		};
		const publish = () => {
			dirty = true;
			if (!onPartial || queued || signal?.aborted) return;
			queued = true;
			queueMicrotask(() => {
				queued = false;
				if (!signal?.aborted) onPartial(snapshot());
			});
		};
		const apps = sources.apps ? appsCatalog.read() : undefined;
		const bookmarks =
			sources.bookmarks && (q || bookmarksCatalog.peek())
				? bookmarksCatalog.read()
				: undefined;
		const scores = getUsage().then(async (summary) => {
			usage = summary;
			if (
				sources.bookmarks &&
				!q &&
				Object.keys(summary.scores).length &&
				!bookmarks
			)
				await bookmarksCatalog.read();
			if (q && Object.keys(summary.scores).length) usage = await getUsage(q);
		});
		await Promise.allSettled(
			[apps, bookmarks, scores].filter(Boolean).map(async (source) => {
				await source;
				publish();
			}),
		);
		signal?.throwIfAborted();
		return snapshot();
	},
};
