import { LruCache } from "./lru-cache";

interface PendingLoad<K, V> {
	key: K;
	load: () => Promise<V>;
	resolve: (value: V) => void;
	reject: (reason: unknown) => void;
}

export interface BoundedAsyncCacheOptions {
	maxEntries: number;
	maxConcurrency: number;
}

/**
 * Coalesces identical requests, bounds concurrent loads and evicts completed
 * values in LRU order so background caches cannot grow without limit.
 */
export class BoundedAsyncCache<K, V> {
	private readonly values: LruCache<K, V>;
	private readonly inFlight = new Map<K, Promise<V>>();
	private readonly pending: PendingLoad<K, V>[] = [];
	private active = 0;
	private readonly maxConcurrency: number;

	constructor(options: BoundedAsyncCacheOptions) {
		if (
			!Number.isSafeInteger(options.maxEntries) ||
			options.maxEntries < 1 ||
			!Number.isSafeInteger(options.maxConcurrency) ||
			options.maxConcurrency < 1
		) {
			throw new Error("Invalid bounded cache options.");
		}
		this.values = new LruCache(options.maxEntries);
		this.maxConcurrency = options.maxConcurrency;
	}

	get(key: K, load: () => Promise<V>): Promise<V> {
		if (this.values.has(key)) {
			return Promise.resolve(this.values.get(key) as V);
		}

		const existing = this.inFlight.get(key);
		if (existing) return existing;

		const request = new Promise<V>((resolve, reject) => {
			this.pending.push({ key, load, resolve, reject });
		});
		this.inFlight.set(key, request);
		this.pump();
		return request;
	}

	get size(): number {
		return this.values.size;
	}

	get inFlightSize(): number {
		return this.inFlight.size;
	}

	private pump(): void {
		while (this.active < this.maxConcurrency && this.pending.length > 0) {
			const request = this.pending.shift();
			if (!request) return;
			const key = request.key;
			this.active++;
			Promise.resolve()
				.then(request.load)
				.then(
					(value) => {
						this.values.set(key, value);
						this.release(key);
						request.resolve(value);
					},
					(reason) => {
						this.release(key);
						request.reject(reason);
					},
				);
		}
	}

	private release(key: K): void {
		this.inFlight.delete(key);
		this.active--;
		this.pump();
	}
}
