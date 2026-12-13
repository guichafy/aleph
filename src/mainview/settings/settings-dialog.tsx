import {
	Blocks,
	ChevronLeft,
	ChevronRight,
	FolderSearch,
	Keyboard,
	Network,
	PanelLeft,
	Play,
	Settings2,
	X,
} from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogClose,
	DialogContent,
	DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import brand from "../../../site/public/icons/icon.png?inline";
import { findPluginMeta } from "../providers/registry";
import type { SettingsSection } from "../providers/rpc";
import { PluginMark } from "./plugin-mark";
import { PluginToggle } from "./plugins-section";
import { useSettings } from "./settings-context";
import {
	appGroups,
	type Destination,
	destination,
	groups,
	initialDestination,
	type SettingsGroup,
} from "./settings-pages";
import { SettingsSearch } from "./settings-search";

interface PanelProps {
	onTryPalette?: (id: string) => void;
}
export function SettingsDialog({ onTryPalette }: PanelProps = {}) {
	const { isOpen, closeDialog, initialSection } = useSettings();
	return (
		<Dialog
			open={isOpen}
			onOpenChange={(open) => {
				if (!open) closeDialog();
			}}
		>
			<DialogContent
				showCloseButton={false}
				onEscapeKeyDown={(event) => {
					if (
						event.target instanceof HTMLInputElement &&
						event.target.matches('[data-settings-search][aria-expanded="true"]')
					)
						event.preventDefault();
				}}
				className="flex h-[min(720px,calc(100vh-32px))] flex-col gap-0 overflow-hidden p-0 sm:max-w-[1040px]"
			>
				<DialogTitle className="sr-only">Configurações</DialogTitle>
				<SettingsPanel
					key={initialSection}
					initialSection={initialSection}
					dialog
					onTryPalette={onTryPalette}
				/>
			</DialogContent>
		</Dialog>
	);
}

