import type {
	AgentEvent,
	MessageContent,
	TokenUsage,
} from "@/shared/agent-protocol";
import type { PersistBlock } from "../claude/streaming";
import {
	AcpEvents,
	type AcpPermission,
	type Fields,
	fields,
} from "./acp-events";
import { AcpError, type AcpProcess, AcpTransport } from "./acp-transport";

export { AcpError, AcpSessionLostError } from "./acp-transport";

export interface AcpMcpServer {
	type: "http";
	name: string;
	url: string;
	headers: { name: string; value: string }[];
}
interface OpenOptions {
	sessionId?: string;
	cwd: string;
	model: string;
	mcpServers: AcpMcpServer[];
}
interface Hooks {
	emit: (event: AgentEvent) => void;
	approve: (request: AcpPermission) => Promise<boolean>;
}
interface AcpResult {
	reason: "completed" | "cancelled" | "error";
	usage: TokenUsage;
	blocks: PersistBlock[];
	error?: string;
}

const ASK_ERROR = "O Devin não confirmou o modo seguro (ask).";
const MCP_ERROR = "O Devin não confirmou os servidores MCP selecionados.";
const MODEL_ERROR = "O modelo selecionado não está disponível no Devin.";
const CANCELLED = { outcome: "cancelled" };

function config(response: Fields, id: string) {
	if (!Array.isArray(response.configOptions)) return {};
	return fields(response.configOptions.find((item) => fields(item).id === id));
}
function offered(option: Fields, value: string) {
	return (
		Array.isArray(option.options) &&
		option.options.some((item) => {
			const entry = fields(item);
			return (
				entry.value === value ||
				(Array.isArray(entry.options) &&
					entry.options.some((child) => fields(child).value === value))
			);
		})
	);
}
function tokens(value: unknown) {
	return typeof value === "number" && Number.isSafeInteger(value) && value > 0
		? value
		: 0;
}

export class AcpClient {
	private readonly rpc: AcpTransport;
	private caps?: Fields;
	private sessionId?: string;
	private selectedModel?: string;
	private turn?: { events: AcpEvents; approve: Hooks["approve"] };
	private cancelled = false;
	private cancelTimeout?: ReturnType<typeof setTimeout>;
	private readonly permissions = new Set<number | string>();
	private readonly expected = new Set<string>();
	private readonly connected = new Set<string>();
	private readonly secrets = new Set<string>();
	private mcpConnected?: () => void;
	private textTail = "";

	constructor(options: AcpProcess) {
		this.rpc = new AcpTransport(options, (msg) => this.receive(msg));
	}

	async initialize() {
		const result = await this.rpc.call("initialize", {
			protocolVersion: 1,
			clientCapabilities: {},
		});
		if (result.protocolVersion !== 1 || !result.agentCapabilities)
			throw new AcpError("O Devin não confirmou suporte ao ACP v1.");
		this.caps = fields(result.agentCapabilities);
	}

