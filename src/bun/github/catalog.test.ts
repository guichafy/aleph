import { beforeEach, describe, expect, it, vi } from "vitest";
import { fetchWithProxy } from "../net/proxy";
import {
	cachedInfo,
	catalogChoices,
	catalogPreview,
	catalogReadmeImage,
	clearCatalog,
	searchCatalog,
	verifyRemote,
} from "./catalog";
import type { Connection } from "./contracts";

vi.mock("../net/proxy", () => ({ fetchWithProxy: vi.fn() }));
const api = vi.mocked(fetchWithProxy);
const account: Connection = {
	mode: "gh",
	login: "octo",
	token: "secret",
	generation: 1,
};
const anonymous: Connection = { mode: "public", token: null, generation: 2 };
const all = { scope: { kind: "all" }, query: "" } as const;
const stars = { scope: { kind: "stars" }, query: "" } as const;
const list = { scope: { kind: "list", value: "UL_123" }, query: "" } as const;
const target = { id: "R_abc", fullName: "org/demo" };
const repo = {
	node_id: target.id,
	id: 123,
	full_name: target.fullName,
	private: true,
	language: "Swift",
	description: null,
	stargazers_count: 17,
	default_branch: "main",
	updated_at: "2026-01-01T00:00:00Z",
};
const graphRepo = {
	id: target.id,
	nameWithOwner: target.fullName,
	isPrivate: true,
	primaryLanguage: { name: "Swift" },
	description: null,
	stargazerCount: 17,
	defaultBranchRef: { name: "main" },
	updatedAt: repo.updated_at,
};
const info = {
	fullName: target.fullName,
	private: true,
	language: "Swift",
	stars: 17,
	description: "",
	branch: "main",
	updatedAt: repo.updated_at,
};
const next = {
	headers: { Link: '<https://example.com/ignored?page=2>; rel="next"' },
};
const connection = (nodes: unknown[], endCursor: string | null = null) => ({
	nodes,
	pageInfo: { hasNextPage: !!endCursor, endCursor },
});
const url = (n = 0) => new URL(String(api.mock.calls[n][0]));
const body = (n = 0) => JSON.parse(String(api.mock.calls[n][1]?.body));

beforeEach(() => {
	clearCatalog();
	api.mockReset();
});

