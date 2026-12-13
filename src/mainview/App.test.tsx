import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import App from "./App";

const { request, settings } = vi.hoisted(() => ({
	request: {
		listApps: vi.fn(),
		paletteUsage: vi.fn(),
		recordPaletteUse: vi.fn(),
		revealApp: vi.fn(),
		getAppIcon: vi.fn(),
		openApp: vi.fn(),
		openUrl: vi.fn(),
		listChromeBookmarks: vi.fn(),
		resizeWindow: vi.fn(),
		githubGetTokenStatus: vi.fn(),
		githubConnection: vi.fn(),
		githubCloneState: vi.fn(),
		githubRepositories: vi.fn(),
		agentListSkills: vi.fn(),
		agentExtensionInventory: vi.fn(),
		agentMcpList: vi.fn(),
		agentExtensionCapabilities: vi.fn(),
		agentExtensionCommands: vi.fn(),
		claudeListSessions: vi.fn(),
		claudeOpenChat: vi.fn(),
		claudeCreateSession: vi.fn(),
		claudeListSupportedModels: vi.fn(),
		codexListModels: vi.fn(),
	},
	settings: {
		plugins: { enabledOrder: ["general", "github", "claude", "codex"] },
		claude: { model: "sonnet" },
		codex: { model: "default" },
		github: { customFilters: [] },
	},
}));
vi.mock("./providers/rpc", () => ({
	rpc: { request },
	onGithubConnectionChange: () => () => {},
	setClaudeSessionsUpdateHandler: vi.fn(),
}));
vi.mock("./settings/settings-context", () => ({
	SettingsProvider: ({ children }: { children: React.ReactNode }) => children,
	useSettings: () => ({
		settings,
		enabledOrder: settings.plugins.enabledOrder,
		codexSettings: settings.codex,
		isOpen: false,
		analyticsSettings: { consentGiven: false },
		openDialog: vi.fn(),
	}),
}));
vi.mock("./settings/settings-dialog", () => ({
	SettingsDialog: () => null,
	SettingsPanel: () => <div data-testid="settings-panel" />,
}));
vi.mock("./analytics", () => ({
	initRendererAnalytics: vi.fn(),
	shutdownRendererAnalytics: vi.fn(),
}));
vi.mock("./hooks/use-window-shown", () => ({ useWindowShown: vi.fn() }));

