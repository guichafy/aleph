/**
 * Serializes async work per key and removes completed tails so long-lived
 * processes do not retain one promise for every historical key.
 */
export class KeyedPromiseQueue {
	private readonly tails = new Map<string, Promise<void>>();

	run<T>(key: string, action: () => Promise<T>): Promise<T> {
		const work = (this.tails.get(key) ?? Promise.resolve()).then(action);
		const tail = work.then(
			() => {},
			() => {},
		);
		this.tails.set(key, tail);
		void tail.then(() => {
			if (this.tails.get(key) === tail) this.tails.delete(key);
		});
		return work;
	}

	async wait(key: string): Promise<void> {
		await (this.tails.get(key) ?? Promise.resolve());
	}

	get size(): number {
		return this.tails.size;
	}
}
