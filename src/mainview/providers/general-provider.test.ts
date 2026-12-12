import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const listApps = vi.fn();
const openApp = vi.fn();
const getAppIcon = vi.fn();
const openUrl = vi.fn();
const listChromeBookmarks = vi.fn();

vi.mock("./rpc", () => ({
	rpc: {
		request: {
			listApps,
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
		listApps.mockReset().mockResolvedValue([]);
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
		expect(provider.label).toBe("Geral");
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
});
