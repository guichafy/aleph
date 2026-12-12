import { describe, expect, it, vi } from "vitest";
import { BoundedAsyncCache } from "./async-cache";

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((res, rej) => {
		resolve = res;
		reject = rej;
	});
	return { promise, resolve, reject };
}

describe("BoundedAsyncCache", () => {
	it("coalesces concurrent loads for the same key", async () => {
		const cache = new BoundedAsyncCache<string, number>({
			maxEntries: 2,
			maxConcurrency: 1,
		});
		const pending = deferred<number>();
		const load = vi.fn(() => pending.promise);

		const a = cache.get("x", load);
		const b = cache.get("x", load);
		expect(a).toBe(b);
		await Promise.resolve();
		expect(load).toHaveBeenCalledTimes(1);

		pending.resolve(7);
		await expect(a).resolves.toBe(7);
		await expect(cache.get("x", load)).resolves.toBe(7);
		expect(load).toHaveBeenCalledTimes(1);
	});

	it("limits concurrency and retires failed loads", async () => {
		const cache = new BoundedAsyncCache<string, string>({
			maxEntries: 4,
			maxConcurrency: 2,
		});
		const loads = [deferred<string>(), deferred<string>(), deferred<string>()];
		const load = vi.fn((key: string) => loads[Number(key)].promise);

		const requests = [0, 1, 2].map((key) =>
			cache.get(String(key), () => load(String(key))),
		);
		await Promise.resolve();
		expect(load).toHaveBeenCalledTimes(2);
		loads[0].reject(new Error("failed"));
		await expect(requests[0]).rejects.toThrow("failed");
		await vi.waitFor(() => expect(load).toHaveBeenCalledTimes(3));
		loads[1].resolve("one");
		loads[2].resolve("two");
		await expect(Promise.all(requests.slice(1))).resolves.toEqual([
			"one",
			"two",
		]);

		await expect(cache.get("0", () => Promise.resolve("retry"))).resolves.toBe(
			"retry",
		);
	});

	it("evicts completed values in LRU order", async () => {
		const cache = new BoundedAsyncCache<string, number>({
			maxEntries: 2,
			maxConcurrency: 1,
		});
		const load = vi.fn(async (key: string) => Number(key));

		await cache.get("1", () => load("1"));
		await cache.get("2", () => load("2"));
		await cache.get("1", () => load("1"));
		await cache.get("3", () => load("3"));
		await cache.get("2", () => load("2"));

		expect(load).toHaveBeenCalledTimes(4);
		expect(cache.size).toBe(2);
		expect(cache.inFlightSize).toBe(0);
	});
});
