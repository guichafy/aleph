import type {
	Page,
	RepoChoice,
	RepoChoices,
	RepoPreview,
	RepoSearch,
	RepositoryInfo,
} from "../../shared/github-rpc";
import { fetchWithProxy } from "../net/proxy";
import type { Connection, ProjectTarget, RemoteRepo } from "./contracts";

const pageSize = 50;
const rateLimit =
	"Limite de requisições do GitHub atingido. Tente novamente mais tarde.";
const listDenied = "Não foi possível acessar a lista de Stars desta conta.";
const networkError =
	"Falha de rede ao consultar o GitHub. Verifique sua conexão.";
const badResponse = "Resposta inesperada do GitHub. Tente de novo.";
const loginPattern = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
const repositoryPattern =
	/^[a-z0-9][a-z0-9_-]{0,38}\/(?!\.{1,2}$|\.git$)[a-z0-9._-]{1,100}$/i;
const key = (c: Connection, ...parts: unknown[]) =>
	JSON.stringify([c.mode, c.login, c.generation, ...parts]);

class Cache<T> {
	private entries = new Map<string, { value: T; expires: number }>();
	constructor(private limit: number) {}
	get(k: string): T | undefined {
		const entry = this.entries.get(k);
		if (entry && entry.expires > Date.now()) return entry.value;
	}
	put(k: string, value: T) {
		this.entries.delete(k);
		this.entries.set(k, { value, expires: Date.now() + 60000 });
		if (this.entries.size > this.limit)
			this.entries.delete(this.entries.keys().next().value!);
		return value;
	}
	async load(k: string, fetchValue: () => Promise<T>): Promise<T> {
		return this.get(k) ?? this.put(k, await fetchValue());
	}
}

function newCatalog() {
	return {
		controller: new AbortController(),
		preview: new AbortController(),
		privatePreviewKey: "",
		imageRequests: 0,
		pages: new Cache<Page<RemoteRepo>>(48),
		choices: new Cache<Page<RepoChoice>>(12),
		metadata: new Cache<RepositoryInfo>(500),
		readmes: new Cache<RepoPreview>(48),
	};
}

let catalog = newCatalog();
export function clearCatalog(): void {
	catalog.controller.abort();
	catalog.preview.abort();
	// Old requests retain only their own cache objects.
	catalog = newCatalog();
}

async function request(
	c: Connection,
	path: string,
	{
		body,
		raw,
		signal = catalog.controller.signal,
	}: { body?: string; raw?: boolean; signal?: AbortSignal } = {},
) {
	const headers: Record<string, string> = {
		"User-Agent": "Aleph",
		Accept: raw
			? "application/vnd.github.raw+json"
			: "application/vnd.github+json",
	};
	if (c.token) headers.Authorization = `Bearer ${c.token}`;
	if (body) headers["Content-Type"] = "application/json";
	let res: Response;
	try {
		res = await fetchWithProxy(`https://api.github.com${path}`, {
			method: body ? "POST" : "GET",
			cache: "no-store",
			headers,
			body,
			redirect: "error",
			signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
		});
	} catch {
		throw new Error(networkError);
	}
	if (res.ok) return res;
	if (res.status === 401)
		throw new Error(
			"Credencial do GitHub inválida ou expirada. Reconecte sua conta.",
		);
	if (
		res.status === 429 ||
		(res.status === 403 &&
			(res.headers.get("x-ratelimit-remaining") === "0" ||
				res.headers.has("retry-after") ||
				/rate limit/i.test(await res.text().catch(() => ""))))
	)
		throw new Error(rateLimit);
	if (res.status === 403 || res.status === 404)
		throw new Error(
			"Sem permissão ou recurso não encontrado. Confira o acesso da conta e da organização.",
		);
	if (res.status === 422)
		throw new Error("Busca inválida. Confira os termos e qualificadores.");
	throw new Error("GitHub indisponível. Tente novamente mais tarde.");
}