const symbols: Record<string, typeof Blocks> = {
	general: Settings2,
	plugins: Blocks,
	shortcuts: Keyboard,
	network: Network,
	files: FolderSearch,
};
export function SettingsPanel({
	initialSection,
	onTryPalette,
	dialog = false,
}: PanelProps & { initialSection?: SettingsSection | null; dialog?: boolean }) {
	const { enabledOrder, settingsSaveError, retrySaveSettings } = useSettings();
	const [history, setHistory] = useState(() => ({
		items: [initialDestination(initialSection)],
		index: 0,
	}));
	const current = history.items[history.index];
	const { group, page } = current;
	const plugin = group.plugin ? findPluginMeta(group.id.slice(7)) : undefined;
	const selectedId = plugin?.id;
	const savedTabs = useRef(new Map<string, string>());
	const [sidebar, setSidebar] = useState(() => window.innerWidth > 760);
	useEffect(() => {
		const narrow = window.matchMedia?.("(max-width:760px)");
		if (!narrow) return;
		function change(event: MediaQueryListEvent) {
			setSidebar(!event.matches);
		}
		narrow.addEventListener("change", change);
		return () => narrow.removeEventListener("change", change);
	}, []);
	const input = useRef<HTMLInputElement>(null);
	const body = useRef<HTMLDivElement>(null);
	const heading = useRef<HTMLHeadingElement>(null);
	const focusSearch = useRef(false);
	const interacted = useRef(false);
	const isNarrow = () => window.innerWidth <= 760;

	function navigate(next: Destination) {
		interacted.current = true;
		if (isNarrow()) setSidebar(false);
		setHistory(({ items, index }) => {
			if (items[index].page === next.page && items[index].group === next.group)
				return {
					items: [...items.slice(0, index), next, ...items.slice(index + 1)],
					index,
				};
			const updated = items.slice(0, index + 1).slice(-49);
			return { items: [...updated, next], index: updated.length };
		});
	}
	function open(id: string, tab?: string) {
		navigate(destination(id, tab));
	}
	function step(delta: number) {
		interacted.current = true;
		setHistory((h) => ({
			...h,
			index: Math.max(0, Math.min(h.items.length - 1, h.index + delta)),
		}));
	}
	useEffect(() => {
		function key(e: KeyboardEvent) {
			if (
				e.defaultPrevented ||
				e.isComposing ||
				!(e.metaKey || e.ctrlKey) ||
				e.key.toLowerCase() !== "f"
			)
				return;
			const top = document.querySelectorAll(
				'[role="dialog"][data-state="open"]',
			);
			if (top.length && !top[top.length - 1].contains(body.current)) return;
			e.preventDefault();
			if (input.current) {
				input.current.focus();
				input.current.select();
			} else {
				focusSearch.current = true;
				setSidebar(true);
			}
		}
		document.addEventListener("keydown", key);
		return () => document.removeEventListener("keydown", key);
	}, []);
	useLayoutEffect(() => {
		if (sidebar && focusSearch.current) {
			input.current?.focus();
			focusSearch.current = false;
		}
	}, [sidebar]);
	useLayoutEffect(() => {
		const { group, page, setting } = current;
		savedTabs.current.set(group.id, page.id);
		const root = body.current;
		if (!root) return;
		root.scrollTop = 0;
		if (!interacted.current) return;
		const target = setting
			? root.querySelector<HTMLElement>(`[data-setting="${setting}"]`)
			: null;
		if (!target) {
			heading.current?.focus({ preventScroll: true });
			return;
		}
		target.scrollIntoView?.({ block: "center" });
		const controls =
			'button:not(:disabled),input:not(:disabled),select:not(:disabled),[tabindex="0"]';
		const control = target.matches(controls)
			? target
			: target.querySelector<HTMLElement>(controls);
		// Informational rows and controls still checking the CLI need a focus target too.
		if (!control) target.tabIndex = -1;
		(control ?? target).focus({ preventScroll: true });
		target.classList.add("setting-highlight");
		const timeout = setTimeout(
			() => target.classList.remove("setting-highlight"),
			1600,
		);
		return () => {
			clearTimeout(timeout);
			target.classList.remove("setting-highlight");
		};
	}, [current]);

	const item = (entry: SettingsGroup) => {
		const id = entry.id.slice(7);
		const Icon = symbols[entry.id];
		return (
			<button
				key={entry.id}
				type="button"
				aria-label={entry.label}
				aria-current={entry === group ? "page" : undefined}
				className="flex h-9 w-full items-center gap-2.5 rounded-lg px-2.5 text-left text-sm hover:bg-muted aria-[current]:bg-accent aria-[current]:font-semibold aria-[current]:text-primary"
				onClick={() => open(entry.id, savedTabs.current.get(entry.id))}
			>
				{entry.plugin ? (
					<PluginMark id={id} />
				) : (
					<Icon className="size-[18px] text-muted-foreground" />
				)}
				{entry.label}
				{entry.plugin && !enabledOrder.includes(id) && (
					<span className="ml-auto text-[11px] font-normal text-muted-foreground">
						Inativo
					</span>
				)}
			</button>
		);
	};
	const trialId =
		selectedId && enabledOrder.includes(selectedId)
			? selectedId
			: enabledOrder[0];
	const tabOwner = selectedId === "claude" ? "Claude" : group.label;
	return (
		<div className="settings-shell relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
			{sidebar && (
				<>
					<button
						type="button"
						aria-label="Fechar menu"
						className="absolute inset-0 z-10 hidden bg-black/25 max-[760px]:block"
						onClick={() => setSidebar(false)}
					/>
					<aside className="relative z-20 flex w-[226px] shrink-0 flex-col border-r border-border/70 bg-background/65 px-3 pb-4 pt-5 max-[760px]:absolute max-[760px]:inset-y-0 max-[760px]:bg-background">
						<div className="mb-4 flex items-center gap-2 px-1 text-xl font-semibold tracking-tight">
							<img className="size-9" src={brand} alt="" />
							Aleph
						</div>
						<SettingsSearch inputRef={input} navigate={navigate} />
						<nav
							className="min-h-0 flex-1 space-y-0.5 overflow-y-auto"
							aria-label="Seções de Configurações"
						>
							<h3 className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">
								Aplicativo
							</h3>
							{appGroups.map(item)}
							<h3 className="px-2.5 pb-1 pt-5 text-xs font-medium text-muted-foreground">
								Configurar plugins
							</h3>
							{groups.filter((g) => g.plugin).map(item)}
						</nav>
					</aside>
				</>
			)}
			<div className="flex min-w-0 flex-1 flex-col bg-background/90">
				<header className="flex h-[52px] shrink-0 items-center gap-1 border-b border-border/75 px-4 text-muted-foreground">
					<Button
						variant="ghost"
						size="icon-sm"
						aria-expanded={sidebar}
						aria-label="Alternar barra lateral"
						onClick={() => setSidebar(!sidebar)}
					>
						<PanelLeft />
					</Button>
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label="Voltar"
						disabled={history.index === 0}
						onClick={() => step(-1)}
					>
						<ChevronLeft />
					</Button>
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label="Avançar"
						disabled={history.index + 1 === history.items.length}
						onClick={() => step(1)}
					>
						<ChevronRight />
					</Button>
					<div className="ml-2 flex items-center gap-1.5 text-[13px] max-sm:hidden">
						Configurações <ChevronRight size={13} />
						{plugin ? (
							<button
								type="button"
								aria-label="Visão geral dos plugins"
								className="font-medium text-foreground hover:underline"
								onClick={() => open("plugins")}
							>
								Plugins
							</button>
						) : (
							<span className="font-medium text-foreground">{group.label}</span>
						)}
					</div>
					<div className="ml-auto flex items-center gap-3">
						{onTryPalette && (
							<Button
								size="sm"
								variant="outline"
								className="text-foreground"
								onClick={() => onTryPalette(trialId)}
							>
								<Play />
								Testar paleta
							</Button>
						)}
						{dialog && (
							<DialogClose asChild>
								<Button
									variant="ghost"
									size="icon-sm"
									aria-label="Fechar configurações"
								>
									<X />
								</Button>
							</DialogClose>
						)}
					</div>
				</header>
				{settingsSaveError && (
					<div
						role="alert"
						className="flex shrink-0 items-center justify-between gap-2 bg-destructive/10 px-4 py-2 text-xs text-destructive"
					>
						{settingsSaveError}
						<Button variant="outline" size="sm" onClick={retrySaveSettings}>
							Tentar novamente
						</Button>
					</div>
				)}
				<div
					ref={body}
					className={cn(
						"@container min-h-0 flex-1",
						page.workspace
							? "flex flex-col overflow-hidden"
							: "overflow-y-auto",
					)}
				>
					<div
						className={cn(
							"mx-auto w-full max-w-[880px] px-5 py-5 @2xl:px-9",
							page.workspace && "flex min-h-0 flex-1 flex-col py-3",
						)}
					>
						<div
							className={cn(
								"flex shrink-0 items-center gap-3.5",
								page.workspace ? "mb-2" : "mb-5",
							)}
						>
							{plugin && (
								<PluginMark id={plugin.id} size={page.workspace ? 36 : 48} />
							)}
							<div className="min-w-0 flex-1">
								<h2
									tabIndex={-1}
									ref={heading}
									className={cn(
										"text-[26px] font-semibold tracking-tight outline-none",
										page.workspace && "text-xl",
									)}
								>
									{group.label}
								</h2>
								{!page.workspace && (
									<p className="mt-1 text-sm text-muted-foreground">
										{group.description}
									</p>
								)}
							</div>
							{plugin && (
								<>
									<span className="text-xs text-muted-foreground">
										{enabledOrder.includes(plugin.id) ? "Ativo" : "Inativo"}
									</span>
									<PluginToggle meta={plugin} />
								</>
							)}
						</div>
						{group.pages.length > 1 && (
							<div
								className={cn(
									"flex shrink-0 gap-5 overflow-x-auto border-b",
									page.workspace ? "mb-3" : "mb-5",
								)}
							>
								{group.pages.map((tab) => (
									<button
										type="button"
										key={tab.id}
										onClick={() => open(group.id, tab.id)}
										aria-label={`${tab.label} do ${tabOwner}`}
										aria-pressed={tab === page}
										className="shrink-0 border-b-2 border-transparent px-0.5 py-2 text-sm font-medium text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-primary"
									>
										{tab.label}
									</button>
								))}
							</div>
						)}
						{plugin && !enabledOrder.includes(plugin.id) && !page.workspace && (
							<p className="mb-4 rounded-lg bg-muted p-3 text-[13px] text-muted-foreground">
								Você pode configurar este plugin agora. Ative-o para exibi-lo na
								paleta.
							</p>
						)}
						{page.render({ open, onTryPalette })}
					</div>
				</div>
			</div>
		</div>
	);
}
