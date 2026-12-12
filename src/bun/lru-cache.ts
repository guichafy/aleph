export class LruCache<K, V> {
	private readonly entries = new Map<K, V>();

	constructor(private readonly maxEntries: number) {
		if (!Number.isSafeInteger(maxEntries) || maxEntries < 1) {
			throw new Error("Invalid LRU cache capacity.");
		}
	}

	has(key: K): boolean {
		return this.entries.has(key);
	}

	get(key: K): V | undefined {
		const value = this.entries.get(key);
		if (value === undefined && !this.entries.has(key)) return undefined;
		this.entries.delete(key);
		this.entries.set(key, value as V);
		return value;
	}

	set(key: K, value: V): void {
		this.entries.delete(key);
		this.entries.set(key, value);
		while (this.entries.size > this.maxEntries) {
			const oldest = this.entries.keys().next();
			if (oldest.done) return;
			this.entries.delete(oldest.value);
		}
	}

	delete(key: K): void {
		this.entries.delete(key);
	}

	clear(): void {
		this.entries.clear();
	}

	get size(): number {
		return this.entries.size;
	}
}