async function json<T>(response: Response): Promise<T> {
	try {
		return (await response.json()) as T;
	} catch {
		throw new Error(badResponse);
	}
}

interface RestRepo {
	node_id: string;
	full_name: string;
	description: string | null;
	stargazers_count: number;
	private: boolean;
	language: string | null;
	default_branch: string | null;
	updated_at: string;
}

function fromRest(r: RestRepo): RemoteRepo {
	return {
		id: r.node_id,
		fullName: r.full_name,
		description: r.description ?? "",
		stars: r.stargazers_count,
		private: r.private,
		language: r.language ?? "",
		branch: r.default_branch ?? "",
		updatedAt: r.updated_at,
	};
}

async function restPage<T, U>(
	c: Connection,
	path: string,
	cursor: string | undefined,
	map: (item: T) => U,
) {
	if (cursor !== undefined && !/^[1-9]\d{0,6}$/.test(cursor))
		throw new Error("Página inválida.");
	const page = Number(cursor ?? 1);
	const res = await request(
		c,
		`${path}${path.includes("?") ? "&" : "?"}per_page=${pageSize}&page=${page}`,
	);
	const data = await json<T[] | { items: T[] }>(res);
	const items = Array.isArray(data) ? data : data?.items;
	if (!Array.isArray(items)) throw new Error(badResponse);
	// Only read the relation. Never forward credentials to a Link URL.
	const next = /rel="next"/.test(res.headers.get("link") ?? "");
	return { items: items.map(map), cursor: next ? String(page + 1) : undefined };
}

interface GraphPage<T> {
	nodes: (T | null)[];
	pageInfo: { hasNextPage: boolean; endCursor: string | null };
}

interface GraphRepo {
	id: string;
	nameWithOwner: string;
	description: string | null;
	stargazerCount: number;
	isPrivate: boolean;
	primaryLanguage: { name: string } | null;
	defaultBranchRef: { name: string } | null;
	updatedAt: string;
}

const pageInfo = "pageInfo { hasNextPage endCursor }";
const fields = `id nameWithOwner description stargazerCount isPrivate updatedAt
 primaryLanguage { name } defaultBranchRef { name }`;
const listsQuery = `query($after: String) {
 viewer { lists(first: ${pageSize}, after: $after) { ${pageInfo} nodes { id name } } }
}`;
const starsQuery = `query($after: String) {
 viewer { starredRepositories(first: ${pageSize}, after: $after,
 orderBy: {field: STARRED_AT, direction: DESC}) { ${pageInfo} nodes { ${fields} } } }
}`;
const listQuery = `query($id: ID!, $after: String) {
 node(id: $id) { ... on UserList {
 user { login }
 items(first: ${pageSize}, after: $after) { ${pageInfo} nodes { ... on Repository { ${fields} } } }
 } }
}`;

interface GraphData {
	viewer?: {
		lists?: GraphPage<{ id: string; name: string }>;
		starredRepositories?: GraphPage<GraphRepo>;
	};
	node?: { user: { login: string }; items: GraphPage<GraphRepo> } | null;
}

async function graph(
	c: Connection,
	query: string,
	after?: string,
	id?: string,
) {
	if (!c.token) throw new Error("Conecte sua conta do GitHub.");
	const res = await request(c, "/graphql", {
		body: JSON.stringify({ query, variables: { after, id } }),
	});
	const { data, errors } = await json<{
		data?: GraphData;
		errors?: { type: string }[];
	}>(res);
	if (errors?.some((e) => e.type === "RATE_LIMITED"))
		throw new Error(rateLimit);
	if (!data || errors?.length)
		throw new Error(
			query === starsQuery
				? "Não foi possível carregar Stars. Verifique as permissões da conta."
				: listDenied,
		);
	return data;
}

function graphPage<T, U>(
	page: GraphPage<T> | undefined,
	map: (node: T) => U,
): Page<U> {
	if (!page?.nodes || !page.pageInfo) throw new Error(badResponse);
	const { hasNextPage, endCursor } = page.pageInfo;
	if (hasNextPage && !endCursor) throw new Error(badResponse);
	return {
		items: page.nodes.flatMap((r) => (r ? [map(r)] : [])),
		cursor: hasNextPage ? (endCursor ?? undefined) : undefined,
	};
}

