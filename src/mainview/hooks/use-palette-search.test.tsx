import { act, renderHook, waitFor } from "@testing-library/react";
import { expect, test, vi } from "vitest";
import type { SearchProvider, SearchResult } from "../providers/types";
import { usePaletteSearch } from "./use-palette-search";

vi.mock("../providers/rpc", () => ({
	setClaudeSessionsUpdateHandler: vi.fn(),
}));
const a = { id: "a", title: "A", onSelect: vi.fn() };
const b = { id: "b", title: "B", onSelect: vi.fn() };
function provider(search: SearchProvider["search"]): SearchProvider {
	return {
		id: "github",
		label: "GitHub",
		placeholder: "",
		icon: () => null,
		search,
	};
}
test("discards old responses and partial results across filters and queries", async () => {
	const pending = Promise.withResolvers<SearchResult[]>();
	let partial: ((list: SearchResult[]) => void) | undefined;
	const github = provider((_q, _s, ctx, onPartial) => {
		if (ctx === "old") {
			partial = onPartial;
			return pending.promise;
		}
		return Promise.resolve([b]);
	});
	const { result, rerender } = renderHook(
		({ query, filter }) => usePaletteSearch(github, query, filter, false),
		{ initialProps: { query: "test", filter: "old" } },
	);
	act(() => {
		void result.current.search();
	});
	act(() => partial?.([a]));
	expect(result.current.selected).toBe(a);
	rerender({ query: "test", filter: "new" });
	expect(result.current.selected).toBeUndefined();
	await act(() => result.current.search());
	await act(async () => {
		partial?.([a]);
		pending.resolve([a]);
		await pending.promise;
	});
	expect(result.current.selected).toBe(b);
	rerender({ query: "different", filter: "new" });
	expect(result.current.results).toEqual([]);
});
test("keeps a manual selection across reordered partials and never substitutes a removed item", async () => {
	const pending = Promise.withResolvers<SearchResult[]>();
	let partial: ((list: SearchResult[]) => void) | undefined;
	const github = provider((_q, _s, _ctx, onPartial) => {
		partial = onPartial;
		return pending.promise;
	});
	const { result } = renderHook(() =>
		usePaletteSearch(github, "same", undefined, false),
	);
	act(() => {
		void result.current.search();
	});
	act(() => {
		partial?.([a, b]);
		result.current.select(b.id);
	});
	act(() => partial?.([b, a]));
	expect(result.current.selected).toBe(b);
	await act(async () => {
		pending.resolve([a]);
		await pending.promise;
	});
	await waitFor(() => expect(result.current.selected).toBeUndefined());
});
