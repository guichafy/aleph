import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { destination, findSettings } from "./settings-pages";

const request = vi.hoisted(() => ({
	devinGetAuthStatus: vi.fn(),
	devinOpenLogin: vi.fn(),
	devinListModels: vi.fn(async () => []),
	agentMcpList: vi.fn(async () => []),
	claudeListSessions: vi.fn(async () => [
		{ id: "old" },
		{ agent: "devin", id: "d" },
	]),
}));
vi.mock("../providers/rpc", () => ({ rpc: { request } }));
vi.mock("./settings-context", () => ({
	useSettings: () => ({ settings: { devin: { model: "default" } } }),
}));
function show(tab: string) {
	return render(
		destination("plugin:devin", tab).page.render({ open: vi.fn() }),
	);
}
it("indexes only supported Devin destinations", () => {
	expect(destination("plugin:devin").group.pages.map((p) => p.id)).toEqual([
		"general",
		"mcp",
		"sessions",
	]);
	for (const [query, setting] of [
		["devin login", "auth"],
		["devin modelo", "model"],
		["devin permissoes", "permission"],
		["pasta devin", "folder"],
		["limpar devin", "sessions"],
	]) {
		expect(findSettings(query)[0]?.setting).toBe(setting);
	}
	expect(findSettings("devin mcp")[0]?.page.id).toBe("mcp");
});
it("offers isolated login only after user action and rechecks ACP", async () => {
	request.devinGetAuthStatus
		.mockResolvedValueOnce({ status: "not-authenticated", isolated: true })
		.mockResolvedValue({
			status: "authenticated",
			isolated: true,
			version: "3000",
		});
	show("general");
	const login = await screen.findByRole("button", {
		name: "Entrar em perfil isolado",
	});
	expect(request.devinOpenLogin).not.toHaveBeenCalled();
	await userEvent.click(login);
	expect(request.devinOpenLogin).toHaveBeenCalledTimes(1);
	expect(await screen.findByText("Conectado")).toBeVisible();
	expect(screen.getByText(/3000/)).toBeVisible();
	expect(screen.getByText(/sem editar código/)).toBeVisible();
});
it("opens the MCP editor without other agents' defaults or extension inventories", async () => {
	show("mcp");
	await userEvent.click(
		await screen.findByRole("button", { name: "Novo servidor" }),
	);
	expect(screen.getByText("Salvar servidor")).toBeVisible();
	expect(
		screen.queryByText(/Padrão Claude|Padrão Codex|Usar seleção como padrão/),
	).toBeNull();
});
it("counts only local Devin sessions", async () => {
	show("sessions");
	expect(await screen.findByText("1 conversa")).toBeVisible();
});