export async function catalogChoices(
	c: Connection,
	{ kind, cursor }: RepoChoices,
): Promise<Page<RepoChoice>> {
	if (!c.token && kind === "org") return { items: [] };
	return catalog.choices.load(key(c, kind, cursor), async () => {
		if (kind === "org")
			return restPage(
				c,
				"/user/orgs",
				cursor,
				({ login }: { login: string }) => ({ label: login, value: login }),
			);
		const data = await graph(c, listsQuery, cursor);
		return graphPage(data.viewer?.lists, (r) => ({
			value: r.id,
			label: r.name,
		}));
	});
}

async function favorites(c: Connection, cursor?: string, id?: string) {
	const data = await graph(
		c,
		id === undefined ? starsQuery : listQuery,
		cursor,
		id,
	);
	if (
		id !== undefined &&
		(!c.login || data.node?.user?.login.toLowerCase() !== c.login.toLowerCase())
	)
		throw new Error(listDenied);
	return graphPage(
		id === undefined ? data.viewer?.starredRepositories : data.node?.items,
		(r) => ({
			id: r.id,
			fullName: r.nameWithOwner,
			description: r.description ?? "",
			language: r.primaryLanguage?.name ?? "",
			stars: r.stargazerCount,
			private: r.isPrivate,
			branch: r.defaultBranchRef?.name ?? "",
			updatedAt: r.updatedAt,
		}),
	);
}

const metaKey = (c: Connection, r: ProjectTarget) =>
	key(c, r.id, r.fullName.toLowerCase());

export function cachedInfo(
	c: Connection,
	target: ProjectTarget,
): RepositoryInfo | undefined {
	return catalog.metadata.get(metaKey(c, target));
}

async function remoteInfo(
	c: Connection,
	target: ProjectTarget,
	signal: AbortSignal,
): Promise<RepositoryInfo> {
	if (!target.id || !repositoryPattern.test(target.fullName))
		throw new Error("Repositório inválido.");
	const response = await request(c, `/repos/${target.fullName}`, { signal });
	const { id, ...details } = fromRest(await json<RestRepo>(response));
	if (signal.aborted) throw new Error("A seleção mudou.");
	if (
		id !== target.id ||
		details.fullName?.toLowerCase() !== target.fullName.toLowerCase()
	)
		throw new Error("O repositório mudou. Atualize a busca.");
	return details;
}

// Clone checks always hit GitHub, independently of preview navigation.
export async function verifyRemote(
	c: Connection,
	target: ProjectTarget,
): Promise<void> {
	await remoteInfo(
		c,
		target,
		c.token ? catalog.controller.signal : new AbortController().signal,
	);
}

export async function searchCatalog(
	c: Connection,
	{ scope, query, cursor }: RepoSearch,
): Promise<Page<RemoteRepo>> {
	query = query.trim();
	if (scope.kind === "local" || (scope.kind === "all" && !query && !c.token))
		return { items: [] };
	const org = scope.kind === "org" ? scope.value : undefined;
	if (org !== undefined && !loginPattern.test(org))
		throw new Error("Login de organização inválido.");
	const list = scope.kind === "list" ? scope.value : undefined;
	const localFilter = scope.kind === "stars" || scope.kind === "list";
	const state = catalog;
	const page = await state.pages.load(
		key(c, scope.kind, org, list, localFilter ? "" : query, cursor),
		() => {
			if (localFilter) return favorites(c, cursor, list);
			const path = query
				? `/search/repositories?q=${encodeURIComponent(org ? `org:${org} ${query}` : query)}`
				: `${org ? `/orgs/${org}/repos` : "/user/repos"}?sort=updated&direction=desc`;
			return restPage(c, path, cursor, fromRest);
		},
	);
	const needle = query.toLowerCase();
	const items = page.items.filter((r) => {
		if (
			typeof r.id !== "string" ||
			!r.id ||
			!repositoryPattern.test(r.fullName)
		)
			return false;
		// A second org qualifier can widen GitHub's server-side search.
		if (org)
			return r.fullName.toLowerCase().startsWith(`${org.toLowerCase()}/`);
		return (
			!localFilter ||
			!needle ||
			r.fullName.toLowerCase().includes(needle) ||
			r.description.toLowerCase().includes(needle)
		);
	});
	for (const { id, ...info } of items)
		state.metadata.put(metaKey(c, { id, fullName: info.fullName }), info);
	return { items, cursor: page.cursor };
}

