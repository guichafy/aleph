import { describe, expect, it, vi } from "vitest";
import { KeyedPromiseQueue } from "./keyed-promise-queue";

describe("KeyedPromiseQueue", () => {
	it("serializes work per key and removes completed tails", async () => {
		const queue = new KeyedPromiseQueue();
		const order: number[] = [];
		let release!: () => void;
		const gate = new Promise<void>((resolve) => {
			release = resolve;
		});

		const first = queue.run("session", async () => {
			order.push(1);
			await gate;
		});
		const second = queue.run("session", async () => {
			order.push(2);
		});
		await Promise.resolve();
		expect(order).toEqual([1]);

		release();
		await Promise.all([first, second]);
		expect(order).toEqual([1, 2]);
		await vi.waitFor(() => expect(queue.size).toBe(0));
	});

	it("does not retain failed work", async () => {
		const queue = new KeyedPromiseQueue();
		await expect(
			queue.run("session", async () => {
				throw new Error("failed");
			}),
		).rejects.toThrow("failed");
		await vi.waitFor(() => expect(queue.size).toBe(0));
	});
});
