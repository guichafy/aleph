import { spawn } from "node:child_process";
import { type Fields, fields } from "./acp-events";

// Only local, sanitized diagnostics may cross into the session UI.
export class AcpError extends Error {}

export class AcpSessionLostError extends AcpError {
	constructor() {
		super("O Devin não encontrou esta sessão. Inicie uma nova conversa.");
	}
}

function responseError(error: Fields): AcpError {
	const kind = fields(error.data)["cognition.ai/errorKind"];
	if (error.code === -32016 || kind === "session_not_found")
		return new AcpSessionLostError();
	const description = [kind, error.message]
		.filter((value) => typeof value === "string")
		.join(" ")
		.toLowerCase()
		.replace(/[_-]/g, " ");
	if (/quota|credits?|billing|usage limit/.test(description))
		return new AcpError("Verifique a cota e os créditos da conta do Devin.");
	if (
		error.code === 429 ||
		/rate limit|too many requests|\b429\b/.test(description)
	)
		return new AcpError(
			"O Devin atingiu o limite de solicitações. Tente novamente em instantes.",
		);
	if (
		/network|connection|timed? ?out|dns|econn|unreachable|failed to connect/.test(
			description,
		)
	)
		return new AcpError(
			"Falha de rede ao contatar o Devin. Verifique a conexão e o proxy.",
		);
	if (
		error.code === 401 ||
		/auth(?:entication)? required|unauth|not authenticated|log(?:ged)? ?in|sign ?in|credentials|invalid (?:token|api key)|token expired|\b401\b/.test(
			description,
		)
	)
		return new AcpError(
			"Faça login no Devin e verifique a conexão nas preferências.",
		);
	return new AcpError("O Devin não concluiu a solicitação ACP.");
}

const MAX_FRAME = 8 * 1024 * 1024;
const DISCONNECTED = "A conexão com o Devin foi interrompida.";
export interface AcpProcess {
	cmd: string[];
	env: Record<string, string>;
	cwd: string;
}

/** Sequential client calls. Server requests have a separate id space and may interleave. */
export class AcpTransport {
	private readonly proc;
	private readonly exited: Promise<void>;
	private seq = 0;
	private pending?: {
		method: string;
		id: number;
		resolve: (value: Fields) => void;
		reject: (e: Error) => void;
		timeout: ReturnType<typeof setTimeout>;
	};
	private chunks: Buffer[] = [];
	private size = 0;
	private failure?: Error;
	private readonly controller = new AbortController();
	get signal() {
		return this.controller.signal;
	}
	private closing?: Promise<void>;

	constructor(
		{ cmd, env, cwd }: AcpProcess,
		private readonly receive: (message: Fields) => void,
	) {
		this.proc = spawn(cmd[0], cmd.slice(1), {
			cwd,
			env,
			detached: true,
			stdio: ["pipe", "pipe", "ignore"],
		});
		this.exited = new Promise<void>((resolve) =>
			this.proc.once("close", () => resolve()),
		);
		const fail = () => this.fail(DISCONNECTED);
		this.proc.once("error", fail);
		this.proc.once("exit", fail);
		this.proc.stdin.on("error", fail);
		this.proc.stdout.on("error", fail);
		this.proc.stdout.on("end", fail);
		this.proc.stdout.on("data", (chunk: Buffer) => {
			try {
				this.read(chunk);
			} catch {
				this.fail("Resposta ACP inválida do Devin.");
			}
		});
	}

	get prompting() {
		return this.pending?.method === "session/prompt";
	}

	private read(chunk: Buffer) {
		let offset = 0;
		while (!this.failure && offset < chunk.length) {
			const end = chunk.indexOf(10, offset);
			const slice = chunk.subarray(offset, end === -1 ? chunk.length : end);
			this.size += slice.length;
			if (this.size > MAX_FRAME)
				return this.fail("Resposta ACP do Devin muito grande.");
			this.chunks.push(slice);
			if (end === -1) return;
			const line = Buffer.concat(this.chunks).toString("utf8");
			offset = end + 1;
			this.size = 0;
			this.chunks = [];
			if (!line.trim()) continue;
			const msg = fields(JSON.parse(line));
			if (msg.jsonrpc !== "2.0")
				return this.fail("Resposta ACP inválida do Devin.");
			if (typeof msg.method === "string") {
				this.receive(msg);
				continue;
			}
			const pending = this.pending;
			if (!pending || msg.id !== pending.id) continue;
			clearTimeout(pending.timeout);
			this.pending = undefined;
			if (msg.error || !msg.result || typeof msg.result !== "object") {
				pending.reject(responseError(fields(msg.error)));
			} else pending.resolve(fields(msg.result));
		}
	}

	call(method: string, params: Fields) {
		return new Promise<Fields>((resolve, reject) => {
			if (this.failure) return reject(this.failure);
			if (this.pending)
				return reject(new AcpError("Já há uma solicitação ACP em andamento."));
			const id = ++this.seq;
			const timeout = setTimeout(
				() => this.fail("Tempo de resposta do Devin esgotado."),
				method === "session/prompt" ? 30 * 60_000 : 15_000,
			);
			this.pending = { id, method, resolve, reject, timeout };
			this.send({ id, method, params });
		});
	}

	send(body: Fields) {
		if (this.failure) return;
		const frame = JSON.stringify({ jsonrpc: "2.0", ...body });
		if (Buffer.byteLength(frame) > MAX_FRAME)
			return this.fail("Mensagem muito grande para o Devin.");
		this.proc.stdin.write(`${frame}\n`);
	}

	fail(message: string) {
		if (this.failure) return;
		this.failure = new AcpError(message);
		this.controller.abort(this.failure);
		if (this.pending) {
			clearTimeout(this.pending.timeout);
			this.pending.reject(this.failure);
			this.pending = undefined;
		}
		this.proc.stdin.end();
		this.closing = this.shutdown();
	}

	private async shutdown() {
		// Allow the CLI to flush its session, even on a cold resume immediately after new.
		let timer: ReturnType<typeof setTimeout> | undefined;
		await Promise.race([
			this.exited,
			new Promise<void>((resolve) => {
				timer = setTimeout(resolve, 500);
			}),
		]);
		clearTimeout(timer);
		if (this.proc.pid) {
			try {
				process.kill(-this.proc.pid, "SIGKILL");
			} catch {
				if (this.proc.exitCode === null) this.proc.kill("SIGKILL");
			}
		}
		this.proc.stdout.destroy();
		this.proc.stdin.destroy();
	}

	async close() {
		this.fail(DISCONNECTED);
		await this.closing;
	}
}
