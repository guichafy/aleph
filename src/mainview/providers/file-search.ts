import { FileText, Folder } from "lucide-react";
import { createElement } from "react";
import { copyAction } from "./actions";
import { rpc } from "./rpc";
import type { SearchResult } from "./types";

export async function fileSearch(
	term: string,
	signal?: AbortSignal,
): Promise<SearchResult[]> {
	if (!term) return [];
	signal?.throwIfAborted();
	// Keep rapid edits out of Spotlight. Once a query starts, cancel its
	// process on every scope change, including a switch to another plugin.
	await new Promise<void>((resolve) => {
		const finish = () => {
			clearTimeout(timer);
			signal?.removeEventListener("abort", finish);
			resolve();
		};
		const timer = setTimeout(finish, 180);
		signal?.addEventListener("abort", finish, { once: true });
	});
	signal?.throwIfAborted();
	const requestId = crypto.randomUUID();
	const cancel = () => {
		void rpc.request.cancelLocalFiles({ requestId }).catch(() => {});
	};
	signal?.addEventListener("abort", cancel, { once: true });
	try {
		const files = await rpc.request.searchLocalFiles({ requestId, term });
		signal?.throwIfAborted();
		return files.map(({ id, name, path, directory }) => ({
			id: `file:${id}`,
			title: name,
			subtitle: path,
			icon: createElement(directory ? Folder : FileText, {
				className: "h-4 w-4 text-muted-foreground",
			}),
			onSelect: () => rpc.request.openLocalFile({ id, reveal: false }),
			actions: [
				{
					label: "Mostrar no Finder",
					kind: "reveal",
					run: () => rpc.request.openLocalFile({ id, reveal: true }),
				},
				copyAction("Copiar caminho", path),
			],
		}));
	} finally {
		signal?.removeEventListener("abort", cancel);
	}
}
