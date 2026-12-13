import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_LOCAL_SETTINGS } from "@/shared/local-settings";
import { FilesSection, LocalSection, ShortcutsSection } from "./local-section";

vi.mock("../providers/rpc", () => ({ rpc: { request: {} } }));
const updateLocalSettings = vi.fn();
const updateHotkey = vi.fn();
vi.mock("./settings-context", () => ({
	useSettings: () => ({
		enabledOrder: ["general", "github"],
		localSettings: DEFAULT_LOCAL_SETTINGS,
		updateLocalSettings,
		hotkeyStatus: { key: "cmd-shift", available: true },
		updateHotkey,
	}),
}));

describe("Configurações da busca local", () => {
	beforeEach(() => {
		vi.clearAllMocks();
	});
	it("oferece controles independentes e explica pré-requisitos dos prefixos", async () => {
		const user = userEvent.setup();
		const { rerender } = render(<LocalSection tab="sources" />);
		await user.click(
			screen.getByRole("switch", { name: "Favoritos do Chrome" }),
		);
		expect(updateLocalSettings).toHaveBeenCalledWith({ bookmarks: false });
		rerender(<LocalSection tab="prefixes" />);
		expect(screen.getByText(/Ative o Claude Code/)).toBeInTheDocument();
		await user.click(screen.getByRole("switch", { name: /gh ·/ }));
		expect(updateLocalSettings).toHaveBeenCalledWith({ gh: false });
	});
	it("a busca de arquivos começa desligada e permite escolher o escopo", async () => {
		const user = userEvent.setup();
		render(<FilesSection />);
		const files = screen.getByRole("switch", { name: "Ativar o prefixo arq" });
		expect(files).not.toBeChecked();
		await user.click(files);
		await user.click(screen.getByRole("switch", { name: "Downloads" }));
		expect(updateLocalSettings.mock.calls).toEqual([
			[{ files: true }],
			[{ downloads: false }],
		]);
	});
	it("exibe conflitos do sistema sem substituir o atalho anterior", async () => {
		const user = userEvent.setup();
		updateHotkey.mockRejectedValueOnce(new Error("Combinação ocupada."));
		render(<ShortcutsSection />);
		const select = screen.getByRole("combobox", { name: "Atalho global" });
		await user.selectOptions(select, "cmd-option");
		expect(updateHotkey).toHaveBeenCalledWith("cmd-option");
		expect(await screen.findByRole("alert")).toHaveTextContent(
			"Combinação ocupada.",
		);
		expect(select).toHaveValue("cmd-shift");
	});
});
