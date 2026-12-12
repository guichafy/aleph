import { describe, expect, it } from "vitest";
import type { AgentEvent } from "@/shared/agent-protocol";
import { mergeAgentEvent } from "./agent-event-aggregation";

describe("mergeAgentEvent", () => {
	it("coalesces consecutive text deltas for the same message", () => {
		const previous: AgentEvent = {
			type: "text-delta",
			messageId: "message",
			delta: "hello",
		};
		const next: AgentEvent = {
			type: "text-delta",
			messageId: "message",
			delta: " world",
		};

		expect(mergeAgentEvent(previous, next)).toEqual({
			type: "text-delta",
			messageId: "message",
			delta: "hello world",
		});
	});

	it("does not merge across different streams or event types", () => {
		const text: AgentEvent = {
			type: "text-delta",
			messageId: "a",
			delta: "x",
		};
		expect(
			mergeAgentEvent(text, {
				type: "text-delta",
				messageId: "b",
				delta: "y",
			}),
		).toBeNull();
		expect(
			mergeAgentEvent(text, { type: "text-end", messageId: "a" }),
		).toBeNull();
	});

	it("keeps only the latest consecutive tool progress value", () => {
		expect(
			mergeAgentEvent(
				{ type: "tool-progress", toolCallId: "tool", elapsedSeconds: 1 },
				{ type: "tool-progress", toolCallId: "tool", elapsedSeconds: 2 },
			),
		).toEqual({
			type: "tool-progress",
			toolCallId: "tool",
			elapsedSeconds: 2,
		});
	});
});
