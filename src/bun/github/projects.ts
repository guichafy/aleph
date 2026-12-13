import {
	lstatSync,
	mkdirSync,
	readFileSync,
	realpathSync,
	renameSync,
	unlinkSync,
	writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import type {
	CloneState,
	PreparedProject,
	ProjectAction,
} from "../../shared/github-rpc";
import { alephDataDir } from "../paths";
import type {
	Connection,
	LocalRepo,
	ProjectDependencies,
	ProjectTarget,
} from "./contracts";
import { checkOrigin, cloneProject, openProject } from "./project-git";

interface RecordEntry extends LocalRepo {
	lastUsed: number;
}
interface Registry {
	items: RecordEntry[];
	parent?: string;
}
interface Ticket {
	repo: LocalRepo;
	kind: PreparedProject["kind"];
	generation: number;
	directory: string;
	previous?: string;
	offline: boolean;
}
interface Job {
	controller: AbortController;
	authenticated: boolean;
	finished: Promise<void>;
}

const changed = "A seleção mudou. Selecione o repositório novamente.";
const occupied =
	"O destino já existe ou está indisponível. Escolha outra pasta.";
const missing =
	"A pasta mudou ou está indisponível. Localize o clone ou desvincule o projeto.";
const busy = "Já há uma clonagem em andamento.";

function validName(name: string) {
	return (
		typeof name === "string" &&
		/^[a-z0-9][a-z0-9_-]{0,38}\/(?!\.{1,2}$|\.git$)[a-z0-9._-]{1,100}$/i.test(
			name,
		)
	);
}
function directory(path: string): string {
	try {
		const stat = lstatSync(path, { bigint: true });
		if (stat.isDirectory() && realpathSync(path) === path)
			return `${stat.dev}:${stat.ino}`;
	} catch {}
	throw new Error(missing);
}

function registryPath() {
	return join(alephDataDir(), "github-projects.json");
}
function read(): Registry {
	try {
		const data: Registry = JSON.parse(readFileSync(registryPath(), "utf8"));
		if (
			Array.isArray(data.items) &&
			data.items.every(
				(item) =>
					typeof item.id === "string" &&
					validName(item.fullName) &&
					isAbsolute(item.path) &&
					Number.isFinite(item.lastUsed),
			)
		)
			return data;
	} catch (error) {
		if ((error as NodeJS.ErrnoException).code === "ENOENT")
			return { items: [] };
	}
	throw new Error("Não foi possível ler os projetos locais.");
}

// Keep each read/modify/rename synchronous so account changes and other actions
// cannot interleave with the final check and publication of this small index.
function write(index: Registry) {
	const file = registryPath();
	const temporary = `${file}.${crypto.randomUUID()}.tmp`;
	try {
		mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
		writeFileSync(temporary, JSON.stringify(index), {
			mode: 0o600,
			flag: "wx",
		});
		try {
			renameSync(temporary, file);
		} catch (error) {
			unlinkSync(temporary);
			throw error;
		}
	} catch {
		throw new Error("Não foi possível salvar os projetos locais.");
	}
}
function current(repo: ProjectTarget) {
	const index = read();
	const stored = index.items.find((item) => item.id === repo.id);
	if (
		stored?.path !== repo.path ||
		(stored && stored.fullName.toLowerCase() !== repo.fullName.toLowerCase())
	)
		throw new Error(changed);
	return index;
}
function save(repo: LocalRepo, previous?: string) {
	const index = current({ ...repo, path: previous });
	index.items = index.items.filter(
		(item) => item.id !== repo.id && item.path !== repo.path,
	);
	index.items.unshift({ ...repo, lastUsed: Date.now() });
	index.parent = dirname(repo.path);
	write(index);
}

export class Projects {
	private version = 0;
	private pending?: { id: string; ticket: Ticket };
	private state: CloneState | null = null;
	private job?: Job;
	private closed = false;

	constructor(private deps: ProjectDependencies) {}
	async list(): Promise<LocalRepo[]> {
		return read().items.map(({ id, fullName, path }) => ({
			id,
			fullName,
			path,
		}));
	}
	private check(version: number) {
		if (this.closed || version !== this.version) throw new Error(changed);
	}
	async act(
		target: ProjectTarget,
		action: ProjectAction,
		generation: number,
	): Promise<PreparedProject | null> {
		const version = this.version;
		this.check(version);
		if (!validName(target.fullName) || !target.id) throw new Error(changed);
		const index = current(target);
		if (action === "open" || action === "finder" || action === "unlink") {
			if (!target.path) throw new Error(changed);
			if (action === "unlink") {
				index.items = index.items.filter((item) => item.id !== target.id);
				write(index);
				return null;
			}
			const repo = { ...target, path: target.path };
			const before = directory(repo.path);
			await checkOrigin(repo);
			this.check(version);
			current(target);
			if (directory(repo.path) !== before) throw new Error(missing);
			await openProject(repo.path, action);
			this.check(version);
			if (action === "open") save(repo, repo.path);
			return null;
		}
		if (action !== "clone" && action !== "link") throw new Error(changed);
		if (action === "clone" && this.job) throw new Error(busy);
		this.pending = undefined;
		let start = homedir();
		if (index.parent) {
			try {
				directory(index.parent);
				start = index.parent;
			} catch {}
		}
		const selected = await this.deps.choose(start);
		this.check(version);
		if (!selected) return null;
		const parent = directory(selected);
		let kind = action;
		const { fullName, id } = target;
		const path =
			kind === "clone" ? join(selected, fullName.split("/")[1]) : selected;
		const repo = { fullName, id, path };
		if (kind === "clone" && lstatSync(path, { throwIfNoEntry: false })) {
			try {
				directory(path);
				await checkOrigin(repo);
				kind = "link";
			} catch {
				throw new Error(occupied);
			}
		} else if (kind === "link") await checkOrigin(repo);
		this.check(version);
		current(target);
		const ticket = crypto.randomUUID();
		this.pending = {
			id: ticket,
			ticket: {
				repo,
				kind,
				generation,
				directory: kind === "link" ? directory(path) : parent,
				previous: target.path,
				offline: action === "link" && !!target.path,
			},
		};
		return {
			ticket,
			path,
			kind,
			replaces: target.path === path ? undefined : target.path,
		};
	}

	async confirm(id: string): Promise<CloneState | null> {
		if (!this.pending || id !== this.pending.id) throw new Error(changed);
		const ticket = this.pending.ticket;
		this.pending = undefined;
		const { repo, kind, previous } = ticket;
		const version = this.version;
		const connection = ticket.offline ? null : await this.deps.connection();
		this.check(version);
		if (connection) {
			if (
				connection.generation !== ticket.generation ||
				(connection.mode !== "public" && !connection.token)
			)
				throw new Error(changed);
			await this.deps.verifyRemote(connection, {
				id: repo.id,
				fullName: repo.fullName,
			});
			this.check(version);
		}
		if (kind === "link") {
			if (directory(repo.path) !== ticket.directory) throw new Error(missing);
			await checkOrigin(repo);
			this.check(version);
			if (directory(repo.path) !== ticket.directory) throw new Error(missing);
			save(repo, previous);
			return null;
		}
		if (!connection) throw new Error(changed);
		if (this.job) throw new Error(busy);
		current({ ...repo, path: previous });
		if (directory(dirname(repo.path)) !== ticket.directory)
			throw new Error(missing);
		try {
			mkdirSync(repo.path, { mode: 0o700 });
		} catch {
			throw new Error(occupied);
		}
		const root = directory(repo.path);
		this.state = {
			id: crypto.randomUUID(),
			path: repo.path,
			state: "running",
			message: "Clonando…",
		};
		const controller = new AbortController();
		this.job = {
			controller,
			authenticated: connection.mode !== "public",
			finished: this.run(ticket, root, connection, controller.signal),
		};
		return this.state;
	}

	private async run(
		ticket: Ticket,
		root: string,
		connection: Connection,
		signal: AbortSignal,
	) {
		const { repo } = ticket;
		const state = this.state!;
		let message = "Falha ao clonar. Confira a rede e o acesso ao repositório.";
		try {
			const authenticated = connection.mode !== "public";
			await cloneProject(
				repo,
				authenticated ? connection.token : null,
				signal,
				(percent) => {
					state.message = `Recebendo objetos · ${percent}%`;
				},
			);
			signal.throwIfAborted();
			if (authenticated) {
				message =
					"Não foi possível confirmar a conta. Vincule a pasta manualmente.";
				const latest = await this.deps.connection();
				signal.throwIfAborted();
				if (
					latest.generation !== ticket.generation ||
					latest.token !== connection.token ||
					latest.mode !== connection.mode ||
					latest.login !== connection.login
				)
					throw new Error();
			}
			message =
				"Não foi possível confirmar o repositório no GitHub. Vincule a pasta manualmente.";
			await this.deps.verifyRemote(connection, {
				id: repo.id,
				fullName: repo.fullName,
			});
			signal.throwIfAborted();
			message = "Não foi possível validar a pasta clonada.";
			if (directory(repo.path) !== root) throw new Error();
			await checkOrigin(repo);
			signal.throwIfAborted();
			message = "Não foi possível vincular o clone.";
			if (directory(repo.path) !== root) throw new Error();
			save(repo, ticket.previous);
			state.state = "done";
			state.message = "Clonagem concluída.";
		} catch {
			state.state = "error";
			state.message = `${signal.aborted ? "Clonagem cancelada." : message} Pode haver arquivos na pasta de destino.`;
		} finally {
			this.job = undefined;
		}
	}
	status(cancel?: string): CloneState | null {
		if (cancel && cancel === this.state?.id) this.job?.controller.abort();
		return this.state;
	}
	invalidate() {
		this.version++;
		this.pending = undefined;
		if (this.job?.authenticated) this.job.controller.abort();
	}
	async shutdown() {
		this.closed = true;
		this.invalidate();
		this.job?.controller.abort();
		await this.job?.finished;
	}
}
