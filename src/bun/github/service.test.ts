import { beforeEach, expect, it, vi } from "vitest";
import type { RemoteRepo } from "./contracts";

const mocks = vi.hoisted(() => ({
	connection: { generation: 1, mode: "public", token: null as string | null },
	verifyRemote: vi.fn(),
	cachedInfo: vi.fn(),
	list: vi.fn(),
	act: vi.fn(),
	invalidate: vi.fn(),
	searchCatalog: vi.fn(),
	clearCatalog: vi.fn(),
	catalogPreview: vi.fn(),
	change: () => {},
}));
vi.mock("./connection", () => ({
	onConnectionChange: (fn: () => void) => {
		mocks.change = fn;
	},
	getConnection: async () => ({ ...mocks.connection }),
	verifyConnection: vi.fn(),
}));
vi.mock("./catalog", () => mocks);
vi.mock("./projects", () => ({
	Projects: class {
		list = mocks.list;
		act = mocks.act;
		invalidate = mocks.invalidate;
	},
}));

import { githubHandlers as api } from "./service";

const local = { id: "node-id", fullName: "lume/atlas", path: "/tmp/Local" };
const remote: RemoteRepo = {
	id: local.id,
	fullName: local.fullName,
	private: true,
	description: "Secret",
	language: "Go",
	stars: 2,
	branch: "main",
	updatedAt: "",
};
const params = { scope: { kind: "local" as const }, generation: 1, query: "" };
beforeEach(() => {
	vi.clearAllMocks();
	mocks.connection.generation = 1;
	mocks.connection.token = null;
	mocks.list.mockResolvedValue([local]);
	mocks.searchCatalog.mockResolvedValue({ items: [remote] });
});
it("keeps local paths usable without leaking private metadata", async () => {
	const result = await api.githubRepositories(params);
	expect(result.items[0]).toMatchObject({ name: "Local", path: local.path });
	expect(JSON.stringify(result)).not.toContain("lume");
	expect(
		(await api.githubRepositories({ ...params, query: "lume" })).items,
	).toEqual([]);
	const ref = result.items[0].ref;
	expect(await api.githubPreview({ ref })).toEqual({ readme: "" });
	expect(mocks.catalogPreview).not.toHaveBeenCalled();
	await api.githubProject({ ref, action: "open" });
	expect(mocks.act).toHaveBeenCalledWith(local, "open", 1);
	await expect(api.githubProject({ ref, action: "clone" })).rejects.toThrow();
});
it("rejects arbitrary refs and invalidates issued refs on account changes", async () => {
	const { items } = await api.githubRepositories(params);
	await expect(
		api.githubProject({ ref: "/tmp/Local", action: "open" }),
	).rejects.toThrow();
	mocks.change();
	await expect(
		api.githubProject({ ref: items[0].ref, action: "open" }),
	).rejects.toThrow();
	expect(mocks.act).not.toHaveBeenCalled();
	expect(mocks.invalidate).toHaveBeenCalled();
});
it("discards an old response, including after switching back to the same login", async () => {
	mocks.searchCatalog.mockImplementationOnce(async () => {
		mocks.connection.generation++;
		return { items: [remote] };
	});
	await expect(
		api.githubRepositories({
			...params,
			scope: { kind: "all" },
			query: "atlas",
		}),
	).rejects.toThrow();
});
it("deduplicates recents by ID and keeps local actions for remote matches", async () => {
	mocks.connection.token = "mock";
	const { items } = await api.githubRepositories({
		...params,
		scope: { kind: "all" },
	});
	expect(items).toHaveLength(1);
	expect(items[0]).toMatchObject({
		path: local.path,
		info: { fullName: remote.fullName },
	});
});
it("rejects protected collections in public mode", async () => {
	await expect(
		api.githubRepositories({ ...params, scope: { kind: "stars" } }),
	).rejects.toThrow();
	expect(mocks.searchCatalog).not.toHaveBeenCalled();
});
it("uses the authorized name when filtering a local checkout with a different folder name", async () => {
	mocks.connection.token = "mock";
	mocks.cachedInfo.mockReturnValueOnce(remote);
	const { items } = await api.githubRepositories({ ...params, query: "lume" });
	expect(mocks.cachedInfo).toHaveBeenCalledWith(
		expect.objectContaining({ generation: 1 }),
		local,
	);
	expect(items[0].name).toBe(remote.fullName);
	expect(JSON.stringify(items)).not.toContain(local.id);
});
