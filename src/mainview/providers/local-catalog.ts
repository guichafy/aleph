// One cache per source. The Bun handlers always scan fresh data. Keep the last
// successful generation usable while a refresh is in flight.
export function localCatalog<T>(load: () => Promise<T[]>) {
	let current: T[] | undefined;
	let expires = 0;
	let pending: Promise<T[]> | undefined;
	return {
		peek: () => current,
		read() {
			if (current && Date.now() < expires) return Promise.resolve(current);
			pending ??= load()
				.then((next) => {
					current = next;
					expires = Date.now() + 30_000;
					return next;
				})
				.finally(() => {
					pending = undefined;
				});
			return pending;
		},
	};
}

export function normalizeSearch(value: string) {
	return value.trim().normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}
export function indexTitle(name: string) {
	const words = name
		.replace(/(\p{Ll})(\p{Lu})/gu, "$1 $2")
		.split(/[^\p{L}\p{N}]+/u);
	return {
		normalized: normalizeSearch(name),
		initials: normalizeSearch(words.map((w) => w[0] ?? "").join("")),
	};
}
export function matchTitle(entry: ReturnType<typeof indexTitle>, q: string) {
	if (!q || entry.normalized === q) return 0;
	if (entry.normalized.startsWith(q)) return 1;
	if (entry.initials.startsWith(q)) return 2;
	if (entry.normalized.includes(q)) return 3;
	// Limit loose matches to a short span to keep unrelated results out.
	if (q.length >= 3) {
		let at = entry.normalized.indexOf(q[0]);
		const start = at;
		for (let i = 1; at >= 0 && i < q.length; i++)
			at = entry.normalized.indexOf(q[i], at + 1);
		if (at >= 0 && at - start < q.length * 2) return 4;
	}
	return Infinity;
}
