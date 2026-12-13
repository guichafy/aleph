import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogTitle,
	DialogTrigger,
} from "@/components/ui/dialog";

export function PanelGroup({
	title,
	children,
}: {
	title: string;
	children: ReactNode;
}) {
	return (
		<section className="space-y-2.5">
			<h3 className="text-[15px] font-semibold tracking-tight">{title}</h3>
			<div className="divide-y divide-border/70 rounded-xl border border-border/80 bg-card/75 shadow-xs">
				{children}
			</div>
		</section>
	);
}

export function PanelRow({
	setting,
	label,
	hint,
	children,
}: {
	setting?: string;
	label: ReactNode;
	hint?: ReactNode;
	children?: ReactNode;
}) {
	return (
		<div
			data-setting={setting}
			className="flex min-h-15 flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5"
		>
			<div className="min-w-0 flex-[1_1_12rem] [overflow-wrap:anywhere]">
				<div className="text-sm font-medium">{label}</div>
				{hint && (
					<div className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
						{hint}
					</div>
				)}
			</div>
			{children && (
				<div className="flex max-w-full flex-wrap items-center gap-2">
					{children}
				</div>
			)}
		</div>
	);
}

export function ConfirmRemoval({
	trigger,
	title,
	description,
	confirm,
	onConfirm,
}: {
	trigger: ReactNode;
	title: string;
	description: ReactNode;
	confirm: string;
	onConfirm: () => void;
}) {
	return (
		<Dialog>
			<DialogTrigger asChild>{trigger}</DialogTrigger>
			<DialogContent>
				<DialogTitle>{title}</DialogTitle>
				<DialogDescription>{description}</DialogDescription>
				<DialogFooter>
					<DialogClose asChild>
						<Button variant="outline">Cancelar</Button>
					</DialogClose>
					<DialogClose asChild>
						<Button variant="destructive" onClick={onConfirm}>
							{confirm}
						</Button>
					</DialogClose>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
