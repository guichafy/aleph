import { realpath } from "node:fs/promises";
import { join } from "node:path";
import type { AgentEvent, MessageContent } from "@/shared/agent-protocol";
import type { McpSnapshot } from "@/shared/mcp";
import type { PermissionGate } from "../claude/permission-gate";
import type { StoredMessageV2 } from "../claude/session-manager";
import { type PreparedSessionMcp, prepareSessionMcp } from "../mcp/runtime";
import { alephDataDir } from "../paths";
import { AcpClient, AcpError, AcpSessionLostError } from "./acp";
import { devinCommand } from "./profile";

interface Options {
	id: string;
	projectId: string;
	projectPath: string;
	sdkSessionId: string;
	model: string;
	snapshot: McpSnapshot;
	gate: PermissionGate;
	emit(event: AgentEvent): void;
	persist(message: StoredMessageV2): Promise<void>;
	saveId(id: string): Promise<void>;
}

// A fresh process per turn keeps proxy changes live and limits the lifetime
// of both the gateway bearer and any subprocesses spawned by the CLI.
export class DevinSessionRuntime {
	private client?: AcpClient;
	private running?: Promise<void>;
	private cancelled = false;
	private prompting = false;
	constructor(private readonly options: Options) {}
	get sessionId() {
		return this.options.id;
	}
	get busy() {
		return !!this.running;
	}
	setModel(model: string) {
		this.options.model = model;
	}

	start(text: MessageContent, model = this.options.model) {
		if (this.busy) throw Error("Aguarde o Devin terminar a resposta.");
		this.cancelled = false;
		this.running = this.turn(text, model).finally(() => {
			this.running = undefined;
		});
	}

	stop() {
		if (!this.busy || this.cancelled) return false;
		this.cancelled = true;
		this.options.gate.cancelAll("Interrompido", this.sessionId);
		if (this.prompting) this.client?.cancel();
		else void this.client?.close();
		return true;
	}
	async close() {
		this.stop();
		await this.running;
	}

	private async workspace() {
		const { projectId, projectPath } = this.options;
		const base = await realpath(alephDataDir());
		const expected = join(base, "projects", projectId);
		if (
			!/^[a-z0-9-]+-[a-f0-9]{6}$/.test(projectId) ||
			projectPath !== join(alephDataDir(), "projects", projectId) ||
			(await realpath(projectPath)) !== expected
		)
			throw Error("Pasta do Devin inválida.");
		return expected;
	}

	private async approve({
		toolCallId,
		toolName,
		args,
	}: {
		toolCallId: string;
		toolName: string;
		args: unknown;
	}) {
		if (this.cancelled || !this.prompting) return false;
		const input =
			args && typeof args === "object" && !Array.isArray(args)
				? (args as Record<string, unknown>)
				: { value: args };
		const { permissionId, promise } = this.options.gate.request({
			sessionId: this.sessionId,
			toolCallId,
			toolName,
			args: input,
			onceOnly: true,
		});
		this.options.emit({
			type: "tool-permission-request",
			permissionId,
			toolCallId,
			toolName,
			args: input,
			decisionReason: `projects/${this.options.projectId}`,
		});
		return (await promise).behavior === "allow" && !this.cancelled;
	}

	private async turn(text: MessageContent, model: string) {
		const { emit, id, gate, snapshot } = this.options;
		const start = Date.now();
		let gateway: PreparedSessionMcp | undefined;
		let reason = "error";
		let usage = { inputTokens: 0, outputTokens: 0 };
		let failure: string | undefined;
		let code: string | undefined;
		let stage = "preparar a pasta";
		try {
			emit({ type: "session-state-change", sessionId: id, state: "running" });
			const cwd = await this.workspace();
			if (this.cancelled) return;
			stage = "preparar os servidores MCP";
			gateway = await prepareSessionMcp(id, cwd, snapshot, "devin");
			if (this.cancelled) return;
			stage = "iniciar o CLI no perfil protegido";
			const command = await devinCommand(id, cwd);
			try {
				if (this.cancelled) return;
				this.client = new AcpClient({
					cmd: command.cmd,
					env: command.env,
					cwd,
				});
				await this.client.initialize();
				if (this.cancelled) return;
				stage = "confirmar o modo seguro, o modelo e os servidores MCP";
				const previous = this.options.sdkSessionId;
				const sdkId = await this.client.open({
					cwd,
					model,
					sessionId: previous || undefined,
					mcpServers: gateway.devinServers ?? [],
				});
				if (previous && sdkId !== previous) throw new AcpSessionLostError();
				if (!previous) {
					stage = "salvar a sessão";
					await this.options.saveId(sdkId);
					this.options.sdkSessionId = sdkId;
				}
			} finally {
				await command.cleanup();
			}
			if (this.cancelled) return;
			stage = "receber a resposta";
			this.prompting = true;
			const result = await this.client.prompt(text, {
				emit: (e) => {
					if (!this.cancelled) emit(e);
				},
				approve: (r) => this.approve(r),
			});
			this.prompting = false;
			usage = result.usage;
			if (result.blocks.length) {
				stage = "salvar o histórico";
				await this.options.persist({
					version: 2,
					role: "assistant",
					blocks: result.blocks,
					timestamp: new Date().toISOString(),
					tokenUsage: { input: usage.inputTokens, output: usage.outputTokens },
					durationMs: Date.now() - start,
				});
			}
			reason = result.reason;
			if (reason === "error")
				failure = result.error ?? "O Devin não concluiu a resposta.";
		} catch (error) {
			if (error instanceof AcpSessionLostError) code = "devin-session-lost";
			failure =
				error instanceof AcpError
					? error.message
					: "Falha ao " +
						stage +
						" do Devin. Verifique a conexão nas preferências.";
		} finally {
			this.prompting = false;
			gate.cancelAll("Turno encerrado", id);
			await Promise.allSettled([this.client?.close(), gateway?.dispose()]);
			this.client = undefined;
			if (this.cancelled) reason = "cancelled";
			else if (failure)
				emit({
					type: "error",
					error: { message: failure, code, recoverable: true },
				});
			emit({ type: "finish", reason, usage, durationMs: Date.now() - start });
			emit({ type: "session-state-change", sessionId: id, state: "idle" });
		}
	}
}
