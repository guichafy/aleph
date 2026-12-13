import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import App from "./App";
import {
	type SessionMeta,
	setClaudeSessionsUpdateHandler,
} from "./providers/rpc";

const { request, settings, openDialog } = vi.hoisted(() => ({
	openDialog: vi.fn(),
	request: {
		listApps: vi.fn(),
		paletteUsage: vi.fn(),
		recordPaletteUse: vi.fn(),
		revealApp: vi.fn(),
		getAppIcon: vi.fn(),
		openApp: vi.fn(),
		openUrl: vi.fn(),
		listChromeBookmarks: vi.fn(),
		hidePalette: vi.fn(),
		resizeWindow: vi.fn(),
		githubGetTokenStatus: vi.fn(),
		githubFetchSearch: vi.fn(),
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
		devinGetAuthStatus: vi.fn(),
		devinListModels: vi.fn(),
	},
	settings: {
		plugins: { enabledOrder: ["general", "github", "claude", "codex"] },
		local: { gh: true, sess: true },
		claude: { model: "sonnet" },
		codex: { model: "default" },
		devin: { model: "default" },
		github: { customFilters: [] },
	},
}));
vi.mock("./providers/rpc", () => ({
	rpc: { request },
	onGithubConnectionChange: () => () => {},
	setClaudeSessionsUpdateHandler: vi.fn(),
	setDevinComposerHandler: vi.fn(),
}));
vi.mock("./settings/settings-context", () => ({
	SettingsProvider: ({ children }: { children: React.ReactNode }) => children,
	useSettings: () => ({
		settings,
		enabledOrder: settings.plugins.enabledOrder,
		codexSettings: settings.codex,
		isOpen: false,
		localSettings: settings.local,
		closeDialog: vi.fn(),
		analyticsSettings: { consentGiven: false },
		openDialog,
	}),
}));
vi.mock("./settings/settings-dialog", () => ({
	SettingsDialog: () => null,
	SettingsPanel: ({ onTryPalette }: { onTryPalette: (id: string) => void }) => (
		<div data-testid="settings-panel">
			<button type="button" onClick={() => onTryPalette("claude")}>
				Testar paleta
			</button>
			<input aria-label="Buscar ajustes" />
		</div>
	),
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
	request.hidePalette.mockResolvedValue(true);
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
	settings.plugins.enabledOrder = ["general", "github", "claude", "codex"];
	settings.local = { gh: true, sess: true };
	vi.restoreAllMocks();
});

describe("Palette keyboard navigation", () => {
	test("Escape hides the empty palette and ignores composition and modifiers", async () => {
		render(<App />);
		const input = screen.getByRole("textbox");
		input.focus();
		fireEvent.keyDown(input, { key: "Escape", isComposing: true });
		fireEvent.keyDown(input, { key: "Escape", metaKey: true });
		expect(request.hidePalette).not.toHaveBeenCalled();
		await userEvent.keyboard("{Escape}");
		expect(request.hidePalette).toHaveBeenCalledTimes(1);
	});

	test.each(["Busca local", "GitHub"])(
		"Escape hides %s without clearing the query",
		async (name) => {
			render(<App />);
			await userEvent.click(screen.getByRole("tab", { name }));
			const input = screen.getByRole("textbox");
			await userEvent.type(input, "sa{Escape}");
			expect(request.hidePalette).toHaveBeenCalledTimes(1);
			expect(input).toHaveValue("sa");
		},
	);

	test("reaches Devin with all five plugins and resumes the selected local conversation", async () => {
		settings.plugins.enabledOrder.push("devin");
		request.devinGetAuthStatus.mockResolvedValue({
			status: "not-authenticated",
			isolated: true,
		});
		request.devinListModels.mockResolvedValue([]);
		request.claudeListSessions.mockResolvedValue([
			{
				id: "d",
				agent: "devin",
				title: "Frete",
				projectId: "frete",
				updatedAt: new Date().toISOString(),
			},
		]);
		render(<App />);
		await userEvent.click(screen.getByRole("tab", { name: "Devin" }));
		expect(await screen.findByText(/projects\/frete/)).toBeVisible();
		await userEvent.click(
			screen.getByRole("textbox", { name: "Mensagem para Devin" }),
		);
		await userEvent.keyboard("{ArrowDown}{Enter}");
		expect(request.claudeOpenChat).toHaveBeenCalledWith({ sessionId: "d" });
		expect(request.claudeCreateSession).not.toHaveBeenCalled();
	});
	test("Busca local starts with enough height to show the mode bar and search", async () => {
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
		const apps = screen.getByRole("tab", { name: "Busca local" });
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
		expect(screen.getByRole("tab", { name: "Configurações" })).toHaveFocus();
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
		const settings = screen.getByRole("tab", { name: "Configurações" });
		screen.getByRole("tab", { name: "GitHub" }).focus();
		await userEvent.keyboard("{End}");

		expect(settings).toHaveFocus();
		expect(cancel).toHaveBeenCalled();
		for (const callback of queuedFrames) callback(performance.now());
		expect(settings).toHaveFocus();
	});

	test("Settings tab displays the shared settings panel and resizes the app", async () => {
		render(<App />);
		await userEvent.click(screen.getByRole("tab", { name: "Configurações" }));

		expect(screen.getByTestId("settings-panel")).toBeInTheDocument();
		expect(screen.getByRole("tab", { name: "Configurações" })).toHaveAttribute(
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
		screen.getByRole("tab", { name: "Busca local" }).focus();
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
		expect(screen.getByRole("tab", { name: "Configurações" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await userEvent.tab();
		expect(screen.getByRole("tab", { name: "Busca local" })).toHaveAttribute(
			"aria-selected",
			"true",
		);

		await userEvent.tab({ shift: true });
		expect(screen.getByRole("tab", { name: "Configurações" })).toHaveAttribute(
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
		expect(screen.getByRole("tab", { name: "Busca local" })).toHaveAttribute(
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
		expect(screen.getByRole("tab", { name: "Busca local" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await userEvent.keyboard("{Enter}");
		expect(request.openApp).toHaveBeenCalledTimes(1);
	});
	test("Configurar filtros opens the filters tab directly from GitHub", async () => {
		render(<App />);
		await userEvent.click(screen.getByRole("tab", { name: "GitHub" }));
		await userEvent.click(screen.getByRole("button", { name: "Repositórios" }));
		await userEvent.click(
			await screen.findByRole("button", { name: /Configurar filtros/ }),
		);
		expect(openDialog).toHaveBeenCalledWith("plugin:github:filters");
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
		expect(request.hidePalette).not.toHaveBeenCalled();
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

describe("Local routing and agent drafts", () => {
	test("gh shows a local action and sends the query to repositories only on Enter", async () => {
		render(<App />);
		const input = screen.getByRole("textbox");
		await userEvent.type(input, "gh aleph");
		expect(screen.getByText("Buscar “aleph” no GitHub")).toBeInTheDocument();
		expect(request.githubRepositories).not.toHaveBeenCalled();
		expect(request.githubFetchSearch).not.toHaveBeenCalled();
		await userEvent.keyboard("{Enter}");
		expect(screen.getByRole("tab", { name: "GitHub" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		expect(screen.getByRole("textbox")).toHaveValue("aleph");
		await waitFor(() =>
			expect(request.githubRepositories).toHaveBeenCalledWith(
				expect.objectContaining({ query: "aleph" }),
			),
		);
	});
	test("an empty Devin prompt resumes the highlighted conversation on Enter", async () => {
		settings.plugins.enabledOrder = ["devin"];
		request.devinGetAuthStatus.mockResolvedValue({
			status: "authenticated",
			isolated: false,
		});
		request.devinListModels.mockResolvedValue([]);
		request.claudeListSessions.mockResolvedValue([
			{
				id: "d",
				agent: "devin",
				title: "Frete",
				projectId: "frete",
				updatedAt: new Date().toISOString(),
			},
		]);
		render(<App />);
		await screen.findByText("Frete");
		await userEvent.click(
			screen.getByRole("textbox", { name: "Mensagem para Devin" }),
		);
		await userEvent.keyboard("{Enter}");
		expect(request.claudeOpenChat).toHaveBeenCalledExactlyOnceWith({
			sessionId: "d",
		});
		expect(request.claudeCreateSession).not.toHaveBeenCalled();
	});
	test("sess reaches Devin when it is the only agent", async () => {
		settings.plugins.enabledOrder = ["general", "devin"];
		request.claudeListSessions.mockResolvedValue([
			{
				id: "d",
				agent: "devin",
				title: "Frete local",
				projectId: "frete",
				updatedAt: new Date().toISOString(),
			},
			{
				id: "c",
				title: "Frete antigo",
				projectId: "old",
				updatedAt: new Date().toISOString(),
			},
		]);
		render(<App />);
		await userEvent.type(screen.getByRole("textbox"), "sess frete");
		expect(await screen.findByText("Frete local")).toBeVisible();
		expect(screen.queryByText("Frete antigo")).toBeNull();
	});
	test("sess searches enabled agents' titles locally and honors a push over an older read", async () => {
		settings.plugins.enabledOrder = ["general", "claude"];
		const read = Promise.withResolvers<SessionMeta[]>();
		request.claudeListSessions.mockReturnValueOnce(read.promise);
		render(<App />);
		const input = screen.getByRole("textbox");
		await userEvent.type(input, "sess ");
		const push = vi
			.mocked(setClaudeSessionsUpdateHandler)
			.mock.calls.at(-1)?.[0];
		const example = {
			id: "current",
			title: "Revisão da API",
			updatedAt: new Date().toISOString(),
			projectId: "a",
		} as SessionMeta;
		act(() =>
			push?.({
				sessions: [
					example,
					{ ...example, id: "other", agent: "codex" },
					{
						...example,
						title: "Outro assunto",
						id: "none",
						lastMessage: "revisão",
					},
				],
			}),
		);
		await act(async () => {
			read.resolve([]);
			await read.promise;
		});
		await userEvent.type(input, "revisao");
		expect(request.claudeListSessions).toHaveBeenCalledTimes(1);
		expect(screen.getAllByText("Revisão da API")).toHaveLength(1);
		expect(screen.queryByText("Outro assunto")).not.toBeInTheDocument();
		await userEvent.keyboard("{Enter}");
		expect(request.claudeOpenChat).toHaveBeenCalledWith({
			sessionId: "current",
		});
		expect(request.claudeCreateSession).not.toHaveBeenCalled();
	});
	test.each(["plugins", "prefixes"])(
		"disabled %s and incomplete prefixes never dispatch requests",
		async (mode) => {
			if (mode === "plugins") settings.plugins.enabledOrder = ["general"];
			else settings.local = { gh: false, sess: false };
			render(<App />);
			const input = screen.getByRole("textbox");
			for (const text of ["gh aleph", "sess equipe", "sessions", "github"]) {
				await userEvent.clear(input);
				await userEvent.type(input, text);
				await userEvent.keyboard("{Enter}");
			}
			expect(request.githubConnection).not.toHaveBeenCalled();
			expect(request.claudeListSessions).not.toHaveBeenCalled();
		},
	);
	test.each([
		["claude", "Claude Code", "Claude", "Codex"],
		["codex", "Codex", "Codex", "Claude"],
	] as const)(
		"review actions for %s are limited to PRs and enabled agents, preserve a draft and require explicit submission",
		async (agent, tab, name, other) => {
			settings.plugins.enabledOrder = ["general", "github", agent];
			const pr = {
				kind: "issue",
				id: 101,
				number: 42,
				title: "Melhorar a busca",
				isPR: true,
				state: "open",
				repoFullName: "org/name",
				url: "https://github.com/org/name/pull/42",
			};
			request.githubFetchSearch.mockResolvedValue({
				items: [pr, { ...pr, isPR: false, id: 102, title: "Bug" }],
				cached: false,
			});
			request.agentListSkills.mockResolvedValue([
				{
					id: "review",
					name: "review",
					description: "Revisão",
					source: { kind: "github" },
					defaultFor: [],
				},
			]);
			const models =
				agent === "claude"
					? request.claudeListSupportedModels
					: request.codexListModels;
			const model = agent === "claude" ? "opus" : "gpt-5.4",
				modelLabel = agent === "claude" ? "Opus" : "GPT-5.4";
			models.mockResolvedValue({
				models: [
					{ value: "sonnet", displayName: "Sonnet", description: "" },
					{ value: model, displayName: modelLabel, description: "" },
				],
			});
			render(<App />);
			await userEvent.click(screen.getByRole("tab", { name: tab }));
			await userEvent.type(screen.getByRole("textbox"), "Meu rascunho");
			await userEvent.click(
				screen.getByRole("button", { name: "Selecionar modelo" }),
			);
			await userEvent.click(
				await screen.findByRole("option", { name: new RegExp(modelLabel) }),
			);
			await userEvent.click(
				screen.getByRole("button", { name: "Configurar recursos da conversa" }),
			);
			await userEvent.click(
				await screen.findByRole("button", {
					name: /Configurar Skills da conversa/,
				}),
			);
			await userEvent.click(
				await screen.findByRole("checkbox", { name: "Usar review" }),
			);
			await userEvent.click(screen.getByRole("button", { name: "Aplicar" }));
			await waitFor(() =>
				expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
			);
			await userEvent.click(screen.getByRole("tab", { name: "GitHub" }));
			await userEvent.click(screen.getByRole("textbox"));
			await userEvent.keyboard("{Meta>}3{/Meta}");
			await userEvent.type(screen.getByRole("textbox"), "busca{Enter}");
			await screen.findByText("#42 Melhorar a busca");
			await userEvent.keyboard("{ArrowDown}{ArrowDown}{Meta>}k{/Meta}");
			await screen.findByRole("dialog");
			expect(screen.queryByText(/Preparar revisão/)).not.toBeInTheDocument();
			await userEvent.keyboard("{Escape}");
			await waitFor(() =>
				expect(screen.getByRole("button", { name: /#42 Bug/ })).toHaveFocus(),
			);
			await userEvent.keyboard("{ArrowUp}{Meta>}k{/Meta}");
			const choice = await screen.findByText(`Preparar revisão no ${name}`);
			expect(
				screen.queryByText(`Preparar revisão no ${other}`),
			).not.toBeInTheDocument();
			await userEvent.click(choice);
			const prompt = await screen.findByRole("textbox", {
				name: `Mensagem para ${name}`,
			});
			const draft = (prompt as HTMLTextAreaElement).value;
			expect(draft).toContain("Meu rascunho");
			expect(draft).toContain("#42 Melhorar a busca");
			expect(draft).toContain(pr.url);
			await waitFor(() =>
				expect(
					screen.getByRole("button", { name: "Iniciar conversa" }),
				).toBeEnabled(),
			);
			fireEvent.keyDown(prompt, { key: "Enter", repeat: true });
			expect(request.claudeCreateSession).not.toHaveBeenCalled();
			await userEvent.click(
				screen.getByRole("button", { name: "Iniciar conversa" }),
			);
			await waitFor(() =>
				expect(request.claudeCreateSession).toHaveBeenCalledWith(
					expect.objectContaining({
						agent,
						prompt: draft,
						model,
						skillIds: ["review"],
					}),
				),
			);
		},
	);
	test("separate prompts survive tab changes without duplicating an in-flight submission", async () => {
		const pending = Promise.withResolvers<{ sessionId: string }>();
		request.claudeCreateSession.mockReturnValueOnce(pending.promise);
		render(<App />);
		const claudeTab = screen.getByRole("tab", { name: "Claude Code" });
		const codexTab = screen.getByRole("tab", { name: "Codex" });
		await userEvent.click(claudeTab);
		await userEvent.type(screen.getByRole("textbox"), "Rascunho Claude");
		await userEvent.click(
			screen.getByRole("button", { name: "Iniciar conversa" }),
		);
		await userEvent.click(codexTab);
		expect(screen.getByRole("textbox")).toHaveValue("");
		await userEvent.type(screen.getByRole("textbox"), "Rascunho Codex");
		await userEvent.click(claudeTab);
		expect(screen.getByRole("textbox")).toBeDisabled();
		expect(
			screen.getByRole("button", { name: "Iniciar conversa" }),
		).toBeDisabled();
		await act(async () => {
			pending.resolve({ sessionId: "1" });
			await pending.promise;
		});
		expect(screen.getByRole("textbox")).toHaveValue("");
		await userEvent.click(codexTab);
		expect(screen.getByRole("textbox")).toHaveValue("Rascunho Codex");
		expect(request.claudeCreateSession).toHaveBeenCalledTimes(1);
	});
	test("Settings owns its shortcuts, and Testar paleta activates a real provider", async () => {
		render(<App />);
		await userEvent.click(screen.getByRole("tab", { name: "GitHub" }));
		await userEvent.click(screen.getByRole("tab", { name: "Configurações" }));
		const field = screen.getByRole("textbox", { name: "Buscar ajustes" });
		expect(fireEvent.keyDown(field, { metaKey: true, key: "f" })).toBe(true);
		expect(fireEvent.keyDown(field, { metaKey: true, key: "2" })).toBe(true);
		await userEvent.click(
			screen.getByRole("button", { name: "Testar paleta" }),
		);
		expect(screen.queryByTestId("settings-panel")).not.toBeInTheDocument();
		expect(screen.getByRole("tab", { name: "Claude Code" })).toHaveAttribute(
			"aria-selected",
			"true",
		);
		await waitFor(() =>
			expect(
				screen.getByRole("textbox", { name: "Mensagem para Claude" }),
			).toHaveFocus(),
		);
	});
});
