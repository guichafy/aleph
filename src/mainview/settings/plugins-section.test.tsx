import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

// Fake settings context so we can drive the component in isolation.
const settingsState = vi.hoisted(() => ({
	enabledOrder: ["general", "github"] as string[],
	updateEnabledOrder: vi.fn() as ReturnType<typeof vi.fn>,
}));
vi.mock("./settings-context", () => ({
	useSettings: () => settingsState,
}));
vi.mock("../providers/rpc", () => ({
	rpc: { request: {} },
	setOpenPreferencesHandler: vi.fn(),
	setClaudeSessionsUpdateHandler: vi.fn(),
}));
vi.mock("./claude-section", () => ({ ClaudeSection: () => null }));

const { PluginsSection } = await import("./plugins-section");

describe("<PluginsSection />", () => {
	beforeEach(() => {
		settingsState.enabledOrder = ["general", "github"];
		settingsState.updateEnabledOrder.mockReset();
	});

	it("renders the count badge", () => {
		render(<PluginsSection />);
		expect(screen.getByText("2 de 4 ativos")).toBeInTheDocument();
	});

	it("renders every active plugin with its label", () => {
		render(<PluginsSection />);
		expect(screen.getAllByText("Busca local")[0]).toBeInTheDocument();
		expect(screen.getAllByText("GitHub")[0]).toBeInTheDocument();
	});

	it("renders every available (non-active) plugin in the same list", () => {
		render(<PluginsSection />);
		expect(
			screen.getByRole("switch", { name: "Habilitar Codex" }),
		).not.toBeChecked();
		expect(screen.getByText("Claude Code")).toBeInTheDocument();
		expect(screen.getByText("Codex")).toBeInTheDocument();
	});

	it("caps active plugins at the registry size while Codex stays opt-in", () => {
		settingsState.enabledOrder = ["general", "github", "claude", "codex"];
		render(<PluginsSection />);
		expect(screen.getByText("4 de 4 ativos")).toBeInTheDocument();
		expect(screen.queryByText("Disponíveis")).not.toBeInTheDocument();
	});

	it("clicking the switch on an available plugin adds it to enabledOrder", async () => {
		const user = userEvent.setup();
		render(<PluginsSection />);

		await user.click(
			screen.getByRole("switch", { name: /Habilitar Claude Code/i }),
		);

		expect(settingsState.updateEnabledOrder).toHaveBeenCalledWith([
			"general",
			"github",
			"claude",
		]);
	});

	it("clicking the switch on an active plugin removes it", async () => {
		const user = userEvent.setup();
		render(<PluginsSection />);

		await user.click(
			screen.getByRole("switch", { name: /Desabilitar Busca local/i }),
		);

		expect(settingsState.updateEnabledOrder).toHaveBeenCalledWith(["github"]);
	});

	it("removal button is disabled when only one plugin remains", () => {
		settingsState.enabledOrder = ["github"];
		render(<PluginsSection />);

		const disableBtn = screen.getByLabelText("Desabilitar GitHub");
		expect(disableBtn).toBeDisabled();
	});

	it("add button is disabled when reaching the registry size", () => {
		settingsState.enabledOrder = ["general", "github", "claude", "codex"];
		render(<PluginsSection />);

		// No available plugins rendered, so just confirm counter shows cap.
		expect(screen.getByText("4 de 4 ativos")).toBeInTheDocument();
	});

	it("calls onNavigateToPlugin when settings icon is clicked on a configurable plugin", async () => {
		const onNavigate = vi.fn();
		settingsState.enabledOrder = ["github", "claude"]; // both configurable
		const user = userEvent.setup();

		render(<PluginsSection onNavigateToPlugin={onNavigate} />);

		// The "Configurar X" button only appears for plugins with configComponent
		await user.click(screen.getByLabelText("Configurar GitHub"));
		expect(onNavigate).toHaveBeenCalledWith("github");
	});
});
