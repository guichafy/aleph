import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import type { Page } from "@/shared/github-rpc";

export function githubError(error: unknown) {
	return error instanceof Error
		? error.message
		: "Não foi possível concluir a operação.";
}

// A page and its cursor are only meaningful for the exact request that produced
// them. Changing account, filter or query makes old actions inert during render.
export function useGitHubPages<T>(
	load: ((cursor?: string) => Promise<Page<T>>) | null,
	delay = 0,
) {
	const [version, refresh] = useReducer((n: number) => n + 1, 0);
	const loaded = useRef({ owner: load, count: 0 });
	const [snapshot, set] = useState<{
		owner: typeof load;
		version: number;
		page: Page<T>;
		loading: boolean;
		error?: string;
	}>();
	const epoch = useRef(0);
	const run = useCallback(
		async (cursor?: string) => {
			const revision = ++epoch.current;
			if (!load) return;
			set((old) => ({
				owner: load,
				version,
				page: cursor && old?.owner === load ? old.page : { items: [] },
				loading: true,
			}));
			try {
				// A link or clone can reorder results and change the cursor chain.
				// Rebuild the loaded range before exposing a new selection.
				const previous =
					loaded.current.owner === load ? loaded.current.count : 0;
				let count = cursor ? previous + 1 : 1;
				const page = await load(cursor);
				if (revision !== epoch.current) return;
				const items = [...page.items];
				let next = page.cursor;
				while (next && count < previous) {
					const part = await load(next);
					if (revision !== epoch.current) return;
					items.push(...part.items);
					next = part.cursor;
					count++;
				}
				loaded.current = { owner: load, count };
				set((old) => ({
					owner: load,
					version,
					page: {
						cursor: next,
						items:
							cursor && old?.owner === load
								? [...old.page.items, ...items]
								: items,
					},
					loading: false,
				}));
			} catch (error) {
				if (revision === epoch.current)
					set(
						(old) =>
							old && { ...old, error: githubError(error), loading: false },
					);
			}
		},
		[load, version],
	);
	useEffect(() => {
		const timer = setTimeout(() => void run(), delay);
		return () => {
			clearTimeout(timer);
			epoch.current++;
		};
	}, [run, delay]);
	const current =
		snapshot?.owner === load && snapshot.version === version
			? snapshot
			: undefined;
	return {
		refresh,
		items: current?.page.items ?? [],
		more: !!current?.page.cursor,
		loading: !!load && (current?.loading ?? true),
		error: current?.error,
		next: () => run(current?.page.cursor),
	};
}
