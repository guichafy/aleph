import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, test, vi } from "vitest";
import { GeneralSection } from "./general-section";

const configure = vi.hoisted(() => vi.fn());
vi.mock("../providers/rpc", () => ({
	rpc: {
		request: {
			paletteUsage: async () => ({ enabled: true, scores: {} }),
			configurePaletteUsage: configure,
		},
	},
}));
vi.mock("./settings-context", () => ({
	useSettings: () => ({
		analyticsSettings: { consentGiven: false },
		updateAnalyticsConsent: vi.fn(),
	}),
}));
test("learning settings clear choices and disable separately from analytics", async () => {
	configure.mockResolvedValue(true);
	render(<GeneralSection />);
	const learning = screen.getByRole("switch", { name: "Aprendizado local" });
	await waitFor(() => expect(learning).toBeChecked());
	const clear = screen.getByRole("button", {
		name: "Limpar histórico de escolhas",
	});
	await userEvent.click(clear);
	expect(configure).not.toHaveBeenCalled();
	await userEvent.click(
		screen.getByRole("button", { name: "Limpar histórico" }),
	);
	expect(configure).toHaveBeenCalledWith({ clear: true });
	expect(await screen.findByRole("status")).toHaveTextContent(
		"Histórico apagado",
	);
	await userEvent.click(learning);
	expect(configure).toHaveBeenCalledWith({ enabled: false });
	expect(learning).not.toBeChecked();
	expect(clear).toBeDisabled();
	expect(
		screen.getByRole("switch", { name: "Análise de uso" }),
	).not.toBeChecked();
	configure.mockRejectedValueOnce(new Error("disk"));
	await userEvent.click(learning);
	expect(await screen.findByRole("status")).toHaveTextContent(
		"Não foi possível salvar",
	);
	expect(learning).not.toBeChecked();
});
