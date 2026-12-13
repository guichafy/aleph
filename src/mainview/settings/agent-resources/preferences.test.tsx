import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { AgentResourcePreferences } from "./preferences";

const request = vi.hoisted(() => ({
	agentListSkills: vi.fn(),
	agentExtensionInventory: vi.fn(),
	agentMcpList: vi.fn(),
	agentMcpRemove: vi.fn(),
	agentExtensionReview: vi.fn(),
	agentExtensionSetDefaults: vi.fn(),
}));
vi.mock("../../providers/rpc", () => ({ rpc: { request } }));
beforeEach(() => {
	vi.resetAllMocks();
	request.agentListSkills.mockImplementation(async ({ agent }) => [
		{
			id: agent,
			name: `Skill ${agent}`,
			description: "Description",
			source: { kind: "harness", agent },
			defaultFor: [agent],
		},
	]);
	request.agentExtensionInventory.mockResolvedValue({
		installed: [],
		builtins: [],
		nativePlugins: [],
		verifiedRuntime: "test",
	});
	request.agentMcpList.mockResolvedValue([]);
	request.agentExtensionReview.mockResolvedValue([]);
	request.agentExtensionSetDefaults.mockResolvedValue(true);
});
it("saves explicit empty defaults only for the selected harness", async () => {
	render(<AgentResourcePreferences agent="codex" page="skills" />);
	const choice = await screen.findByRole("checkbox", {
		name: "Usar Skill codex",
	});
	await waitFor(() => expect(choice).toBeChecked());
	await userEvent.click(choice);
	expect(request.agentExtensionSetDefaults).not.toHaveBeenCalled();
	await userEvent.click(
		screen.getByRole("button", { name: "Usar seleção como padrão" }),
	);
	expect(request.agentExtensionSetDefaults).toHaveBeenCalledWith({
		agent: "codex",
		skillIds: [],
		extensionSelections: [],
		builtinCommandNames: [],
		mcpServerIds: [],
	});
});
it("retains the draft when switching resource pages", async () => {
	const { rerender } = render(
		<AgentResourcePreferences agent="claude" page="skills" />,
	);
	const choice = await screen.findByRole("checkbox", {
		name: "Usar Skill claude",
	});
	await waitFor(() => expect(choice).toBeChecked());
	await userEvent.click(choice);
	rerender(<AgentResourcePreferences agent="claude" page="plugins" />);
	rerender(<AgentResourcePreferences agent="claude" page="skills" />);
	expect(
		await screen.findByRole("checkbox", { name: "Usar Skill claude" }),
	).not.toBeChecked();
});
it("keeps the draft after a rejected save so the user can retry", async () => {
	request.agentExtensionSetDefaults.mockResolvedValueOnce(false);
	render(<AgentResourcePreferences agent="codex" page="skills" />);
	const choice = await screen.findByRole("checkbox", {
		name: "Usar Skill codex",
	});
	await waitFor(() => expect(choice).toBeChecked());
	await userEvent.click(choice);
	const save = screen.getByRole("button", { name: "Usar seleção como padrão" });
	await userEvent.click(save);
	expect(await screen.findByRole("alert")).toHaveTextContent(
		"Não foi possível salvar",
	);
	expect(choice).not.toBeChecked();
	await userEvent.click(save);
	expect(
		await screen.findByText("Padrão salvo para novas conversas."),
	).toBeVisible();
	expect(request.agentExtensionSetDefaults).toHaveBeenCalledTimes(2);
});
it("confirms a library removal before changing the draft", async () => {
	request.agentMcpList.mockResolvedValue([
		{
			id: "docs",
			name: "Docs",
			transport: "http",
			connection: { state: "connected" },
			defaults: { claude: true, codex: false },
		},
	]);
	request.agentMcpRemove.mockResolvedValue(true);
	render(<AgentResourcePreferences agent="claude" page="mcp" />);
	await waitFor(() =>
		expect(screen.getByRole("checkbox", { name: "Usar Docs" })).toBeChecked(),
	);
	await userEvent.click(
		screen.getByRole("button", { name: "Desinstalar da biblioteca" }),
	);
	expect(request.agentMcpRemove).not.toHaveBeenCalled();
	request.agentMcpList.mockResolvedValue([]);
	await userEvent.click(
		screen.getByRole("button", { name: "Confirmar desinstalação" }),
	);
	expect(request.agentMcpRemove).toHaveBeenCalledWith({ id: "docs" });
	expect(request.agentExtensionSetDefaults).not.toHaveBeenCalled();
	const save = screen.getByRole("button", { name: "Usar seleção como padrão" });
	await waitFor(() => expect(save).toBeEnabled());
	await userEvent.click(save);
	expect(request.agentExtensionSetDefaults).toHaveBeenCalledWith(
		expect.objectContaining({ mcpServerIds: [] }),
	);
});
