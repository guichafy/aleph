import { randomUUID } from "node:crypto";
import type { AgentEvent } from "@/shared/agent-protocol";
import type { PersistBlock } from "../claude/streaming";

export type Fields = Record<string, unknown>;
export function fields(value: unknown): Fields {
	return value && typeof value === "object" && !Array.isArray(value)
		? (value as Fields)
		: {};
}

type ToolBlock = Extract<PersistBlock, { type: "tool_use" }>;
export interface AcpPermission {
	toolCallId: string;
	toolName: string;
	args: unknown;
}

function toolOutput(update: Fields) {
	const text = Array.isArray(update.content)
		? update.content
				.map((part) => {
					const content = fields(fields(part).content);
					return typeof content.text === "string" ? content.text : "";
				})
				.filter(Boolean)
				.join("\n")
		: "";
	if (text) return text;
	if (typeof update.rawOutput === "string") return update.rawOutput;
	return JSON.stringify(update.rawOutput ?? null) ?? "";
}

/** A turn owns both the live stream and its ordered history, including partial output on cancellation. */
export class AcpEvents {
	readonly blocks: PersistBlock[] = [];
	private readonly key = randomUUID();
	private stream?: {
		id: string;
		kind: "text" | "reasoning";
		text: string;
		start: number;
	};
	private readonly tools = new Map<string, ToolBlock>();
	constructor(private readonly emit: (event: AgentEvent) => void) {}

	update(update: Fields) {
		switch (update.sessionUpdate) {
			case "agent_thought_chunk":
			case "agent_message_chunk": {
				const content = fields(update.content);
				if (
					content.type !== "text" ||
					typeof content.text !== "string" ||
					!content.text
				)
					return;
				const kind =
					update.sessionUpdate === "agent_message_chunk" ? "text" : "reasoning";
				if (this.stream?.kind !== kind) {
					this.endStream();
					const id = `${this.key}:${this.blocks.length}`;
					this.stream = { id, kind, start: Date.now(), text: "" };
					this.emit({
						type: kind === "text" ? "text-start" : "reasoning-start",
						messageId: id,
						parentToolCallId: null,
					});
				}
				this.stream.text += content.text;
				this.emit({
					type: kind === "text" ? "text-delta" : "reasoning-delta",
					messageId: this.stream.id,
					delta: content.text,
				});
				break;
			}
			case "tool_call":
			case "tool_call_update": {
				const request = this.tool(update);
				if (!request) return;
				const block = this.tools.get(request.toolCallId);
				if (
					block &&
					(update.status === "completed" || update.status === "failed")
				) {
					this.endTool(block, toolOutput(update), update.status === "failed");
				}
			}
		}
	}

	// ACP permission and incremental tool updates can omit fields from the initial call.
	tool(call: Fields): AcpPermission | undefined {
		if (typeof call.toolCallId !== "string" || !call.toolCallId) return;
		const id = `${this.key}:${call.toolCallId}`;
		const existing = this.tools.get(id);
		if (existing && existing.status !== "running") return;
		const name =
			typeof call.title === "string" && call.title.trim()
				? call.title
				: existing?.name;
		if (!name) return;
		const input =
			call.rawInput ??
			existing?.input ??
			(call.locations ? { locations: call.locations } : {});
		if (
			!existing ||
			existing.name !== name ||
			JSON.stringify(existing.input) !== JSON.stringify(input)
		) {
			this.endStream();
			if (existing) {
				existing.name = name;
				existing.input = input;
			} else {
				const block: ToolBlock = {
					type: "tool_use",
					id,
					name,
					input,
					status: "running",
				};
				this.tools.set(id, block);
				this.blocks.push(block);
			}
			this.emit({
				type: "tool-call",
				toolCallId: id,
				toolName: name,
				args: input,
				parentToolCallId: null,
			});
		}
		return { toolCallId: id, toolName: name, args: input };
	}

	private endTool(tool: ToolBlock, content: string, isError: boolean) {
		this.endStream();
		tool.status = isError ? "error" : "done";
		this.blocks.push({
			type: "tool_result",
			toolUseId: tool.id,
			content,
			isError,
		});
		this.emit(
			isError
				? {
						type: "tool-error",
						toolCallId: tool.id,
						error: { message: content },
					}
				: { type: "tool-result", toolCallId: tool.id, result: content },
		);
	}

	private endStream() {
		if (!this.stream) return;
		const { id, kind, start, text } = this.stream;
		this.stream = undefined;
		if (kind === "text") {
			this.blocks.push({ type: "text", text });
			this.emit({ type: "text-end", messageId: id });
		} else {
			const durationMs = Date.now() - start;
			this.blocks.push({ type: "thinking", thinking: text, durationMs });
			this.emit({ type: "reasoning-end", messageId: id, durationMs });
		}
	}

	finish() {
		this.endStream();
		for (const tool of this.tools.values()) {
			if (tool.status === "running")
				this.endTool(tool, "Execução interrompida.", true);
		}
	}
}