	// The global CLI catalog includes variants unavailable over ACP.
	// Inspect an empty session in a disposable profile, without persisting it.
	async listModels(cwd: string) {
		if (!this.caps || this.sessionId)
			throw new AcpError("Estado da conexão ACP inválido.");
		const result = await this.rpc.call("session/new", { cwd, mcpServers: [] });
		const { options } = config(result, "model");
		const models = new Map<string, { id: string; name: string }>();
		if (!Array.isArray(options)) return [];
		for (const option of options) {
			const group = fields(option);
			for (const entry of Array.isArray(group.options)
				? group.options
				: [group]) {
				const { value, name } = fields(entry);
				if (
					typeof value !== "string" ||
					!/^[a-z0-9._:/-]{1,160}$/i.test(value) ||
					typeof name !== "string" ||
					!name.trim() ||
					name.length > 160 ||
					models.has(value)
				)
					continue;
				models.set(value, { id: value, name });
			}
		}
		return [...models.values()];
	}
	async open({ sessionId, cwd, model, mcpServers }: OpenOptions) {
		if (!this.caps || this.sessionId)
			throw new AcpError("Estado da conexão ACP inválido.");
		if (sessionId && this.caps.loadSession !== true)
			throw new AcpError("O Devin não suporta retomar sessões.");
		if (mcpServers.length && fields(this.caps.mcpCapabilities).http !== true)
			throw new AcpError(MCP_ERROR);
		for (const server of mcpServers) {
			if (
				!/^[a-zA-Z0-9_-]+$/.test(server.name) ||
				this.expected.has(server.name)
			)
				throw new AcpError(MCP_ERROR);
			this.expected.add(server.name);
			for (const header of server.headers)
				this.secrets.add(header.value.replace(/^Bearer\s+/i, ""));
		}
		const persist =
			fields(this.caps._meta)["cognition.ai/persistOnCreate"] === true;
		const result = await this.rpc.call(
			sessionId ? "session/load" : "session/new",
			{
				cwd,
				mcpServers,
				sessionId,
				...(!sessionId && persist
					? { _meta: { "cognition.ai/persistOnCreate": true } }
					: {}),
			},
		);
		const id = sessionId ?? result.sessionId;
		if (
			typeof id !== "string" ||
			!id.trim() ||
			id.length > 256 ||
			this.privateData(id) ||
			(result.sessionId !== undefined && result.sessionId !== id)
		)
			throw new AcpError("Sessão inválida do Devin.");
		const set = (configId: string, value: string) =>
			this.rpc.call("session/set_config_option", {
				sessionId: id,
				configId,
				value,
			});
		if (!offered(config(result, "mode"), "ask")) throw new AcpError(ASK_ERROR);
		let confirmed = await set("mode", "ask");
		if (config(confirmed, "mode").currentValue !== "ask")
			throw new AcpError(ASK_ERROR);
		if (
			model !== "default" &&
			config(confirmed, "model").currentValue !== model
		) {
			if (!offered(config(confirmed, "model"), model))
				throw new AcpError(MODEL_ERROR);
			confirmed = await set("model", model);
			if (config(confirmed, "model").currentValue !== model)
				throw new AcpError(MODEL_ERROR);
			if (config(confirmed, "mode").currentValue !== "ask")
				throw new AcpError(ASK_ERROR);
		}
		this.selectedModel = model === "default" ? undefined : model;
		this.sessionId = id;
		await this.waitForMcp();
		return id;
	}

	private async waitForMcp() {
		const { signal } = this.rpc;
		signal.throwIfAborted();
		if (this.connected.size === this.expected.size) return;
		await new Promise<void>((resolve, reject) => {
			const done = () => {
				clearTimeout(timer);
				signal.removeEventListener("abort", done);
				this.mcpConnected = undefined;
				if (signal.aborted) reject(signal.reason);
				else resolve();
			};
			const timer = setTimeout(() => this.rpc.fail(MCP_ERROR), 15_000);
			this.mcpConnected = done;
			signal.addEventListener("abort", done, { once: true });
		});
	}

	async prompt(content: MessageContent, hooks: Hooks): Promise<AcpResult> {
		const events = new AcpEvents(hooks.emit);
		const result: AcpResult = {
			reason: "error",
			blocks: events.blocks,
			usage: { inputTokens: 0, outputTokens: 0 },
		};
		if (
			!this.sessionId ||
			this.turn ||
			this.cancelled ||
			this.connected.size !== this.expected.size
		)
			return { ...result, error: "Sessão do Devin indisponível." };
		const prompt =
			typeof content === "string" ? [{ type: "text", text: content }] : content;
		if (
			prompt.some((part) => part.type === "image") &&
			fields(this.caps?.promptCapabilities).image !== true
		)
			return { ...result, error: "Esta versão do Devin não aceita imagens." };
		this.turn = { events, approve: hooks.approve };
		try {
			const response = await this.rpc.call("session/prompt", {
				sessionId: this.sessionId,
				prompt,
			});
			const usage = fields(response.usage);
			result.usage = {
				inputTokens: tokens(usage.inputTokens),
				outputTokens: tokens(usage.outputTokens),
			};
			switch (response.stopReason) {
				case "cancelled":
					result.reason = "cancelled";
					break;
				case "end_turn":
					result.reason = "completed";
					break;
				default:
					result.error = "O Devin interrompeu a resposta.";
			}
		} catch (error) {
			result.error =
				error instanceof AcpError
					? error.message
					: "Falha ao conversar com o Devin.";
		} finally {
			clearTimeout(this.cancelTimeout);
			this.turn = undefined;
			this.cancelPermissions();
			events.finish();
		}
		if (this.cancelled) {
			result.reason = "cancelled";
			delete result.error;
		}
		return result;
	}

