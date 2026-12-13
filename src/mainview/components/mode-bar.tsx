import { Settings2 } from "lucide-react";
import { useRef } from "react";
import { cn } from "@/lib/utils";
import { useProvider } from "../providers/provider-context";

export function ModeBar({
	isSettingsActive,
	onSelectProvider,
	onSelectSettings,
}: {
	isSettingsActive: boolean;
	onSelectProvider: (index: number) => void;
	onSelectSettings: () => void;
}) {
	const { providers, activeIndex } = useProvider();
	const tabs = useRef<(HTMLButtonElement | null)[]>([]);
	const settingsIndex = providers.length;
	const selectedIndex = isSettingsActive ? settingsIndex : activeIndex;
	const selectMode = (index: number) => {
		if (index === settingsIndex) onSelectSettings();
		else onSelectProvider(index);
	};
	const handleNavigationKey = (
		event: React.KeyboardEvent<HTMLButtonElement>,
		index: number,
	) => {
		if (
			event.altKey ||
			event.ctrlKey ||
			event.metaKey ||
			event.shiftKey ||
			event.nativeEvent.isComposing
		)
			return;
		let next: number;
		const modeCount = providers.length + 1;
		if (event.key === "ArrowRight") next = (index + 1) % modeCount;
		else if (event.key === "ArrowLeft")
			next = (index - 1 + modeCount) % modeCount;
		else if (event.key === "Home") next = 0;
		else if (event.key === "End") next = settingsIndex;
		else return;
		event.preventDefault();
		event.stopPropagation();
		selectMode(next);
		tabs.current[next]?.focus();
	};

	return (
		<div
			role="tablist"
			aria-label="Plugins e Configurações"
			className="flex items-center gap-1 px-3 py-2 border-b border-border/50 bg-muted/10"
		>
			{providers.map((provider, i) => (
				<button
					type="button"
					key={provider.id}
					ref={(node) => {
						tabs.current[i] = node;
					}}
					role="tab"
					id={`plugin-tab-${provider.id}`}
					aria-controls={`plugin-panel-${provider.id}`}
					aria-selected={!isSettingsActive && i === activeIndex}
					tabIndex={i === selectedIndex ? 0 : -1}
					onClick={() => selectMode(i)}
					onKeyDown={(event) => handleNavigationKey(event, i)}
					className={cn(
						"flex shrink-0 items-center gap-1.5 h-6 px-2.5 rounded-md text-[12px] leading-none transition-colors cursor-pointer",
						!isSettingsActive && i === activeIndex
							? "bg-accent text-accent-foreground font-medium ring-1 ring-inset ring-primary/25"
							: "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
					)}
				>
					<provider.icon className="h-3.5 w-3.5" />
					{provider.label}
				</button>
			))}
			<button
				type="button"
				ref={(node) => {
					tabs.current[settingsIndex] = node;
				}}
				role="tab"
				id="plugin-tab-settings"
				aria-controls="plugin-panel-settings"
				aria-selected={isSettingsActive}
				tabIndex={isSettingsActive ? 0 : -1}
				onClick={onSelectSettings}
				onKeyDown={(event) => handleNavigationKey(event, settingsIndex)}
				className={cn(
					"flex shrink-0 items-center gap-1.5 h-6 px-2.5 rounded-md text-[12px] leading-none transition-colors cursor-pointer",
					isSettingsActive
						? "bg-accent text-accent-foreground font-medium ring-1 ring-inset ring-primary/25"
						: "text-muted-foreground hover:bg-accent/50 hover:text-foreground",
				)}
			>
				<Settings2 className="h-3.5 w-3.5" />
				Configurações
			</button>
			<span className="ml-auto hidden sm:block font-mono text-[10px] uppercase tracking-[0.14em] text-muted-foreground/70">
				<kbd className="mx-0.5 inline-block rounded border border-border/60 bg-muted/40 px-1 py-0.5 text-[10px] font-medium text-foreground/80">
					Tab
				</kbd>
				trocar{" "}
				<span className={providers.length >= 4 ? "hidden md:inline" : ""}>
					· ↑↓ navegar
				</span>
			</span>
		</div>
	);
}
