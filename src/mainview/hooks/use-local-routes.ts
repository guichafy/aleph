import { createElement, useEffect, useState } from "react";
import {
	DEFAULT_LOCAL_SETTINGS,
	type LocalSettings,
} from "@/shared/local-settings";
import {
	agentForProviderId,
	sessionAgent,
	sessionToResult,
} from "../providers/agent-sessions";
import { normalizeSearch } from "../providers/local-catalog";
import {
	rpc,
	type SessionMeta,
	setClaudeSessionsUpdateHandler,
} from "../providers/rpc";
import type { SearchProvider, SearchResult } from "../providers/types";

export interface LocalResults {
	items: SearchResult[];
	loading?: boolean;
	error?: string;
}

// Subscribe only during a session-title search. The IPC layer immediately drains
// its latest buffered push; otherwise read once, never once per keystroke.
function useSessionTitles(enabled: boolean) {
	const [sessions, setSessions] = useState<SessionMeta[] | null>(null);
	const [error, setError] = useState<string>();
	useEffect(() => {
		if (!enabled) {
			setSessions(null);
			setError(undefined);
			return;
		}
		let ignoreRead = false;
		setClaudeSessionsUpdateHandler(({ sessions }) => {
			ignoreRead = true;
			setError(undefined);
			setSessions(sessions);
		});
		if (!ignoreRead)
			void rpc.request.claudeListSessions().then(
				(sessions) => {
					if (!ignoreRead) setSessions(sessions);
				},
				() => {
					if (!ignoreRead) setError("Não foi possível carregar as conversas.");
				},
			);
		return () => {
			ignoreRead = true;
			setClaudeSessionsUpdateHandler(null);
		};
	}, [enabled]);
	return { sessions, error };
}

export function useLocalRoutes(
	text: string,
	providers: SearchProvider[],
	settings: LocalSettings = DEFAULT_LOCAL_SETTINGS,
	openGitHub: (query: string) => void,
): LocalResults | undefined {
	const github = providers.find((p) => p.id === "github");
	const sessionQuery =
		settings.sess &&
		/^sess /i.test(text) &&
		providers.some((p) => agentForProviderId(p.id));
	const { sessions, error } = useSessionTitles(sessionQuery);
	if (sessionQuery) {
		const q = normalizeSearch(text.slice(5));
		const items: SearchResult[] = [];
		for (const session of sessions ?? []) {
			const agent = providers.find((p) => p.id === sessionAgent(session));
			if (!agent || !normalizeSearch(session.title).includes(q)) continue;
			items.push({ ...sessionToResult(session), badge: agent.label });
			if (items.length === 20) break;
		}
		return { items, error, loading: !sessions && !error };
	}
	if (!github || !settings.gh || !/^gh /i.test(text)) return;
	const query = text.slice(3).trim();
	return {
		items: [
			{
				id: "route:github",
				title: query
					? `Buscar “${query}” no GitHub`
					: "Abrir repositórios do GitHub",
				subtitle: "Pressione Enter para acessar o GitHub.",
				icon: createElement(github.icon, { className: "size-4" }),
				primaryLabel: query ? "Buscar" : "Abrir",
				onSelect: () => openGitHub(query),
			},
		],
	};
}
