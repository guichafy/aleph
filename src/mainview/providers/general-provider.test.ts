import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const paletteUsage = vi.fn();
const searchLocalFiles = vi.fn();
const openLocalFile = vi.fn();
const cancelLocalFiles = vi.fn();
const listApps = vi.fn();
const openApp = vi.fn();
const getAppIcon = vi.fn();
const openUrl = vi.fn();
const listChromeBookmarks = vi.fn();

vi.mock("./rpc", () => ({
	rpc: {
		request: {
			listApps,
			searchLocalFiles,
			openLocalFile,
			cancelLocalFiles,
			paletteUsage,
			openApp,
			getAppIcon,
			openUrl,
			listChromeBookmarks,
		},
	},
}));

async function loadProvider() {
	vi.resetModules();
	const mod = await import("./general-provider");
	return mod.generalProvider;
}

describe("generalProvider", () => {
	beforeEach(() => {
		paletteUsage.mockReset().mockResolvedValue({ enabled: true, scores: {} });
		listApps.mockReset().mockResolvedValue([]);
		searchLocalFiles.mockReset().mockResolvedValue([]);
		openLocalFile.mockReset().mockResolvedValue(true);
		cancelLocalFiles.mockReset().mockResolvedValue(true);
		openApp.mockReset();
		getAppIcon.mockReset();
		openUrl.mockReset();
		listChromeBookmarks.mockReset().mockResolvedValue({ bookmarks: [] });
		Object.defineProperty(globalThis, "navigator", {
			value: { clipboard: { writeText: vi.fn() } },
			configurable: true,
		});
	});

	afterEach(() => {
		vi.resetModules();
	});

	it("identifies itself as 'general'", async () => {
		const provider = await loadProvider();
		expect(provider.id).toBe("general");
		expect(provider.label).toBe("Busca local");
	});

	it("calculates numeric expressions without showing an error for text", async () => {
		const provider = await loadProvider();

		const calc = await provider.search("2 + 3 * 4");
		expect(calc[0].id).toBe("calc-result");
		expect(calc[0].title).toBe("14");

		const text = await provider.search("Chrome");
		expect(text.every((result) => result.id !== "calc-error")).toBe(true);
	});

	it("combines apps and Chrome bookmarks", async () => {
		listApps.mockResolvedValue([
			{ name: "Google Chrome", path: "/Applications/Google Chrome.app" },
		]);
		listChromeBookmarks.mockResolvedValue({
			bookmarks: [{ name: "Chrome Docs", url: "https://developer.chrome.com" }],
		});
		const provider = await loadProvider();

		const results = await provider.search("chrome");
		expect(results.map((result) => result.title)).toContain("Google Chrome");
		expect(results.map((result) => result.title)).toContain("Chrome Docs");
	});

	it("opens a bookmark in the browser", async () => {
		listChromeBookmarks.mockResolvedValue({
			bookmarks: [{ name: "GitHub", url: "https://github.com" }],
		});
		const provider = await loadProvider();

		const [bookmark] = await provider.search("github");
		bookmark.onSelect();
		expect(openUrl).toHaveBeenCalledWith({ url: "https://github.com" });
	});

	it("returns app results on an empty query", async () => {
		listApps.mockResolvedValue([
			{ name: "Safari", path: "/Applications/Safari.app" },
		]);
		const provider = await loadProvider();

		const results = await provider.search("");
		expect(results).toHaveLength(1);
		expect(results[0].title).toBe("Safari");
		expect(listChromeBookmarks).not.toHaveBeenCalled();
	});

	it("throws AbortError when aborted", async () => {
		const provider = await loadProvider();
		const controller = new AbortController();
		controller.abort();

		await expect(
			provider.search("safari", controller.signal),
		).rejects.toMatchObject({
			name: "AbortError",
		});
	});
	it("matches initials, accents, and compact fuzzy matches before truncation", async () => {
		listApps.mockResolvedValue(
			["Calculadora", "Calendário", "Google Chrome", "Visual Studio Code"].map(
				(name) => ({ name, path: `/${name}` }),
			),
		);
		const provider = await loadProvider();
		for (const [q, expected] of [
			["gc", "Google Chrome"],
			["vsc", "Visual Studio Code"],
			["calendario", "Calendário"],
			["chrm", "Google Chrome"],
		]) {
			expect((await provider.search(q))[0]?.title).toBe(expected);
		}
	});
	it("publishes calculations before bookmarks load and survives source failure", async () => {
		const deferred = Promise.withResolvers<{ bookmarks: [] }>();
		listChromeBookmarks.mockReturnValue(deferred.promise);
		listApps.mockRejectedValue(new Error("unavailable"));
		const provider = await loadProvider();
		const partial = vi.fn();
		const pending = provider.search("2+3", undefined, undefined, partial);
		await vi.waitFor(() =>
			expect(partial).toHaveBeenCalledWith([
				expect.objectContaining({ title: "5" }),
			]),
		);
		deferred.resolve({ bookmarks: [] });
		expect((await pending)[0].title).toBe("5");
	});
	it("protects exact matches and applies learning before the 20-item cutoff", async () => {
		const apps = Array.from({ length: 25 }, (_, i) => ({
			name: `Camera ${i}`,
			path: `/app${i}`,
			usageId: `id${i}`,
		}));
		listApps.mockResolvedValue(apps);
		paletteUsage.mockImplementation(async ({ abbreviation }) => ({
			enabled: true,
			scores: {
				id24: { frequency: 2, affinity: abbreviation === "ca" ? 2 : 0 },
				id5: { frequency: 10, affinity: 0 },
			},
		}));
		const provider = await loadProvider();
		expect((await provider.search(""))[0].title).toBe("Camera 5");
		expect((await provider.search("ca"))[0].title).toBe("Camera 24");
		expect((await provider.search("camera 2"))[0].title).toBe("Camera 2");
	});
	it("refreshes changed apps and bookmarks without a restart", async () => {
		vi.useFakeTimers({ toFake: ["Date"] });
		try {
			listApps
				.mockResolvedValueOnce([{ name: "Old", path: "/Old" }])
				.mockResolvedValue([{ name: "New", path: "/New" }]);
			listChromeBookmarks
				.mockResolvedValueOnce({
					bookmarks: [{ name: "Old Link", url: "https://old.test" }],
				})
				.mockResolvedValue({
					bookmarks: [{ name: "New Link", url: "https://new.test" }],
				});
			const provider = await loadProvider();
			expect(await provider.search("old")).toHaveLength(2);
			vi.setSystemTime(Date.now() + 31_000);
			expect(await provider.search("new")).toHaveLength(2);
			expect(await provider.search("old")).toHaveLength(0);
		} finally {
			vi.useRealTimers();
		}
	});
});