	private privateData(text: string) {
		for (const secret of this.secrets)
			if (secret && text.includes(secret)) return true;
		return false;
	}

	private receive({ method, id, params }: Fields) {
		const data = fields(params);
		const active =
			this.turn &&
			this.rpc.prompting &&
			!this.cancelled &&
			data.sessionId === this.sessionId;
		if (typeof id === "string" || typeof id === "number") {
			if (method !== "session/request_permission") {
				this.rpc.send({
					id,
					error: { code: -32601, message: "Method not found" },
				});
			} else if (!active || this.privateData(JSON.stringify(data))) {
				this.reply(id, CANCELLED);
			} else {
				void this.authorize(id, data);
			}
			return;
		}
		// Devin 3000.17.16 accepts session/new and session/load even when MCP
		// startup fails. Require the positive acknowledgement for each alias.
		if (
			method === "_cognition.ai/output" &&
			typeof data.channel === "string" &&
			data.channel.startsWith("MCP: ")
		) {
			const name = data.channel.slice(5);
			if (
				!this.expected.has(name) ||
				data.level === "error" ||
				(typeof data.message === "string" &&
					data.message.startsWith(`MCP server '${name}' connection failed`))
			) {
				this.rpc.fail(MCP_ERROR);
			} else if (
				data.message === `MCP server '${name}' connected successfully`
			) {
				this.connected.add(name);
				if (this.expected.size === this.connected.size) this.mcpConnected?.();
			}
			return;
		}
		if (
			method !== "session/update" ||
			!this.sessionId ||
			data.sessionId !== this.sessionId
		)
			return;
		const update = fields(data.update);
		if (
			(update.sessionUpdate === "current_mode_update" &&
				update.currentModeId !== "ask") ||
			(update.sessionUpdate === "config_option_update" &&
				config(update, "mode").currentValue !== "ask")
		) {
			this.rpc.fail(ASK_ERROR);
			return;
		}
		if (
			update.sessionUpdate === "config_option_update" &&
			this.selectedModel &&
			config(update, "model").currentValue !== this.selectedModel
		) {
			this.rpc.fail(MODEL_ERROR);
			return;
		}
		if (!active) return;
		if (this.privateData(JSON.stringify(update)))
			return this.rpc.fail("Conteúdo privado bloqueado.");
		// A bearer may span several message deltas. Do not emit the completing chunk.
		const text = fields(update.content).text;
		if (this.secrets.size && typeof text === "string") {
			const combined = this.textTail + text;
			if (this.privateData(combined))
				return this.rpc.fail("Conteúdo privado bloqueado.");
			this.textTail = combined.slice(
				-Math.max(...Array.from(this.secrets, (secret) => secret.length)),
			);
		}
		this.turn?.events.update(update);
	}

	private reply(id: string | number, outcome: Fields) {
		this.rpc.send({ id, result: { outcome } });
	}
	private async authorize(id: string | number, data: Fields) {
		if (!this.turn || this.permissions.has(id)) return;
		const options = Array.isArray(data.options) ? data.options.map(fields) : [];
		const once = (kind: string) => {
			const value = options.find((o) => o.kind === kind)?.optionId;
			return typeof value === "string" &&
				value &&
				options.filter((o) => o.optionId === value).length === 1
				? value
				: undefined;
		};
		const allow = once("allow_once");
		const deny = once("reject_once");
		const request = allow
			? this.turn.events.tool(fields(data.toolCall))
			: undefined;
		this.permissions.add(id);
		let selected = deny;
		try {
			if (request && (await this.turn.approve(request)) === true)
				selected = allow;
		} catch {
			// A failed gate never grants permission.
		}
		if (this.permissions.delete(id))
			this.reply(
				id,
				selected ? { outcome: "selected", optionId: selected } : CANCELLED,
			);
	}

	private cancelPermissions() {
		for (const id of this.permissions) this.reply(id, CANCELLED);
		this.permissions.clear();
	}

	cancel() {
		if (this.cancelled) return;
		this.cancelled = true;
		this.cancelPermissions();
		if (!this.rpc.prompting) {
			void this.close();
			return;
		}
		this.rpc.send({
			method: "session/cancel",
			params: { sessionId: this.sessionId },
		});
		this.cancelTimeout = setTimeout(() => void this.close(), 1000);
	}

	async close() {
		this.cancelPermissions();
		clearTimeout(this.cancelTimeout);
		await this.rpc.close();
	}
}