const imageTypes = new Map([
	["png", "png"],
	["jpg", "jpeg"],
	["jpeg", "jpeg"],
	["gif", "gif"],
	["svg", "svg+xml"],
	["webp", "webp"],
	["avif", "avif"],
]);

export async function catalogReadmeImage(
	c: Connection,
	target: ProjectTarget,
	path: string,
) {
	if (
		!c.token ||
		catalog.privatePreviewKey !== metaKey(c, target) ||
		!repositoryPattern.test(target.fullName) ||
		typeof path !== "string" ||
		path.length > 2048
	)
		return null;
	const parts = path.split("/");
	if (parts.some((part) => !part || part === "." || part === "..")) return null;
	const type = imageTypes.get(
		path.slice(path.lastIndexOf(".") + 1).toLowerCase(),
	);
	if (!type || catalog.imageRequests >= 24) return null;
	catalog.imageRequests++;
	const res = await request(
		c,
		`/repos/${target.fullName}/contents/${parts.map(encodeURIComponent).join("/")}`,
		{ raw: true, signal: catalog.preview.signal },
	);
	const reader = res.body?.getReader();
	if (!reader) return null;
	const chunks: Uint8Array[] = [];
	let size = 0;
	try {
		while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > 2 * 1024 * 1024) return null;
			chunks.push(value);
		}
		return `data:image/${type};base64,${Buffer.concat(chunks).toString("base64")}`;
	} finally {
		await reader.cancel().catch(() => {});
	}
}

async function readme(
	c: Connection,
	path: string,
	signal: AbortSignal,
): Promise<RepoPreview> {
	const res = await request(c, `${path}/readme`, { raw: true, signal });
	const reader = res.body?.getReader();
	if (!reader) return { readme: "" };
	const decoder = new TextDecoder();
	let remaining = 64 * 1024;
	let text = "";
	try {
		while (true) {
			const { value, done } = await reader.read();
			if (done) return { readme: text + decoder.decode() };
			text += decoder.decode(value.subarray(0, remaining), { stream: true });
			// Leave any partial UTF-8 character in the decoder at the cutoff.
			if (value.byteLength > remaining)
				return { readme: text, truncated: true };
			remaining -= value.byteLength;
		}
	} finally {
		await reader.cancel().catch(() => {});
	}
}

export async function catalogPreview(
	c: Connection,
	target: ProjectTarget,
): Promise<RepoPreview> {
	if (!repositoryPattern.test(target.fullName))
		throw new Error("Repositório inválido.");
	const state = catalog;
	state.preview.abort();
	state.preview = new AbortController();
	state.privatePreviewKey = "";
	state.imageRequests = 0;
	const { signal } = state.preview;
	const k = metaKey(c, target);
	const path = `/repos/${target.fullName}`;
	const info = await state.metadata.load(k, () =>
		remoteInfo(c, target, signal),
	);
	if (signal.aborted) throw new Error("A seleção mudou.");
	// README access may require extra permissions. Metadata remains useful.
	const excerpt = await state.readmes
		.load(k, () => readme(c, path, signal))
		.catch(() => ({ readme: "" }));
	if (signal.aborted) throw new Error("A seleção mudou.");
	if (info.private && excerpt.readme) state.privatePreviewKey = k;
	return { info, ...excerpt };
}
