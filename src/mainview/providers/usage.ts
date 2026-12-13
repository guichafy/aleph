import type { PaletteUsage } from "@/shared/palette-rpc";
import { normalizeSearch } from "./local-catalog";
import { rpc } from "./rpc";

export function abbreviationFor(query: string) {
	const q = normalizeSearch(query);
	return /^[a-z0-9]{1,12}$/.test(q) ? q : "";
}

// Only ask the local process for short alias matches
// when there's actually history to rank and cache them while typing.
const lookups = new Map<string, Promise<PaletteUsage>>();
let expires = 0;
export function invalidateUsage() {
	lookups.clear();
	expires = Date.now() + 60_000;
}
export function getUsage(query = ""): Promise<PaletteUsage> {
	if (Date.now() >= expires) invalidateUsage();
	const abbreviation = abbreviationFor(query);
	const cached = lookups.get(abbreviation);
	if (cached) return cached;
	const request = abbreviation
		? getUsage().then((summary) =>
				summary.enabled && Object.keys(summary.scores).length
					? rpc.request.paletteUsage({ abbreviation })
					: summary,
			)
		: rpc.request.paletteUsage({ abbreviation: "" });
	if (lookups.size >= 32) invalidateUsage();
	lookups.set(abbreviation, request);
	request.catch(() => {
		if (lookups.get(abbreviation) === request) lookups.delete(abbreviation);
	});
	return request;
}
export async function recordUse(id: string, query: string) {
	const pending = rpc.request.recordPaletteUse({
		id,
		abbreviation: abbreviationFor(query),
	});
	invalidateUsage();
	await pending;
	invalidateUsage();
}