beforeEach(() => {
	vi.resetAllMocks();
	request.paletteUsage.mockResolvedValue({ enabled: true, scores: {} });
	request.openApp.mockResolvedValue(true);
	request.listApps.mockResolvedValue([
		{ name: "Safari", path: "/Applications/Safari.app", usageId: "safari" },
		{ name: "Slack", path: "/Applications/Slack.app" },
	]);
	request.getAppIcon.mockResolvedValue({ icon: null });
	request.openUrl.mockResolvedValue(true);
	request.listChromeBookmarks.mockResolvedValue({ bookmarks: [] });
	request.resizeWindow.mockResolvedValue(true);
	request.githubGetTokenStatus.mockResolvedValue({ hasToken: false });
	request.githubConnection.mockResolvedValue({ mode: "public", generation: 1 });
	request.githubCloneState.mockResolvedValue(null);
	request.githubRepositories.mockResolvedValue({ items: [] });
	request.agentListSkills.mockResolvedValue([]);
	request.agentExtensionInventory.mockResolvedValue({
		installed: [],
		nativePlugins: [],
		builtins: [],
	});
	request.agentMcpList.mockResolvedValue([]);
	request.agentExtensionCapabilities.mockResolvedValue([]);
	request.agentExtensionCommands.mockResolvedValue([]);
	request.claudeListSessions.mockResolvedValue([
		{
			id: "one",
			title: "Primeira conversa",
			projectId: "project",
			updatedAt: new Date().toISOString(),
		},
		{
			id: "two",
			title: "Segunda conversa",
			projectId: "project",
			updatedAt: new Date().toISOString(),
		},
	]);
	request.claudeListSupportedModels.mockResolvedValue({
		models: [{ value: "sonnet", displayName: "Sonnet", description: "" }],
	});
	request.codexListModels.mockResolvedValue({
		models: [
			{ value: "default", displayName: "Padrão do Codex", description: "" },
		],
	});
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe("Palette keyboard navigation", () => {
	test("Geral starts with enough height to show the mode bar and search", async () => {
		render(<App />);
		await waitFor(() =>
			expect(request.resizeWindow).toHaveBeenCalledWith({
				height: 440,
				width: 630,
			}),
		);
	});

	test("Tab follows controls and arrows move through plugins without entering the prompt", async () => {
		render(<App />);
		const apps = screen.getByRole("tab", { name: "Geral" });
		apps.focus();
		await userEvent.keyboard("{ArrowRight}");
		expect(screen.getByRole("tab", { name: "GitHub" })).toHaveFocus();
		expect(screen.getByRole("tab", { name: "GitHub" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await userEvent.keyboard("{ArrowRight}");
		expect(screen.getByRole("tab", { name: "Claude Code" })).toHaveFocus();
		await userEvent.tab();
		expect(
			screen.getByRole("textbox", { name: "Mensagem para Claude" }),
		).toHaveFocus();
		await userEvent.tab({ shift: true });
		expect(screen.getByRole("tab", { name: "GitHub" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		expect(screen.getByRole("textbox")).toHaveFocus();
		screen.getByRole("tab", { name: "GitHub" }).focus();
		await userEvent.keyboard("{End}");
		expect(screen.getByRole("tab", { name: "Settings" })).toHaveFocus();
		await userEvent.keyboard("{ArrowRight}");
		expect(apps).toHaveFocus();
	});

	test("selecting Settings cancels delayed focus from a provider cycle", async () => {
		const queuedFrames: Array<FrameRequestCallback> = [];
		vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
			queuedFrames.push(callback);
			return queuedFrames.length;
		});
		const cancel = vi
			.spyOn(window, "cancelAnimationFrame")
			.mockImplementation(() => {});
		render(<App />);
		await userEvent.click(screen.getByRole("tab", { name: "Claude Code" }));
		const prompt = screen.getByRole("textbox", {
			name: "Mensagem para Claude",
		});
		prompt.focus();

		await userEvent.keyboard("{Shift>}{Tab}{/Shift}");
		const settings = screen.getByRole("tab", { name: "Settings" });
		screen.getByRole("tab", { name: "GitHub" }).focus();
		await userEvent.keyboard("{End}");

		expect(settings).toHaveFocus();
		expect(cancel).toHaveBeenCalled();
		for (const callback of queuedFrames) callback(performance.now());
		expect(settings).toHaveFocus();
	});

	test("Settings tab displays the shared settings panel and resizes the app", async () => {
		render(<App />);
		await userEvent.click(screen.getByRole("tab", { name: "Settings" }));

		expect(screen.getByTestId("settings-panel")).toBeInTheDocument();
		expect(screen.getByRole("tab", { name: "Settings" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await waitFor(() =>
			expect(request.resizeWindow).toHaveBeenCalledWith({
				height: 760,
				width: 1080,
			}),
		);
	});
	test("Ctrl+Tab switches plugins from the composer in both directions", async () => {
		render(<App />);
		await userEvent.click(screen.getByRole("tab", { name: "Claude Code" }));
		const prompt = screen.getByRole("textbox", {
			name: "Mensagem para Claude",
		});
		prompt.focus();
		await userEvent.keyboard("{Control>}{Tab}{/Control}");
		expect(screen.getByRole("tab", { name: "Codex" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await userEvent.keyboard("{Control>}{Shift>}{Tab}{/Shift}{/Control}");
		expect(screen.getByRole("tab", { name: "Claude Code" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
	});
	test("Ctrl+Tab from the tab bar focuses the newly selected plugin's input", async () => {
		render(<App />);
		screen.getByRole("tab", { name: "Geral" }).focus();
		await userEvent.keyboard("{Control>}{Tab}{/Control}");
		expect(screen.getByRole("tab", { name: "GitHub" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		expect(screen.getByRole("textbox")).toHaveFocus();

		await userEvent.tab();
		expect(screen.getByRole("tab", { name: "Claude Code" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		expect(
			screen.getByRole("textbox", { name: "Mensagem para Claude" }),
		).toHaveFocus();
	});
	test("Tab and Shift+Tab cycle every mode in both directions", async () => {
		render(<App />);
		const search = screen.getByRole("textbox");
		search.focus();

		await userEvent.tab();
		expect(screen.getByRole("tab", { name: "GitHub" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		expect(screen.getByRole("textbox")).toHaveFocus();

		await userEvent.tab();
		expect(screen.getByRole("tab", { name: "Claude Code" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		expect(
			screen.getByRole("textbox", { name: "Mensagem para Claude" }),
		).toHaveFocus();

		await userEvent.tab();
		expect(screen.getByRole("tab", { name: "Codex" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		expect(
			screen.getByRole("textbox", { name: "Mensagem para Codex" }),
		).toHaveFocus();

		await userEvent.tab();
		expect(screen.getByRole("tab", { name: "Settings" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await userEvent.tab();
		expect(screen.getByRole("tab", { name: "Geral" })).toHaveAttribute(
			"aria-selected",
			"true",
		);

		await userEvent.tab({ shift: true });
		expect(screen.getByRole("tab", { name: "Settings" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await userEvent.tab({ shift: true });
		expect(screen.getByRole("tab", { name: "Codex" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await userEvent.tab({ shift: true });
		expect(screen.getByRole("tab", { name: "Claude Code" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await userEvent.tab({ shift: true });
		expect(screen.getByRole("tab", { name: "GitHub" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await userEvent.tab({ shift: true });
		expect(screen.getByRole("tab", { name: "Geral" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
	});
	test("arrows reach recent sessions while editing arrows remain in a nonempty prompt", async () => {
		render(<App />);
		await userEvent.click(screen.getByRole("tab", { name: "Claude Code" }));
		const first = await screen.findByRole("button", {
			name: /Primeira conversa/,
		});
		const second = screen.getByRole("button", { name: /Segunda conversa/ });
		const prompt = screen.getByRole("textbox", {
			name: "Mensagem para Claude",
		});
		await userEvent.type(prompt, "duas linhas");
		await userEvent.keyboard("{ArrowDown}");
		expect(prompt).toHaveFocus();
		await userEvent.clear(prompt);
		await userEvent.keyboard("{ArrowDown}");
		expect(first).toHaveFocus();
		await userEvent.keyboard("{ArrowDown}");
		expect(second).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		expect(request.claudeOpenChat).toHaveBeenCalledTimes(1);
		expect(request.claudeCreateSession).not.toHaveBeenCalled();
	});
	test("arrows focus a result and Enter opens it once", async () => {
		render(<App />);
		const search = screen.getByRole("textbox");
		await userEvent.type(search, "Sa");
		const result = await screen.findByRole("button", { name: /Safari/ });
		await userEvent.keyboard("{ArrowDown}");
		expect(result).toHaveFocus();
		expect(screen.getByRole("tab", { name: "Geral" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await userEvent.keyboard("{Enter}");
		expect(request.openApp).toHaveBeenCalledTimes(1);
	});
	test("GitHub filter owns Tab, arrows and Enter instead of palette search", async () => {
		render(<App />);
		await userEvent.click(screen.getByRole("tab", { name: "GitHub" }));
		await userEvent.click(screen.getByRole("button", { name: "Repositórios" }));
		const code = await screen.findByRole("button", { name: /Código/ });
		const menu = screen.getByRole("dialog");
		expect(menu).toHaveAttribute("data-align", "end");
		expect(menu).toHaveClass("overflow-y-auto");
		code.focus();
		await userEvent.keyboard("{ArrowDown}");
		expect(screen.getByRole("button", { name: /Issues/ })).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		expect(screen.getByRole("button", { name: "Issues" })).toBeInTheDocument();
		expect(screen.getByRole("tab", { name: "GitHub" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
	});
	test("model and Skills selectors can be opened and closed entirely by keyboard", async () => {
		request.agentListSkills.mockResolvedValue([
			{
				id: "review",
				name: "review",
				description: "Revisão",
				source: { kind: "github" },
				defaultFor: [],
			},
			{
				id: "debug",
				name: "debug",
				description: "Depuração",
				source: { kind: "github" },
				defaultFor: [],
			},
		]);
		render(<App />);
		await userEvent.click(screen.getByRole("tab", { name: "Claude Code" }));
		const prompt = screen.getByRole("textbox", {
			name: "Mensagem para Claude",
		});
		await userEvent.click(prompt);
		await userEvent.tab();
		expect(
			screen.getByRole("button", { name: "Selecionar modelo" }),
		).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		expect(await screen.findByRole("combobox")).toHaveFocus();
		await userEvent.keyboard("{ArrowDown}{Enter}");
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
		await userEvent.tab();
		const resources = screen.getByRole("button", {
			name: "Configurar recursos da conversa",
		});
		expect(resources).toHaveFocus();
		await userEvent.keyboard("{Enter}");
		const skills = await screen.findByRole("button", {
			name: /Configurar Skills da conversa/,
		});
		skills.focus();
		await userEvent.keyboard("{Enter}");
		const review = await screen.findByRole("checkbox", { name: "Usar review" });
		for (let i = 0; i < 14 && document.activeElement !== review; i++)
			await userEvent.tab();
		expect(review).toHaveFocus();
		await userEvent.keyboard(" ");
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(resources).toHaveFocus());
		await waitFor(() =>
			expect(request.resizeWindow).toHaveBeenLastCalledWith({
				height: 540,
				width: 630,
			}),
		);
		expect(request.resizeWindow).toHaveBeenCalledWith({
			height: 760,
			width: 1080,
		});

		expect(request.claudeCreateSession).not.toHaveBeenCalled();
		expect(screen.getByRole("tab", { name: "Claude Code" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
	});
	test("IME and modified arrows do not navigate away from search", () => {
		render(<App />);
		const search = screen.getByRole("textbox");
		search.focus();
		fireEvent.keyDown(search, { key: "ArrowDown", isComposing: true });
		fireEvent.keyDown(search, { key: "ArrowDown", metaKey: true });
		expect(search).toHaveFocus();
	});
	test("opens and filters actions, restores focus and only learns successful primary actions", async () => {
		render(<App />);
		const input = screen.getByRole("textbox");
		await userEvent.type(input, "sa");
		await screen.findByText("Safari");
		await userEvent.keyboard("{Meta>}k{/Meta}");
		expect(await screen.findByRole("dialog")).toBeInTheDocument();
		await userEvent.keyboard("{Escape}");
		await waitFor(() => expect(input).toHaveFocus());
		expect(input).toHaveValue("sa");
		await userEvent.click(screen.getByRole("button", { name: /Ações/ }));
		const filter = await screen.findByRole("combobox");
		await userEvent.type(filter, "Finder");
		await userEvent.keyboard("{Enter}");
		expect(request.revealApp).toHaveBeenCalledWith({
			path: "/Applications/Safari.app",
		});
		expect(request.recordPaletteUse).not.toHaveBeenCalled();
		expect(request.openApp).not.toHaveBeenCalled();
	});
	test("preserves a failed action and prevents double dispatch and stale clearing", async () => {
		request.openApp.mockResolvedValueOnce(false);
		render(<App />);
		const input = screen.getByRole("textbox");
		await userEvent.type(input, "sa");
		await screen.findByText("Safari");
		await userEvent.keyboard("{Enter}");
		expect(await screen.findByRole("alert")).toHaveTextContent(
			/Tente novamente/,
		);
		expect(input).toHaveValue("sa");
		expect(request.recordPaletteUse).not.toHaveBeenCalled();
		const deferred = Promise.withResolvers<boolean>();
		request.openApp.mockReturnValueOnce(deferred.promise);
		await userEvent.keyboard("{Enter}{Enter}");
		expect(request.openApp).toHaveBeenCalledTimes(2);
		await userEvent.clear(input);
		await userEvent.type(input, "sl");
		deferred.resolve(true);
		await waitFor(() =>
			expect(request.recordPaletteUse).toHaveBeenCalledWith({
				id: "safari",
				abbreviation: "sa",
			}),
		);
		expect(input).toHaveValue("sl");
		expect(await screen.findByText("Slack")).toBeInTheDocument();
	});
	test("reflects the calculator action and keeps the expression if clipboard access fails", async () => {
		const writeText = vi.fn().mockRejectedValue(new Error("denied"));
		Object.defineProperty(navigator, "clipboard", {
			value: { writeText },
			configurable: true,
		});
		render(<App />);
		const input = screen.getByRole("textbox");
		await userEvent.type(input, "2+3");
		await screen.findByText("5");
		expect(screen.getByText("↵ copiar valor")).toBeInTheDocument();
		await userEvent.keyboard("{Enter}");
		await screen.findByRole("alert");
		expect(input).toHaveValue("2+3");
		expect(writeText).toHaveBeenCalledWith("5");
		expect(request.recordPaletteUse).not.toHaveBeenCalled();
	});
});
