import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { beforeEach, expect, it, vi } from "vitest";
import type {
	CloneState,
	Page,
	RepoPreview,
	RepoRow,
} from "@/shared/github-rpc";
import { GitHubRepositories } from "./github-repositories";

const { request, shown, listeners, preferences } = vi.hoisted(() => ({
	preferences: { current: {}, openDialog: vi.fn() },
	request: {
		githubConnection: vi.fn(),
		githubRepositories: vi.fn(),
		githubChoices: vi.fn(),
		githubPreview: vi.fn(),
		githubReadmeImage: vi.fn(),
		openUrl: vi.fn(),
		githubProject: vi.fn(),
		githubConfirmProject: vi.fn(),
		githubCloneState: vi.fn(),
	},
	shown: { current: () => {} },
	listeners: new Set<(generation: number) => void>(),
}));
vi.mock("../providers/rpc", () => ({
	rpc: { request },
	onGithubConnectionChange(listener: (generation: number) => void) {
		listeners.add(listener);
		return () => listeners.delete(listener);
	},
}));
vi.mock("../settings/settings-context", () => ({
	useSettings: () => ({
		openDialog: preferences.openDialog,
		repositorySettings: preferences.current,
	}),
}));
vi.mock("../hooks/use-window-shown", () => ({
	useWindowShown: (cb: () => void) => {
		shown.current = cb;
	},
}));
function Palette() {
	const [query, setQuery] = useState("");
	return (
		<GitHubRepositories query={query} onChange={setQuery} typePicker={null} />
	);
}
function changed(generation: number) {
	act(() => {
		for (const listener of listeners) listener(generation);
	});
}
const one: RepoRow = {
	id: "one",
	ref: "r1",
	name: "lume/atlas",
	info: {
		fullName: "lume/atlas",
		description: "Componentes",
		branch: "main",
		language: "Go",
		stars: 32,
		private: true,
		updatedAt: "2026-01-25",
	},
};
const two: RepoRow = {
	...one,
	id: "two",
	ref: "r2",
	name: "vercel/next.js",
	path: "/tmp/next.js",
	info: { ...one.info!, fullName: "vercel/next.js", description: "Framework" },
};
const status = {
	mode: "gh",
	login: "marina",
	generation: 1,
	ghInstalled: true,
};
beforeEach(() => {
	vi.resetAllMocks();
	preferences.current = {};
	request.githubConnection.mockResolvedValue(status);
	request.githubCloneState.mockResolvedValue(null);
	request.githubRepositories.mockResolvedValue({ items: [one, two] });
	request.githubPreview.mockResolvedValue({ readme: "Introdução" });
	request.githubProject.mockResolvedValue(null);
});
it.each([
	["Conta e token…", "account"],
	["Preferências de repositórios…", "repositories"],
])("opens %s from the account menu", async (label, tab) => {
	render(<Palette />);
	await userEvent.click(await screen.findByRole("button", { name: "@marina" }));
	await userEvent.click(screen.getByRole("button", { name: label }));
	expect(preferences.openDialog).toHaveBeenCalledWith(`plugin:github:${tab}`);
});

it("does not apply the previous account's default collection after a change notification", async () => {
	preferences.current = { scope: "list", list: "private-list" };
	render(<Palette />);
	await screen.findByRole("button", { name: one.name });
	expect(request.githubRepositories).toHaveBeenCalledWith(
		expect.objectContaining({ scope: { kind: "list", value: "private-list" } }),
	);
	request.githubConnection.mockResolvedValue({
		...status,
		generation: 2,
		login: "rafa",
	});
	changed(2);
	await screen.findByText("@rafa");
	await waitFor(() =>
		expect(request.githubRepositories).toHaveBeenLastCalledWith(
			expect.objectContaining({ generation: 2, scope: { kind: "all" } }),
		),
	);
});

