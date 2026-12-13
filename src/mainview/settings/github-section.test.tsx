import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { GitHubSection } from "./github-section";

function deferredResult<T>() {
	let resolve!: (v: T) => void;
	const promise = new Promise<T>((r) => {
		resolve = r;
	});
	return { promise, resolve };
}
const mocks = vi.hoisted(() => ({
	request: {
		githubConnection: vi.fn(),
		githubSetToken: vi.fn(),
		githubDeleteToken: vi.fn(),
		githubChoices: vi.fn(),
		githubChooseDirectory: vi.fn(),
		githubInvalidateCache: vi.fn(),
	},
	update: vi.fn(),
	updateFilters: vi.fn(),
	listen: vi.fn(),
}));
vi.mock("../providers/rpc", () => ({
	rpc: { request: mocks.request },
	onGithubConnectionChange: mocks.listen,
}));
vi.mock("./settings-context", () => ({
	useSettings: () => ({
		repositorySettings: { editor: "finder", directory: "/Users/dev/Projects" },
		updateRepositorySettings: mocks.update,
		customFilters: [
			{
				id: "1",
				name: "Trabalho",
				kind: "team-repos",
				org: "example",
				team: "apps",
			},
		],
		updateCustomFilters: mocks.updateFilters,
	}),
}));
vi.mock("./custom-filter-dialog", () => ({ CustomFilterDialog: () => null }));
const account = {
	mode: "gh",
	ghInstalled: true,
	ghLogin: "maria",
	login: "maria",
	generation: 1,
	hasToken: true,
};
beforeEach(() => {
	vi.resetAllMocks();
	mocks.listen.mockReturnValue(() => {});
	mocks.request.githubConnection.mockResolvedValue(account);
	mocks.request.githubInvalidateCache.mockResolvedValue(true);
});
it("disconnects without deleting a saved token", async () => {
	const user = userEvent.setup();
	render(<GitHubSection />);
	await screen.findByText("@maria");
	mocks.request.githubConnection.mockResolvedValueOnce({
		...account,
		mode: "public",
		login: undefined,
		generation: 2,
	});
	await user.click(screen.getByRole("button", { name: "Desconectar" }));
	expect(await screen.findByText("Busca pública")).toBeVisible();
	expect(mocks.request.githubConnection).toHaveBeenLastCalledWith({
		action: "public",
	});
	expect(mocks.request.githubDeleteToken).not.toHaveBeenCalled();
	await user.click(screen.getByRole("button", { name: "Excluir" }));
	await user.keyboard("{Escape}");
	expect(mocks.request.githubDeleteToken).not.toHaveBeenCalled();
});
it("clears the token before the validation response and recovers from failures", async () => {
	const user = userEvent.setup();
	render(<GitHubSection />);
	await user.click(await screen.findByRole("button", { name: "Substituir" }));
	const input = screen.getByLabelText(/Personal Access Token/);
	await user.type(input, "test-token");
	const deferred = deferredResult<{ ok: boolean }>();
	mocks.request.githubSetToken.mockReturnValueOnce(deferred.promise);
	await user.click(screen.getByRole("button", { name: "Salvar e conectar" }));
	expect(input).toHaveValue("");
	expect(input).toBeDisabled();
	deferred.resolve({ ok: false });
	expect(await screen.findByRole("alert")).toHaveTextContent(
		"Falha ao validar",
	);
	expect(input).toBeEnabled();
});
it("doesn't display choices from an old account after disconnecting", async () => {
	const user = userEvent.setup();
	const deferred = deferredResult<{
		items: { value: string; label: string }[];
	}>();
	mocks.request.githubChoices.mockReturnValueOnce(deferred.promise);
	render(<GitHubSection tab="repositories" />);
	const scope = screen.getByLabelText("Origem inicial");
	await waitFor(() => expect(scope).toBeEnabled());
	await user.selectOptions(scope, "list");
	await waitFor(() =>
		expect(mocks.request.githubChoices).toHaveBeenCalledWith({
			kind: "list",
			generation: 1,
			cursor: undefined,
		}),
	);
	mocks.request.githubConnection.mockResolvedValueOnce({
		mode: "public",
		generation: 2,
	});
	await act(async () => {
		mocks.listen.mock.calls[0][0](2);
	});
	deferred.resolve({ items: [{ value: "private", label: "Confidencial" }] });
	await waitFor(() => expect(scope).toHaveValue("all"));
	expect(screen.getByRole("option", { name: "Listas" })).toBeDisabled();
	expect(screen.queryByText("Confidencial")).not.toBeInTheDocument();
	expect(mocks.update).not.toHaveBeenCalled();
});
it("discards a pending organization edit when the connected account changes", async () => {
	const user = userEvent.setup();
	render(<GitHubSection tab="repositories" />);
	const scope = screen.getByLabelText("Origem inicial");
	await waitFor(() => expect(scope).toBeEnabled());
	await user.selectOptions(scope, "org");
	await user.type(screen.getByLabelText("Organização"), "private-team");
	mocks.request.githubConnection.mockResolvedValueOnce({
		...account,
		generation: 2,
		login: "rafa",
	});
	await act(async () => {
		mocks.listen.mock.calls[0][0](2);
	});
	expect(screen.getByLabelText("Origem inicial")).toHaveValue("all");
	await user.selectOptions(screen.getByLabelText("Origem inicial"), "org");
	expect(screen.getByLabelText("Organização")).toHaveValue("");
	expect(mocks.update).not.toHaveBeenCalled();
});

