import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import type { AgentEvent } from "@/shared/agent-protocol";
import { ChatPaneV2 } from "./chat-pane";

const { request, events } = vi.hoisted(() => ({
	request: {
		claudeResumeSession: vi.fn(),
		claudeGetSessionMessages: vi.fn(),
		claudeListSessions: vi.fn(),
		claudeSendMessage: vi.fn(),
		devinSendMessage: vi.fn(),
		agentSessionConfiguration: vi.fn(),
		devinGetAuthStatus: vi.fn(),
		devinListModels: vi.fn(),
		devinOpenPalette: vi.fn(),
	},
	events: new Set<(args: { sessionId: string; event: AgentEvent }) => void>(),
}));
vi.mock("../../rpc", () => ({
	rpc: { request },
	onAgentEvent: (
		cb: (args: { sessionId: string; event: AgentEvent }) => void,
	) => {
		events.add(cb);
		return () => events.delete(cb);
	},
	onOpenSession: (open: (args: { sessionId: string }) => void) =>
		open({ sessionId: "s" }),
}));
vi.mock("./agent-message", () => ({
	AgentMessageView: () => <div>Mensagem local</div>,
}));
vi.mock("@/components/ai-elements/conversation", () => ({
	Conversation: ({ children }: { children: React.ReactNode }) => (
		<div>{children}</div>
	),
	ConversationContent: ({ children }: { children: React.ReactNode }) => (
		<div>{children}</div>
	),
	ConversationScrollButton: () => null,
	ConversationEmptyState: () => null,
}));
const emit = (event: AgentEvent) => {
	for (const listener of events) listener({ sessionId: "s", event });
};
beforeEach(() => {
	events.clear();
	vi.resetAllMocks();
	request.claudeResumeSession.mockResolvedValue(true);
	request.claudeListSessions.mockResolvedValue([
		{ id: "s", projectId: "frete", agent: "devin", model: "default" },
	]);
	request.claudeGetSessionMessages.mockResolvedValue([
		{
			version: 2,
			role: "user",
			timestamp: new Date().toISOString(),
			blocks: [{ type: "text", text: "Histórico" }],
		},
	]);
	request.agentSessionConfiguration.mockResolvedValue({
		agent: "devin",
		servers: [{ id: "m", name: "Arquivado" }],
		choices: { mcpServerIds: ["m"] },
	});
	request.devinGetAuthStatus.mockResolvedValue({
		status: "authenticated",
		isolated: true,
	});
	request.devinListModels.mockResolvedValue([]);
	request.devinOpenPalette.mockResolvedValue(undefined);
});
it("keeps local history and the draft offline, with a read-only MCP snapshot", async () => {
	request.devinGetAuthStatus.mockResolvedValue({
		status: "not-authenticated",
		isolated: true,
	});
	render(<ChatPaneV2 />);
	expect(await screen.findByText("Login necessário")).toBeVisible();
	expect(screen.getByText("projects/frete")).toBeVisible();
	expect(screen.getByText("Mensagem local")).toBeVisible();
	const input = screen.getByPlaceholderText("Pergunte algo ao Devin...");
	await userEvent.type(input, "Continuar{Enter}");
	expect(input).toHaveValue("Continuar");
	expect(request.claudeSendMessage).not.toHaveBeenCalled();
	await userEvent.click(screen.getByRole("button", { name: "Preferências" }));
	expect(request.devinOpenPalette).toHaveBeenCalledWith({ section: "general" });
	await userEvent.click(
		screen.getByRole("button", {
			name: "Consultar servidores MCP da conversa",
		}),
	);
	expect(await screen.findByText("Arquivado")).toBeVisible();
	expect(screen.queryByRole("checkbox")).toBeNull();
	expect(screen.queryByText("Aplicar")).toBeNull();
});
it("offers a new conversation on session loss and never resends the stored prompt", async () => {
	render(<ChatPaneV2 />);
	await screen.findByText("Conectado");
	act(() => {
		emit({
			type: "error",
			error: {
				code: "devin-session-lost",
				message: "Sessão do Devin não encontrada. Inicie uma nova conversa.",
				recoverable: true,
			},
		});
		emit({
			type: "finish",
			reason: "error",
			usage: { inputTokens: 0, outputTokens: 0 },
		});
	});
	await waitFor(() =>
		expect(request.claudeGetSessionMessages).toHaveBeenCalledTimes(2),
	);
	await userEvent.click(
		await screen.findByRole("button", { name: "Nova conversa" }),
	);
	expect(request.devinOpenPalette).toHaveBeenCalledWith({
		section: "composer",
	});
	expect(request.claudeSendMessage).not.toHaveBeenCalled();
});

it("sends a selected image to the active Devin session without exposing its filename", async () => {
	const { container } = render(<ChatPaneV2 />);
	await screen.findByText("Conectado");
	const image = new File([new Uint8Array([137, 80, 78, 71])], "test.png", {
		type: "image/png",
	});
	await userEvent.upload(container.querySelector('input[type="file"]')!, image);
	expect(await screen.findByAltText("test.png")).toBeVisible();
	await userEvent.type(
		screen.getByPlaceholderText("Pergunte algo ao Devin..."),
		"Olá{Enter}",
	);
	await waitFor(() =>
		expect(request.devinSendMessage).toHaveBeenCalledWith({
			sessionId: "s",
			message: "Olá",
			images: [{ mimeType: "image/png", data: "iVBORw==" }],
		}),
	);
	expect(request.claudeSendMessage).not.toHaveBeenCalled();
});