it.each(["org", "list"])(
	"keeps a saved %s private across palette remounts with another account",
	async (scope) => {
		preferences.current = {
			scope,
			scopeLogin: "marina",
			organization: "private-team",
			list: "private-list",
			editor: "finder",
		};
		request.githubConnection.mockResolvedValue({
			...status,
			generation: 2,
			login: "rafa",
		});
		request.githubRepositories.mockResolvedValue({ items: [two] });
		render(<Palette />);
		await screen.findByRole("button", { name: /Mostrar no Finder/ });
		expect(request.githubRepositories).toHaveBeenCalledExactlyOnceWith(
			expect.objectContaining({ scope: { kind: "all" } }),
		);
		expect(screen.queryByText("private-team")).toBeNull();
	},
);

it("renders GitHub Markdown without executing unsafe HTML", async () => {
	request.githubPreview.mockResolvedValue({
		readme: [
			"# Atlas",
			"- **Instalar**",
			"| Nome |\n| --- |\n| Aleph |",
			"~~~ts\nArray<T>\n~~~",
			"[Guia](docs/start.md) [ruim](javascript:alert) ![badge](javascript:bad)",
			'<h2 onclick="bad()">Exemplo</h2><img src="file:///tmp/a"><script>bad()</script>',
		].join("\n\n"),
	});
	request.openUrl.mockResolvedValue(undefined);
	render(<Palette />);
	await screen.findByRole("heading", { name: "Atlas" });
	expect(screen.getByRole("cell")).toHaveTextContent("Aleph");
	expect(screen.getByText("Instalar").closest("li strong")).toBeTruthy();
	expect(screen.getByText("Array<T>").closest("pre")).toBeTruthy();
	const heading = screen.getByRole("heading", { name: "Exemplo" });
	expect(heading).not.toHaveAttribute("onclick");
	expect(heading.closest("aside")?.querySelector("img, script")).toBeNull();
	expect(screen.queryByRole("link", { name: "ruim" })).toBeNull();
	await userEvent.click(screen.getByRole("link", { name: "Guia" }));
	expect(request.openUrl).toHaveBeenCalledWith({
		url: "https://github.com/lume/atlas/blob/main/docs/start.md",
	});
});

it("keeps linked badges and resolves repository images without forwarding unsafe attributes", async () => {
	request.githubRepositories.mockResolvedValue({
		items: [{ ...one, info: { ...one.info, private: false } }],
	});
	request.githubPreview.mockResolvedValue({
		readme: [
			"[![CI](https://img.shields.io/badge/CI-ok-green)](https://example.org/build)",
			'<p align="center"><img src="./docs/my logo.png" width="88" alt="Logo" onerror="bad()" style="position:fixed"></p>',
			"![Tela](/assets/app.png)",
			"![Exemplo](https://github.com/org/demo/blob/main/example.png?raw=true)",
		].join("\n\n"),
	});
	render(<Palette />);
	const badge = await screen.findByRole("img", { name: "CI" });
	expect(badge).toHaveAttribute(
		"src",
		"https://img.shields.io/badge/CI-ok-green",
	);
	expect(badge).toHaveAttribute("referrerpolicy", "no-referrer");
	expect(badge.closest("a")).toHaveAttribute(
		"href",
		"https://example.org/build",
	);
	const logo = screen.getByAltText("Logo");
	expect(logo).toHaveAttribute(
		"src",
		"https://raw.githubusercontent.com/lume/atlas/main/docs/my%20logo.png",
	);
	expect(logo).toHaveAttribute("width", "88");
	expect(logo).not.toHaveAttribute("onerror");
	expect(logo).not.toHaveAttribute("style");
	expect(screen.getByAltText("Tela")).toHaveAttribute(
		"src",
		"https://raw.githubusercontent.com/lume/atlas/main/assets/app.png",
	);
	expect(screen.getByAltText("Exemplo")).toHaveAttribute(
		"src",
		"https://raw.githubusercontent.com/org/demo/main/example.png?raw=true",
	);
});
it("loads private assets through the selected repository ref", async () => {
	request.githubPreview.mockResolvedValue({
		readme: "![Logo](images/logo.png)",
	});
	request.githubReadmeImage.mockResolvedValue("data:image/png;base64,AQ==");
	render(<Palette />);
	await waitFor(() =>
		expect(screen.getByAltText("Logo")).toHaveAttribute(
			"src",
			"data:image/png;base64,AQ==",
		),
	);
	expect(request.githubReadmeImage).toHaveBeenCalledWith({
		ref: "r1",
		path: "images/logo.png",
	});
});

