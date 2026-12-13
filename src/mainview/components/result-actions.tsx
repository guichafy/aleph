import { ArrowUpRight, Copy, FolderOpen } from "lucide-react";
import {
	Command,
	CommandEmpty,
	CommandInput,
	CommandItem,
	CommandList,
	CommandShortcut,
} from "@/components/ui/command";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogTitle,
} from "@/components/ui/dialog";
import { actionsFor } from "../providers/actions";
import type { SearchResult } from "../providers/types";

export function ResultActions({
	result,
	onChoose,
	onDismiss,
	returnFocus,
}: {
	result: SearchResult;
	onChoose: (index: number) => void;
	onDismiss: () => void;
	returnFocus: HTMLElement | null;
}) {
	return (
		<Dialog
			open
			onOpenChange={(open) => {
				if (!open) onDismiss();
			}}
		>
			<DialogContent
				showCloseButton={false}
				className="gap-0 overflow-hidden p-0 max-w-[420px] sm:max-w-[420px]"
				onCloseAutoFocus={(event) => {
					if (returnFocus?.isConnected) {
						event.preventDefault();
						returnFocus.focus();
					}
				}}
			>
				<DialogTitle className="truncate px-4 pt-3 text-sm">
					{result.title}
				</DialogTitle>
				<DialogDescription className="sr-only">
					Escolha uma ação ou pressione Escape para voltar.
				</DialogDescription>
				<Command label="Ações do resultado" loop>
					<CommandInput placeholder="Buscar ação…" autoComplete="off" />
					<CommandList className="p-1.5 max-h-[210px]">
						<CommandEmpty>Nenhuma ação encontrada</CommandEmpty>
						{actionsFor(result).map((action, index) => {
							const Icon =
								action.kind === "copy"
									? Copy
									: action.kind === "reveal"
										? FolderOpen
										: ArrowUpRight;
							return (
								<CommandItem
									key={action.label}
									value={action.label}
									onSelect={() => onChoose(index)}
									className="px-3 py-2.5"
								>
									<Icon aria-hidden />
									{action.label}
									{index === 0 && <CommandShortcut>↵</CommandShortcut>}
								</CommandItem>
							);
						})}
					</CommandList>
				</Command>
			</DialogContent>
		</Dialog>
	);
}