describe("fontes configuráveis", () => {
	it("ignora até itens já em cache quando a fonte é desligada", async () => {
		listApps.mockResolvedValue([{ name: "Aleph", path: "/Aleph" }]);
		listChromeBookmarks.mockResolvedValue({
			bookmarks: [{ name: "Aleph", url: "https://aleph.test" }],
		});
		paletteUsage.mockResolvedValue({ enabled: true, scores: {} });
		const p = await loadProvider();
		expect(await p.search("aleph")).toHaveLength(2);
		expect(await p.search("aleph", undefined, { apps: false })).toMatchObject([
			{ subtitle: "https://aleph.test" },
		]);
		expect(
			await p.search("aleph", undefined, { bookmarks: false }),
		).toHaveLength(1);
		expect(
			await p.search("2+3", undefined, {
				apps: false,
				calc: false,
				bookmarks: false,
			}),
		).toEqual([]);
	});
	it("só inicia Spotlight com opt-in e prefixo completo, e usa o identificador nas ações", async () => {
		const p = await loadProvider();
		searchLocalFiles.mockReset().mockResolvedValue([
			{
				name: "Livro",
				directory: false,
				path: "/Documents/Livro",
				id: "ticket",
			},
		]);
		await p.search("arq livro");
		await p.search("arquiteto", undefined, { files: true });
		await p.search("arq ", undefined, { files: true });
		expect(searchLocalFiles).not.toHaveBeenCalled();
		const [item] = await p.search("arq livro", undefined, { files: true });
		expect(searchLocalFiles).toHaveBeenCalledWith({
			term: "livro",
			requestId: expect.any(String),
		});
		await item.onSelect();
		expect(openLocalFile).toHaveBeenCalledWith({ id: "ticket", reveal: false });
		await item.actions?.[0].run();
		expect(openLocalFile).toHaveBeenCalledWith({ id: "ticket", reveal: true });
	});
	it("cancela consultas pendentes e descarta respostas atrasadas", async () => {
		const p = await loadProvider();
		const deferred = Promise.withResolvers<[]>();
		searchLocalFiles.mockReset().mockReturnValueOnce(deferred.promise);
		cancelLocalFiles.mockResolvedValue(true);
		const controller = new AbortController();
		const search = p.search("arq arquivo", controller.signal, { files: true });
		await vi.waitFor(() => expect(searchLocalFiles).toHaveBeenCalled());
		controller.abort();
		deferred.resolve([]);
		await expect(search).rejects.toMatchObject({ name: "AbortError" });
		expect(cancelLocalFiles).toHaveBeenCalledWith({
			requestId: searchLocalFiles.mock.calls[0][0].requestId,
		});
	});
});
