import { createHmac, randomUUID } from "node:crypto";
import { homedir } from "node:os";
import { basename } from "node:path";
import type { GitHubRequests, RepoRow } from "../../shared/github-rpc";
import { loadSettings } from "../settings";
import {
	cachedInfo,
	catalogChoices,
	catalogPreview,
	catalogReadmeImage,
	clearCatalog,
	searchCatalog,
	verifyRemote,
} from "./catalog";
import {
	changeConnection,
	connectionStatus,
	getConnection,
	onConnectionChange,
	verifyConnection,
} from "./connection";
import type {
	ProjectDependencies,
	ProjectTarget,
	RemoteRepo,
} from "./contracts";
import { Projects } from "./projects";
import { invalidateAll } from "./search-cache";

let picker: ProjectDependencies["choose"] | undefined;
export function setProjectPicker(choose: ProjectDependencies["choose"]) {
	picker = choose;
}
async function chooseDirectory(start: string) {
	if (!picker) throw new Error("Seletor de pastas indisponível.");
	const { github } = await loadSettings();
	// The preference only seeds the native picker. The user still chooses and confirms every clone.
	return picker(github.repositories?.directory ?? start);
}
const projects = new Projects({
	connection: verifyConnection,
	verifyRemote,
	choose: chooseDirectory,
});
export function shutdownProjects() {
	return projects.shutdown();
}
const salt = randomUUID();
const targets = new Map<
	string,
	{ target: ProjectTarget; generation: number; remote: boolean }
>();
export function invalidateGithub() {
	invalidateAll();
	clearCatalog();
	targets.clear();
}
onConnectionChange(() => {
	invalidateGithub();
	projects.invalidate();
});
const stale = "A conta ou o resultado mudou. Atualize a busca.";
async function check(generation: number) {
	const c = await getConnection();
	if (c.generation !== generation) throw new Error(stale);
	return c;
}
function requireAccount(token: string | null) {
	if (!token) throw new Error("Conecte uma conta do GitHub e tente novamente.");
}
function ensure(ok: boolean) {
	if (!ok) throw new Error("Pedido inválido para o GitHub.");
}
function lookup(ref: string) {
	const issued = targets.get(ref);
	if (!issued) throw new Error(stale);
	return issued;
}
function checkCursor(cursor?: string) {
	ensure(
		cursor === undefined ||
			(typeof cursor === "string" && cursor.length <= 1024),
	);
}
function summary({ id: _id, ...info }: RemoteRepo) {
	return info;
}

type Handlers = {
	[K in keyof GitHubRequests]: (
		params: GitHubRequests[K]["params"],
	) => Promise<GitHubRequests[K]["response"]>;
};
export const githubHandlers: Handlers = {
	githubChooseDirectory: () => chooseDirectory(homedir()),
	async githubConnection({ action }) {
		if (action === undefined) return connectionStatus();
		ensure(["public", "gh", "token", "login", "install"].includes(action));
		return changeConnection(action);
	},
	async githubRepositories({ generation, scope, query, cursor }) {
		const c = await check(generation);
		ensure(
			["local", "all", "stars", "org", "list"].includes(scope?.kind) &&
				typeof query === "string" &&
				query.length <= 1024,
		);
		if (scope.kind === "org" || scope.kind === "list")
			ensure(
				typeof scope.value === "string" &&
					scope.value.length > 0 &&
					scope.value.length <= 512,
			);
		checkCursor(cursor);
		if (scope.kind === "list" || scope.kind === "stars")
			requireAccount(c.token);
		const localOnly = scope.kind === "local";
		const recents = scope.kind === "all" && !query.trim();
		const locals = await projects.list();
		const paths = new Map(locals.map((l) => [l.id, l.path]));
		const rows: RepoRow[] = [];
		const remote =
			localOnly || (recents && !c.token)
				? { items: [], cursor: undefined }
				: await searchCatalog(c, { scope, query, cursor });
		await check(generation);
		const byId = new Map(remote.items.map((r) => [r.id, r]));
		function issue(target: ProjectTarget, repo?: RemoteRepo) {
			const ref = randomUUID();
			targets.set(ref, { generation, target, remote: !!repo });
			const { id, path } = target;
			const name = repo?.fullName ?? basename(path ?? "");
			const rowId = createHmac("sha256", salt).update(id).digest("hex");
			const info = repo ? summary(repo) : undefined;
			rows.push({ id: rowId, ref, name, path, info });
		}
		if (localOnly || (recents && !cursor)) {
			const q = query.trim().toLowerCase();
			for (const local of locals) {
				const info =
					byId.get(local.id) ?? (c.token ? cachedInfo(c, local) : undefined);
				if (
					local.path.toLowerCase().includes(q) ||
					info?.fullName.toLowerCase().includes(q)
				)
					issue(local, info ? { ...info, id: local.id } : undefined);
			}
		}
		for (const repo of remote.items) {
			if (recents && !cursor && paths.has(repo.id)) continue;
			issue(
				{ id: repo.id, fullName: repo.fullName, path: paths.get(repo.id) },
				repo,
			);
		}
		// Refs only authorize operations on a backend-issued result in this connection.
		while (targets.size > 5000) {
			const first = targets.keys().next();
			if (first.done) break;
			targets.delete(first.value);
		}
		return { items: rows, cursor: remote.cursor };
	},
	async githubChoices({ generation, kind, cursor }) {
		ensure(kind === "org" || kind === "list");
		checkCursor(cursor);
		const c = await check(generation);
		requireAccount(c.token);
		const result = await catalogChoices(c, { kind, cursor });
		await check(generation);
		return result;
	},
	async githubPreview({ ref }) {
		const { target, generation, remote } = lookup(ref);
		const c = await check(generation);
		if (!remote && !c.token) return { readme: "" };
		const preview = await catalogPreview(c, target);
		await check(generation);
		return preview;
	},
	async githubReadmeImage({ ref, path }) {
		const { target, generation } = lookup(ref);
		const c = await check(generation);
		const image = await catalogReadmeImage(c, target, path);
		await check(generation);
		return image;
	},
	async githubProject({ ref, action }) {
		const { target, generation, remote } = lookup(ref);
		await check(generation);
		ensure(["clone", "link", "open", "finder", "unlink"].includes(action));
		if (action === "clone") ensure(remote && !target.path);
		if (action !== "link" && action !== "clone") ensure(!!target.path);
		return projects.act(target, action, generation);
	},
	async githubConfirmProject({ ticket }) {
		ensure(typeof ticket === "string");
		return projects.confirm(ticket);
	},
	async githubCloneState({ cancel }) {
		ensure(cancel === undefined || typeof cancel === "string");
		return projects.status(cancel);
	},
};