it("associates a selected Stars list with the active login", async () => {
	const user = userEvent.setup();
	mocks.request.githubChoices.mockResolvedValue({
		items: [{ value: "id1", label: "Favoritos" }],
	});
	render(<GitHubSection tab="repositories" />);
	const scope = screen.getByLabelText("Origem inicial");
	await waitFor(() => expect(scope).toBeEnabled());
	await user.selectOptions(scope, "list");
	await screen.findByRole("option", { name: "Favoritos" });
	await user.selectOptions(screen.getByLabelText("Lista de Stars"), "id1");
	expect(mocks.update).toHaveBeenCalledWith({
		scope: "list",
		list: "id1",
		scopeLogin: "maria",
	});
});

it("updates just the edited preference and ignores a cancelled directory picker", async () => {
	const user = userEvent.setup();
	render(<GitHubSection tab="repositories" />);
	const scope = screen.getByLabelText("Origem inicial");
	await waitFor(() => expect(scope).toBeEnabled());
	await user.selectOptions(scope, "org");
	expect(mocks.update).not.toHaveBeenCalled();
	await user.type(screen.getByLabelText("Organização"), "meu-time");
	await user.click(screen.getByRole("button", { name: "Aplicar" }));
	expect(mocks.update).toHaveBeenCalledWith({
		scope: "org",
		organization: "meu-time",
		scopeLogin: "maria",
	});
	await user.selectOptions(
		screen.getByLabelText("Abrir projetos com"),
		"vscode",
	);
	expect(mocks.update).toHaveBeenLastCalledWith({
		editor: "vscode",
	});
	mocks.request.githubChooseDirectory
		.mockResolvedValueOnce(null)
		.mockResolvedValueOnce("/Projects");
	const choose = screen.getByRole("button", { name: "Escolher pasta" });
	await user.click(choose);
	expect(mocks.update).toHaveBeenCalledTimes(2);
	await user.click(choose);
	expect(mocks.update).toHaveBeenLastCalledWith({
		directory: "/Projects",
	});
});
it("only deletes a filter on confirmation and does not probe GitHub on the filters tab", async () => {
	render(<GitHubSection tab="filters" />);
	fireEvent.click(screen.getByRole("button", { name: "Excluir Trabalho" }));
	expect(mocks.updateFilters).not.toHaveBeenCalled();
	fireEvent.click(screen.getByRole("button", { name: "Excluir filtro" }));
	expect(mocks.updateFilters).toHaveBeenCalledWith([]);
	expect(mocks.request.githubConnection).not.toHaveBeenCalled();
});
