import type { AgentEvent } from "@/shared/agent-protocol";

/**
 * Combines events that only append to the same stream. Interleaved events
 * remain untouched so their ordering and terminal transitions are preserved.
 */
export function mergeAgentEvent(
	previous: AgentEvent | undefined,
	next: AgentEvent,
): AgentEvent | null {
	if (previous?.type === "text-delta" && next.type === "text-delta") {
		return previous.messageId === next.messageId
			? { ...previous, delta: previous.delta + next.delta }
			: null;
	}
	if (previous?.type === "reasoning-delta" && next.type === "reasoning-delta") {
		return previous.messageId === next.messageId
			? { ...previous, delta: previous.delta + next.delta }
			: null;
	}
	if (
		previous?.type === "tool-input-delta" &&
		next.type === "tool-input-delta"
	) {
		return previous.toolCallId === next.toolCallId
			? { ...previous, argsDelta: previous.argsDelta + next.argsDelta }
			: null;
	}
	if (previous?.type === "tool-progress" && next.type === "tool-progress") {
		return previous.toolCallId === next.toolCallId ? next : null;
	}
	return null;
}
