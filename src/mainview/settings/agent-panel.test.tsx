import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { ClaudeSection } from "./claude-section";
import { CodexSection } from "./codex-section";

const request = vi.hoisted(() => ({
	claudeListSessions: vi.fn(),
	claudeDeleteSession: vi.fn(),
	claudeGetBedrock: vi.fn(),
	claudeSetBedrock: vi.fn(),
	claudeListSupportedModels: vi.fn(),
	codexListModels: vi.fn(),
	codexGetAuthStatus: vi.fn(),
}));
vi.mock("../providers/rpc", () => ({
	rpc: { request },
	onAgentEvent: () => () => {},
}));
vi.mock("./settings-context", () => ({
	useSettings: () => ({
		settings: {
			claude: { authMode: "bedrock", model: "default", permissionMode: "plan" },
		},
		codexSettings: {
			model: "default",
			sandboxMode: "read-only",
			reasoningEffort: "medium",
		},
	}),
}));
beforeEach(() => {
	vi.resetAllMocks();
	request.claudeListSessions.mockResolvedValue([
		{ id: "old" },
		{ agent: "codex", id: "codex" },
		{ agent: "claude", id: "claude" },
	]);
	request.claudeListSupportedModels.mockResolvedValue({ models: [] });
	request.codexListModels.mockResolvedValue({ models: [] });
	request.codexGetAuthStatus.mockResolvedValue({
		cliStatus: "authenticated",
		method: "chatgpt",
	});
});
it("confirms deletion, limits it to displayed sessions of one agent, and refreshes the count", async () => {
	const user = userEvent.setup();
	const { rerender } = render(<CodexSection tab="sessions" />);
	await screen.findByText("1 conversa");
	await user.click(screen.getByRole("button", { name: "Limpar histórico" }));
	await user.keyboard("{Escape}");
	expect(request.claudeDeleteSession).not.toHaveBeenCalled();
	rerender(<ClaudeSection tab="sessions" />);
	await screen.findByText("2 conversas");
	await user.click(screen.getByRole("button", { name: "Limpar histórico" }));
	request.claudeListSessions.mockResolvedValue([
		{ agent: "claude", id: "new" },
	]);
	request.claudeDeleteSession.mockResolvedValue(true);
	await user.click(screen.getByRole("button", { name: "Excluir conversas" }));
	expect(await screen.findByText("1 conversa")).toBeVisible();
	expect(request.claudeDeleteSession.mock.calls).toEqual([
		[{ sessionId: "old" }],
		[{ sessionId: "claude" }],
	]);
	expect(request.codexGetAuthStatus).not.toHaveBeenCalled();
});
it("keeps partial failures visible and reports the remaining count", async () => {
	const user = userEvent.setup();
	render(<CodexSection tab="sessions" />);
	await screen.findByText("1 conversa");
	await user.click(screen.getByRole("button", { name: "Limpar histórico" }));
	request.claudeDeleteSession.mockResolvedValue(false);
	await user.click(screen.getByRole("button", { name: "Excluir conversas" }));
	expect(await screen.findByRole("alert")).toHaveTextContent(
		"Não foi possível excluir",
	);
	expect(screen.getByText("1 conversa")).toBeVisible();
	expect(request.claudeDeleteSession).toHaveBeenCalledWith({
		sessionId: "codex",
	});
});
it("shows a failed Bedrock save and allows retry without discarding edits", async () => {
	const user = userEvent.setup();
	request.claudeGetBedrock.mockResolvedValue({
		endpoint: "https://example.com",
		region: "us-east-1",
		profile: "default",
	});
	request.claudeSetBedrock
		.mockResolvedValueOnce(false)
		.mockResolvedValueOnce(true);
	render(<ClaudeSection />);
	fireEvent.change(await screen.findByLabelText("Perfil AWS"), {
		target: { value: "team" },
	});
	await user.click(screen.getByRole("button", { name: "Salvar configuração" }));
	expect(await screen.findByRole("alert")).toHaveTextContent(
		"Não foi possível salvar",
	);
	await user.click(screen.getByRole("button", { name: "Salvar configuração" }));
	expect(request.claudeSetBedrock).toHaveBeenLastCalledWith({
		endpoint: "https://example.com",
		region: "us-east-1",
		profile: "team",
	});
	expect(await screen.findByText("Configuração salva.")).toBeVisible();
});
it("shows Codex options, checks authentication and opens the resource selection without listing history", async () => {
	const user = userEvent.setup();
	const open = vi.fn();
	render(<CodexSection onResources={open} />);
	expect(await screen.findByText("Conectado via ChatGPT")).toBeVisible();
	expect(screen.getByLabelText("Acesso aos arquivos")).toHaveTextContent(
		"Somente leitura",
	);
	expect(screen.getByLabelText("Esforço de raciocínio")).toHaveTextContent(
		"Médio",
	);
	await user.click(screen.getByRole("button", { name: "Verificar" }));
	await waitFor(() =>
		expect(request.codexGetAuthStatus).toHaveBeenCalledTimes(2),
	);
	await user.click(screen.getByRole("button", { name: "Revisar seleção" }));
	expect(open).toHaveBeenCalledTimes(1);
	expect(request.claudeListSessions).not.toHaveBeenCalled();
});
