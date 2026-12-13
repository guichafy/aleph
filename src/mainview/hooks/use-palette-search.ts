import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	agentForProviderId,
	sessionsForAgent,
	sessionToResult,
} from "../providers/agent-sessions";
import { setClaudeSessionsUpdateHandler } from "../providers/rpc";
import type { SearchProvider, SearchResult } from "../providers/types";

import type { LocalResults } from "./use-local-routes";

export function usePaletteSearch(
	provider: SearchProvider,
	text: string,
	context: unknown,
	suspended: boolean,
	direct?: LocalResults,
) {
	const agent = agentForProviderId(provider.id);
	const paused = suspended || !!direct;
	// Editing an agent draft must not invalidate or refetch its recent sessions.
	const query = agent ? "" : text;
	const scope = useMemo(
		() => ({ provider, query, context, paused }),
		[provider, query, context, paused],
	);
	const active = useRef<AbortController | null>(null);
	const [snapshot, setSnapshot] = useState<{
		scope: typeof scope;
		items: SearchResult[];
	} | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [isLoading, setLoading] = useState(false);
	const [selection, select] = useState<string | null>(null);
	const clear = useCallback(() => {
		active.current?.abort();
		setSnapshot(null);
		setError(null);
		setLoading(false);
		select(null);
	}, []);
	useLayoutEffect(() => {
		void scope;
		clear();
		return () => active.current?.abort();
	}, [clear, scope]);

	const search = useCallback(async () => {
		if (scope.paused) return;
		active.current?.abort();
		const controller = new AbortController();
		active.current = controller;
		const { signal } = controller;
		setLoading(true);
		setError(null);
		const publish = (items: SearchResult[]) => {
			if (signal.aborted) return;
			setSnapshot((old) =>
				agent && !items.length && old?.scope === scope && old.items.length
					? old
					: { scope, items },
			);
		};
		try {
			publish(
				await scope.provider.search(
					scope.query,
					signal,
					scope.context,
					publish,
				),
			);
		} catch (err) {
			if (signal.aborted) return;
			setError(err instanceof Error ? err.message : "Erro desconhecido");
			if (!agent) setSnapshot(null);
		} finally {
			if (!signal.aborted) setLoading(false);
		}
	}, [agent, scope]);
	useEffect(() => {
		if (!document.hidden && provider.id !== "github") void search();
	}, [provider.id, search]);

	// A push is authoritative even if a webview RPC is still pending.
	useEffect(() => {
		if (!agent || paused) return;
		setClaudeSessionsUpdateHandler(({ sessions }) => {
			active.current?.abort();
			setSnapshot({
				scope,
				items: sessionsForAgent(sessions, agent).map(sessionToResult),
			});
			setError(null);
			setLoading(false);
		});
		return () => setClaudeSessionsUpdateHandler(null);
	}, [agent, scope, paused]);

	const resultsMatchQuery = direct
		? !direct.loading && !direct.error
		: snapshot?.scope === scope;
	const results =
		direct?.items ?? (snapshot?.scope === scope ? snapshot.items : []);
	// A removed selection never silently becomes the next item at the same index.
	const selected =
		selection === null ? results[0] : results.find((r) => r.id === selection);
	return {
		results,
		resultsMatchQuery,
		selected,
		select,
		search,
		clear,
		isLoading: direct ? !!direct.loading : isLoading,
		error: direct ? direct.error : error,
		scope,
	};
}