it("moves the preview with arrow keys and drops late README responses", async () => {
	const slow = Promise.withResolvers<RepoPreview>();
	request.githubPreview.mockReturnValueOnce(slow.promise);
	render(<Palette />);
	await waitFor(() =>
		expect(request.githubPreview).toHaveBeenCalledWith({ ref: "r1" }),
	);
	await userEvent.click(screen.getByRole("textbox"));
	await userEvent.keyboard("{ArrowDown}");
	await screen.findByText("Introdução");
	await act(async () => slow.resolve({ readme: "Desatualizado" }));
	expect(screen.queryByText("Desatualizado")).toBeNull();
	await userEvent.keyboard("{Enter}");
	expect(request.githubProject).toHaveBeenCalledWith(
		{ ref: "r2", action: "open" },
		expect.anything(),
	);
});
it("shows the final directory and only starts after confirmation", async () => {
	request.githubProject.mockResolvedValue({
		ticket: "t",
		path: "/tmp/atlas",
		kind: "clone",
	});
	render(<Palette />);
	await userEvent.click(await screen.findByRole("button", { name: /Clonar…/ }));
	expect(await screen.findByText("/tmp/atlas")).toBeVisible();
	expect(request.githubConfirmProject).not.toHaveBeenCalled();
	request.githubConfirmProject.mockResolvedValue({
		state: "running",
		id: "job",
		path: "/tmp/atlas",
		message: "Clonando…",
	});
	request.githubCloneState.mockResolvedValue({
		state: "done",
		id: "job",
		path: "/tmp/atlas",
		message: "Concluído",
	});
	request.githubRepositories.mockResolvedValue({
		items: [two, { ...one, path: "/tmp/atlas" }],
	});
	await userEvent.click(screen.getByRole("button", { name: "Clonar" }));
	expect(request.githubConfirmProject).toHaveBeenCalledWith({ ticket: "t" });
	await screen.findByRole(
		"button",
		{ name: /Abrir no VS Code/ },
		{ timeout: 2500 },
	);
	expect(
		screen.getByRole("button", { name: one.name, current: true }),
	).toBeVisible();
	expect(request.githubProject).toHaveBeenCalledTimes(1);
});
it("guards stale results and retains the query across scopes", async () => {
	render(<Palette />);
	await screen.findByRole("button", { name: /Clonar…/ });
	request.githubRepositories.mockReturnValue(new Promise(() => {}));
	await userEvent.type(screen.getByRole("textbox"), "abc{Enter}");
	expect(screen.queryByRole("button", { name: /Clonar…/ })).toBeNull();
	expect(request.githubProject).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole("button", { name: "Stars" }));
	await waitFor(() =>
		expect(request.githubRepositories).toHaveBeenLastCalledWith(
			expect.objectContaining({ scope: { kind: "stars" }, query: "abc" }),
		),
	);
});
it("continues beyond an empty page without claiming there were no matches", async () => {
	request.githubRepositories.mockResolvedValueOnce({
		items: [],
		cursor: "more",
	});
	render(<Palette />);
	await userEvent.click(
		await screen.findByRole("button", { name: /Buscar mais/ }),
	);
	expect(request.githubRepositories).toHaveBeenLastCalledWith(
		expect.objectContaining({ cursor: "more" }),
	);
	await screen.findByRole("button", { name: /Clonar…/ });
});
it("keeps search and focus after cancelling directory selection", async () => {
	render(<Palette />);
	await userEvent.type(screen.getByRole("textbox"), "atlas");
	await userEvent.click(await screen.findByRole("button", { name: /Clonar…/ }));
	expect(screen.getByRole("textbox")).toHaveValue("atlas");
	expect(screen.getByRole("textbox")).toHaveFocus();
});
it("clears private results and old actions while rechecking the account", async () => {
	render(<Palette />);
	await screen.findByRole("button", { name: /Clonar…/ });
	const gate = Promise.withResolvers<typeof status>();
	request.githubConnection.mockReturnValueOnce(gate.promise);
	act(() => shown.current());
	expect(screen.queryByRole("button", { name: /Clonar…/ })).toBeNull();
	request.githubRepositories.mockResolvedValue({ items: [] });
	await act(async () =>
		gate.resolve({ ...status, login: "rafa", generation: 2 }),
	);
	await screen.findByText("@rafa");
	expect(screen.queryByText("lume/atlas")).toBeNull();
});
it("offers the active CLI account from the public Stars tab", async () => {
	request.githubConnection.mockResolvedValueOnce({
		...status,
		mode: "public",
		login: undefined,
		ghLogin: "marina",
	});
	render(<Palette />);
	await screen.findByRole("button", { name: "Conectar" });
	await userEvent.click(screen.getByRole("button", { name: "Stars" }));
	await userEvent.click(await screen.findByText("Usar @marina do GitHub CLI"));
	expect(request.githubConnection).toHaveBeenCalledWith({ action: "gh" });
	await screen.findByText("@marina");
});
it("restores an interrupted clone alert after returning to the plugin", async () => {
	request.githubCloneState.mockResolvedValue({
		state: "error",
		id: "failed",
		message: "Clonagem cancelada.",
		path: "/tmp/partial",
	});
	const { unmount } = render(<Palette />);
	await screen.findByText("Clonagem cancelada.");
	await userEvent.click(screen.getByRole("button", { name: "Dispensar" }));
	unmount();
	render(<Palette />);
	await screen.findByText("@marina");
	expect(screen.queryByText("Clonagem cancelada.")).toBeNull();
});
it("discards a private preview and confirmation on a backend account change", async () => {
	request.githubProject.mockResolvedValue({
		ticket: "t",
		path: "/tmp/atlas",
		kind: "clone",
	});
	render(<Palette />);
	await userEvent.click(await screen.findByRole("button", { name: "Stars" }));
	await screen.findByText("Introdução");
	await userEvent.click(screen.getByRole("button", { name: /Clonar…/ }));
	await screen.findByRole("dialog");
	const gate = Promise.withResolvers<typeof status>();
	request.githubConnection.mockReturnValueOnce(gate.promise);
	changed(2);
	expect(screen.queryByRole("dialog")).toBeNull();
	expect(screen.queryByText("Introdução")).toBeNull();
	expect(screen.queryByText("/tmp/atlas")).toBeNull();
	request.githubRepositories.mockResolvedValue({ items: [] });
	await act(async () =>
		gate.resolve({ ...status, generation: 2, login: "rafa" }),
	);
	await waitFor(() =>
		expect(request.githubRepositories).toHaveBeenLastCalledWith(
			expect.objectContaining({ generation: 2, scope: { kind: "all" } }),
		),
	);
	expect(request.githubConfirmProject).not.toHaveBeenCalled();
});
it("rechecks a stale pending account read without loading its results", async () => {
	const gate = Promise.withResolvers<typeof status>();
	request.githubConnection
		.mockReturnValueOnce(gate.promise)
		.mockResolvedValueOnce({ ...status, generation: 2, login: "rafa" });
	render(<Palette />);
	changed(2);
	await act(async () => gate.resolve(status));
	await screen.findByText("@rafa");
	await screen.findByRole("button", { name: one.name });
	changed(1);
	changed(2);
	expect(request.githubConnection).toHaveBeenCalledTimes(2);
	expect(request.githubRepositories).toHaveBeenCalledTimes(1);
	expect(request.githubRepositories).toHaveBeenCalledWith(
		expect.objectContaining({ generation: 2 }),
	);
});
it("keeps selection on page two and refreshes all pages atomically after linking", async () => {
	request.githubRepositories
		.mockResolvedValueOnce({ items: [two], cursor: "next" })
		.mockResolvedValueOnce({ items: [one] });
	request.githubProject.mockResolvedValue({
		ticket: "t",
		path: "/tmp/atlas",
		kind: "link",
	});
	request.githubConfirmProject.mockResolvedValue(null);
	render(<Palette />);
	await userEvent.click(
		await screen.findByRole("button", { name: /Buscar mais/ }),
	);
	await userEvent.click(await screen.findByRole("button", { name: one.name }));
	await userEvent.click(
		screen.getByRole("button", { name: "Já tenho um clone" }),
	);
	const second = Promise.withResolvers<Page<RepoRow>>();
	request.githubRepositories
		.mockResolvedValueOnce({ items: [two], cursor: "updated" })
		.mockReturnValueOnce(second.promise);
	await userEvent.click(
		await screen.findByRole("button", { name: "Vincular" }),
	);
	await waitFor(() =>
		expect(request.githubRepositories).toHaveBeenLastCalledWith(
			expect.objectContaining({ cursor: "updated" }),
		),
	);
	expect(
		screen.queryByRole("button", { name: two.name, current: true }),
	).toBeNull();
	await act(async () =>
		second.resolve({
			items: [{ ...one, ref: "fresh", path: "/tmp/atlas" }],
		}),
	);
	expect(
		screen.getByRole("button", { name: one.name, current: true }),
	).toBeVisible();
	expect(screen.getByRole("button", { name: two.name })).toBeVisible();
	await userEvent.click(
		screen.getByRole("button", { name: /Abrir no VS Code/ }),
	);
	expect(request.githubProject).toHaveBeenLastCalledWith(
		{ ref: "fresh", action: "open" },
		expect.anything(),
	);
});
it("resumes polling when the plugin reopens before confirmation finishes", async () => {
	request.githubProject.mockResolvedValue({
		ticket: "t",
		path: "/tmp/atlas",
		kind: "clone",
	});
	const gate = Promise.withResolvers<CloneState>();
	request.githubConfirmProject.mockReturnValueOnce(gate.promise);
	const { unmount } = render(<Palette />);
	await userEvent.click(await screen.findByRole("button", { name: /Clonar…/ }));
	await userEvent.click(await screen.findByRole("button", { name: "Clonar" }));
	unmount();
	render(<Palette />);
	await screen.findByText("@marina");
	const job: CloneState = {
		id: "pending",
		state: "running",
		path: "/tmp/atlas",
		message: "Clonando…",
	};
	request.githubCloneState.mockResolvedValue({
		...job,
		message: "Recebendo objetos",
	});
	await act(async () => gate.resolve(job));
	await screen.findByText("Recebendo objetos");
	await userEvent.click(screen.getByRole("button", { name: "Cancelar" }));
	expect(request.githubCloneState).toHaveBeenCalledWith({ cancel: "pending" });
});

it("uses the configured scope and local opener, ignoring private defaults when disconnected", async () => {
	preferences.current = { scope: "stars", editor: "finder" };
	request.githubRepositories.mockResolvedValue({ items: [two] });
	render(<Palette />);
	await screen.findByRole("button", { name: two.name });
	expect(request.githubRepositories).toHaveBeenCalledWith(
		expect.objectContaining({ scope: { kind: "stars" } }),
	);
	await userEvent.click(screen.getByRole("textbox"));
	await userEvent.keyboard("{Enter}");
	expect(request.githubProject).toHaveBeenCalledWith(
		{ ref: "r2", action: "finder" },
		expect.anything(),
	);
	request.githubConnection.mockResolvedValue({
		...status,
		mode: "public",
		login: undefined,
		generation: 2,
	});
	changed(2);
	await waitFor(() =>
		expect(request.githubRepositories).toHaveBeenLastCalledWith(
			expect.objectContaining({ scope: { kind: "all" }, generation: 2 }),
		),
	);
});
