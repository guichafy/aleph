import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { ConfirmationQueue } from "./confirmation-queue";

it("limits Devin permissions to one action in the displayed project", async () => {
	const onApprove = vi.fn();
	render(
		<ConfirmationQueue
			agent="devin"
			projectId="frete"
			pending={[
				{
					permissionId: "p",
					toolCallId: "tool",
					toolName: "Editar",
					args: { file: "preco.ts" },
					createdAt: 0,
				},
			]}
			onApprove={onApprove}
			onReject={vi.fn()}
		/>,
	);
	expect(screen.getByText(/projects\/frete/)).toBeVisible();
	expect(screen.getByText(/preco.ts/)).toBeVisible();
	expect(screen.queryByText("Sempre nesta sessão")).toBeNull();
	await userEvent.click(
		screen.getByRole("button", { name: "Permitir uma vez" }),
	);
	expect(onApprove).toHaveBeenCalledExactlyOnceWith("p", "allow");
});