describe("REST", () => {
	it("mantém donos comuns e contas gerenciadas na mesma página e descarta nomes inseguros", async () => {
		const managed = {
			...repo,
			full_name: "octo_corp/project",
			node_id: "R_managed",
		};
		api.mockResolvedValueOnce(
			Response.json(
				[
					repo,
					managed,
					{ ...repo, full_name: "org/.." },
					{ ...repo, node_id: null },
				],
				next,
			),
		);
		const page = await searchCatalog(account, all);
		expect(page.items.map((r) => r.fullName)).toEqual([
			"org/demo",
			"octo_corp/project",
		]);
		expect(page.cursor).toBe("2");
		api.mockResolvedValueOnce(Response.json(managed));
		await verifyRemote(account, page.items[1]);
		expect(url(1).pathname).toBe("/repos/octo_corp/project");
	});
	it("verifica o remoto novamente a cada chamada, mesmo depois de uma busca bem-sucedida", async () => {
		api
			.mockResolvedValueOnce(Response.json([repo]))
			.mockResolvedValueOnce(Response.json({ ...repo, full_name: "Org/Demo" }))
			.mockResolvedValueOnce(Response.json({ ...repo, node_id: "R_changed" }))
			.mockResolvedValueOnce(Response.json({ ...repo, full_name: "org/moved" }))
			.mockResolvedValueOnce(new Response(null, { status: 403 }));
		await searchCatalog(account, all);
		await verifyRemote(account, target);
		expect(api.mock.calls[1][1]).toMatchObject({
			method: "GET",
			cache: "no-store",
		});
		expect(url(1).href).toBe("https://api.github.com/repos/org/demo");
		await expect(verifyRemote(account, target)).rejects.toThrow(/mudou/i);
		await expect(verifyRemote(account, target)).rejects.toThrow(/mudou/i);
		await expect(verifyRemote(account, target)).rejects.toThrow(/permissão/i);
		await expect(
			verifyRemote(account, { ...target, fullName: "org/.." }),
		).rejects.toThrow(/inválido/i);
		expect(api).toHaveBeenCalledTimes(5);
	});
	it("não consulta recentes nem organizações anônimas, mas mantém busca pública e qualificadores", async () => {
		expect(await searchCatalog(anonymous, all)).toEqual({ items: [] });
		expect(await catalogChoices(anonymous, { kind: "org" })).toEqual({
			items: [],
		});
		expect(api).not.toHaveBeenCalled();
		api.mockResolvedValueOnce(Response.json({ items: [] }));
		const query = "foo+bar language:C# stars:>10";
		await searchCatalog(anonymous, { ...all, query });
		expect(url().pathname).toBe("/search/repositories");
		expect(url().searchParams.get("q")).toBe(query);
		expect(
			new Headers(api.mock.calls[0][1]?.headers).has("Authorization"),
		).toBe(false);
	});
	it("pagina os recentes por atualização sem seguir URLs do Link", async () => {
		api
			.mockResolvedValueOnce(Response.json([repo], next))
			.mockResolvedValueOnce(Response.json([]));
		const page = await searchCatalog(account, all);
		expect(page).toEqual({ items: [{ id: target.id, ...info }], cursor: "2" });
		expect(url().pathname).toBe("/user/repos");
		expect(url().searchParams.get("sort")).toBe("updated");
		expect(url().searchParams.get("direction")).toBe("desc");
		expect(
			new Headers(api.mock.calls[0][1]?.headers).get("Authorization"),
		).toBe("Bearer secret");
		expect(
			await searchCatalog(account, { ...all, cursor: page.cursor }),
		).toEqual({ items: [] });
		expect(url(1).origin).toBe("https://api.github.com");
		expect(url(1).searchParams.get("page")).toBe("2");
	});
	it("pagina organizações e aceita informar uma organização sem ampliar o escopo", async () => {
		api
			.mockResolvedValueOnce(Response.json([{ login: "other" }], next))
			.mockResolvedValueOnce(Response.json([repo]))
			.mockResolvedValueOnce(
				Response.json({ items: [{ ...repo, full_name: "other/repo" }, repo] }),
			);
		expect(await catalogChoices(account, { kind: "org" })).toEqual({
			items: [{ label: "other", value: "other" }],
			cursor: "2",
		});
		expect(url().pathname).toBe("/user/orgs");
		const scope = { kind: "org", value: "Org" } as const;
		await searchCatalog(account, { scope, query: "" });
		expect(url(1).pathname).toBe("/orgs/Org/repos");
		expect(url(1).searchParams.get("sort")).toBe("updated");
		const page = await searchCatalog(account, {
			scope,
			query: "demo OR org:other",
		});
		expect(url(2).searchParams.get("q")).toContain("org:Org");
		expect(page.items.map((r) => r.fullName)).toEqual([target.fullName]);
	});
	it("recusa login e cursor inválidos antes da rede", async () => {
		await expect(
			searchCatalog(account, {
				scope: { kind: "org", value: "../org" },
				query: "",
			}),
		).rejects.toThrow();
		await expect(
			searchCatalog(account, { ...all, cursor: "https://example.com" }),
		).rejects.toThrow();
		expect(api).not.toHaveBeenCalled();
	});
	it.each([
		[401, {}, /credencial/i],
		[403, {}, /permissão/i],
		[403, { "x-ratelimit-remaining": "0" }, /limite/i],
		[429, {}, /limite/i],
		[502, {}, /indisponível/i],
	] as const)("trata o status %i", async (status, headers, message) => {
		api.mockResolvedValueOnce(new Response("secret", { status, headers }));
		await expect(searchCatalog(account, all)).rejects.toThrow(message);
	});
	it("oculta detalhes da rede e permite nova tentativa", async () => {
		api
			.mockRejectedValueOnce(new Error("secret"))
			.mockResolvedValueOnce(Response.json([]));
		await expect(searchCatalog(account, all)).rejects.toThrow(
			/^((?!secret).)*rede/i,
		);
		expect(await searchCatalog(account, all)).toEqual({ items: [] });
	});
});

