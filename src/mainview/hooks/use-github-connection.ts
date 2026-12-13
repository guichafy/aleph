import { useCallback, useEffect, useRef, useState } from "react";
import type { AccountAction, ConnectionStatus } from "@/shared/github-rpc";
import { onGithubConnectionChange, rpc } from "../providers/rpc";
import { githubError } from "./use-github-pages";

// The palette and the settings panel must invalidate private data on the same
// event, including changes detected while a clone or token check is pending.
export function useGitHubConnection(onReset?: () => void) {
	const [status, setStatus] = useState<ConnectionStatus>();
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [applyDefaults, setApplyDefaults] = useState(false);
	const request = useRef(0);
	const pending = useRef(false);
	const latest = useRef(-1);
	const previous = useRef<number | undefined>(undefined);

	const connect = useCallback(
		async (action?: AccountAction) => {
			const revision = ++request.current;
			pending.current = true;
			onReset?.();
			setLoading(true);
			setStatus(undefined);
			setError("");
			try {
				let requested = latest.current;
				let next = await rpc.request.githubConnection({ action });
				// A new generation may overtake this request. Read again only if
				// it advanced, and never replay a login or token action.
				while (
					revision === request.current &&
					next.generation < latest.current
				) {
					if (requested === latest.current)
						throw new Error("A conta mudou. Atualize a conexão com o GitHub.");
					requested = latest.current;
					next = await rpc.request.githubConnection({});
				}
				if (revision !== request.current) return;
				setApplyDefaults(
					!action &&
						(previous.current === undefined ||
							previous.current === next.generation),
				);
				previous.current = latest.current = next.generation;
				setStatus(next);
			} catch (e) {
				if (revision === request.current) setError(githubError(e));
			} finally {
				if (revision === request.current) {
					pending.current = false;
					setLoading(false);
				}
			}
		},
		[onReset],
	);

	useEffect(() => {
		const unsubscribe = onGithubConnectionChange((next) => {
			if (next <= latest.current) return;
			latest.current = next;
			if (!pending.current) void connect();
		});
		void connect();
		return () => {
			request.current++;
			unsubscribe();
		};
	}, [connect]);

	// Native folder selection can cause a second window-shown event. Keep
	// the pending confirmation only if the same connection is still active.
	async function verify() {
		const revision = request.current;
		try {
			const next = await rpc.request.githubConnection({});
			if (next.generation === status?.generation) return;
		} catch {
			// A normal refresh handles errors and clears the pending action.
		}
		if (revision === request.current) await connect();
	}
	return { status, loading, error, connect, verify, applyDefaults };
}