describe("GraphQL", () => {
	it("filtra Stars por página, mantém o cursor sem resultados e reutiliza a página para outra consulta", async () => {
		api
			.mockResolvedValueOnce(
				Response.json({
					data: {
						viewer: { starredRepositories: connection([graphRepo], "next==") },
					},
				}),
			)
			.mockResolvedValueOnce(
				Response.json({
					data: {
						viewer: {
							starredRepositories: connection([
								null,
								{ ...graphRepo, description: "Oi Mundo" },
							]),
						},
					},
				}),
			);
		const search = { ...stars, query: "MUNDO" };
		const page = await searchCatalog(account, search);
		expect(page).toEqual({ items: [], cursor: "next==" });
		expect(url().pathname).toBe("/graphql");
		expect(body().query).toContain("STARRED_AT");
		expect(
			(await searchCatalog(account, { ...stars, query: "ORG/DEMO" })).items,
		).toEqual([{ id: target.id, ...info }]);
		expect(
			(await searchCatalog(account, { ...search, cursor: page.cursor }))
				.items[0].description,
		).toBe("Oi Mundo");
		expect(body(1).variables.after).toBe("next==");
		expect(api).toHaveBeenCalledTimes(2);
	});
	it("pagina listas e seus membros, inclusive uma lista vazia", async () => {
		const user = { login: account.login };
		api
			.mockResolvedValueOnce(
				Response.json({
					data: {
						viewer: {
							lists: connection([{ name: "Tools", id: "UL_123" }], "more"),
						},
					},
				}),
			)
			.mockResolvedValueOnce(
				Response.json({
					data: { node: { user, items: connection([graphRepo], "end") } },
				}),
			)
			.mockResolvedValueOnce(
				Response.json({ data: { node: { user, items: connection([]) } } }),
			);
		expect(await catalogChoices(account, { kind: "list" })).toEqual({
			items: [{ value: "UL_123", label: "Tools" }],
			cursor: "more",
		});
		expect(
			await searchCatalog(account, { ...list, query: "org:other" }),
		).toEqual({ items: [], cursor: "end" });
		expect(await searchCatalog(account, list)).toEqual({
			items: [{ id: target.id, ...info }],
			cursor: "end",
		});
		expect(body(1).variables.id).toBe("UL_123");
		expect(body(1).query).toContain("... on Repository");
		expect(await searchCatalog(account, { ...list, cursor: "end" })).toEqual({
			items: [],
		});
		expect(body(2).variables.after).toBe("end");
	});
	it("distingue falta de acesso de lista vazia, limita a conta e preserva outras coleções", async () => {
		api
			.mockResolvedValueOnce(
				Response.json({
					data: { node: null },
					errors: [{ type: "NOT_FOUND", message: "secret" }],
				}),
			)
			.mockResolvedValueOnce(
				Response.json({
					data: {
						node: { user: { login: "other" }, items: connection([graphRepo]) },
					},
				}),
			)
			.mockResolvedValueOnce(
				Response.json({ errors: [{ type: "RATE_LIMITED" }] }),
			)
			.mockResolvedValueOnce(
				Response.json({
					data: { viewer: { starredRepositories: connection([]) } },
				}),
			);
		await expect(searchCatalog(account, list)).rejects.toThrow(/lista/i);
		await expect(searchCatalog(account, list)).rejects.toThrow(/lista/i);
		await expect(searchCatalog(account, stars)).rejects.toThrow(/limite/i);
		expect(await searchCatalog(account, stars)).toEqual({ items: [] });
	});
});

describe("cache e prévia", () => {
	it("só recupera metadados autorizados para a mesma conexão, nome e ID", async () => {
		api.mockResolvedValueOnce(Response.json([repo]));
		expect(cachedInfo(account, target)).toBeUndefined();
		await searchCatalog(account, all);
		expect(cachedInfo(account, target)).toEqual(info);
		expect(cachedInfo({ ...account, generation: 2 }, target)).toBeUndefined();
		expect(
			cachedInfo(account, { ...target, fullName: "org/other" }),
		).toBeUndefined();
		expect(cachedInfo(account, { ...target, id: "R_other" })).toBeUndefined();
		clearCatalog();
		expect(cachedInfo(account, target)).toBeUndefined();
		expect(api).toHaveBeenCalledTimes(1);
	});
	it("expira páginas e limita a quantidade de consultas guardadas", async () => {
		api.mockImplementation(async () => Response.json({ items: [] }));
		const load = (query: string) => searchCatalog(account, { ...all, query });
		const now = vi.spyOn(Date, "now").mockReturnValue(1000);
		try {
			await load("first");
			await load("first");
			expect(api).toHaveBeenCalledTimes(1);
			now.mockReturnValue(62000);
			await load("first");
			expect(api).toHaveBeenCalledTimes(2);
			for (let i = 0; i < 48; i++) await load(String(i));
			await load("first");
			expect(api).toHaveBeenCalledTimes(51);
		} finally {
			now.mockRestore();
		}
	});
	it("cancela a prévia anterior sem afetar a seleção nova", async () => {
		let complete!: (r: Response) => void;
		api
			.mockReturnValueOnce(
				new Promise((resolve) => {
					complete = resolve;
				}),
			)
			.mockResolvedValueOnce(Response.json(repo))
			.mockResolvedValueOnce(new Response("Novo"));
		const pending = catalogPreview(account, {
			id: "R_old",
			fullName: "org/old",
		});
		const next = catalogPreview(account, target);
		expect(api.mock.calls[0][1]?.signal?.aborted).toBe(true);
		complete(
			Response.json({ ...repo, node_id: "R_old", full_name: "org/old" }),
		);
		await expect(pending).rejects.toThrow();
		expect(await next).toEqual({ info, readme: "Novo" });
		expect(api).toHaveBeenCalledTimes(3);
	});
	it("isola conta, modo e geração e descarta respostas em voo na invalidação", async () => {
		let complete!: (r: Response) => void;
		api
			.mockReturnValueOnce(
				new Promise((resolve) => {
					complete = resolve;
				}),
			)
			.mockImplementation(async () => Response.json([]));
		const pending = searchCatalog(account, all);
		clearCatalog();
		complete(Response.json([repo]));
		await pending.catch(() => undefined);
		for (const c of [
			account,
			{ ...account, login: "new" },
			{ ...account, mode: "token" as const },
			{ ...account, generation: 3 },
		]) {
			expect(await searchCatalog(c, all)).toEqual({ items: [] });
		}
		expect(api).toHaveBeenCalledTimes(5);
	});
	it("reaproveita metadados e preserva o Markdown em uma leitura limitada do README", async () => {
		const cancel = vi.fn();
		const stream = new ReadableStream({
			start(controller) {
				controller.enqueue(
					new TextEncoder().encode(
						`# Olá\n[Guia](docs/)\n\n    Array<T>\n${"a".repeat(100000)}`,
					),
				);
			},
			cancel,
		});
		api
			.mockResolvedValueOnce(Response.json([repo]))
			.mockResolvedValueOnce(new Response(stream));
		await searchCatalog(account, all);
		const preview = await catalogPreview(account, target);
		expect(preview.info).toEqual(info);
		expect(preview.readme).toContain("# Olá\n[Guia](docs/)\n\n    Array<T>");
		expect(preview.readme.length).toBeGreaterThan(8192);
		expect(preview.readme.length).toBeLessThanOrEqual(65536);
		expect(preview.truncated).toBe(true);
		expect(cancel).toHaveBeenCalled();
		expect(url(1).pathname).toBe("/repos/org/demo/readme");
		expect(new Headers(api.mock.calls[1][1]?.headers).get("Accept")).toBe(
			"application/vnd.github.raw+json",
		);
		expect(await catalogPreview(account, target)).toEqual(preview);
		expect(api).toHaveBeenCalledTimes(2);
	});
	it("restricts private image downloads to the verified repository and bounds the payload", async () => {
		api
			.mockResolvedValueOnce(Response.json([repo]))
			.mockResolvedValueOnce(new Response("![logo](docs/a%20b.png)"))
			.mockResolvedValueOnce(new Response(new Uint8Array([1])))
			.mockResolvedValueOnce(new Response(new Uint8Array(2 * 1024 * 1024 + 1)));
		await searchCatalog(account, all);
		await catalogPreview(account, target);
		expect(await catalogReadmeImage(account, target, "docs/a b.png")).toBe(
			"data:image/png;base64,AQ==",
		);
		expect(url(2).href).toBe(
			"https://api.github.com/repos/org/demo/contents/docs/a%20b.png",
		);
		expect(await catalogReadmeImage(account, target, "../file.png")).toBeNull();
		expect(await catalogReadmeImage(account, target, ".env")).toBeNull();
		expect(await catalogReadmeImage(account, target, "huge.png")).toBeNull();
		expect(api).toHaveBeenCalledTimes(4);
	});
	it("confere o ID e o acesso antes de exibir informação de uma pasta registrada", async () => {
		api.mockResolvedValueOnce(Response.json({ ...repo, node_id: "R_other" }));
		await expect(catalogPreview(account, target)).rejects.toThrow();
		expect(api).toHaveBeenCalledTimes(1);
	});
	it("mantém metadados na ausência do README e em falhas de rede", async () => {
		api
			.mockResolvedValueOnce(Response.json(repo))
			.mockResolvedValueOnce(new Response(null, { status: 404 }))
			.mockResolvedValueOnce(Response.json(repo))
			.mockRejectedValueOnce(new Error("secret"));
		for (const c of [account, { ...account, generation: 3 }]) {
			expect(await catalogPreview(c, target)).toEqual({ info, readme: "" });
		}
		expect(api).toHaveBeenCalledTimes(4);
	});
});
