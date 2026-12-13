import { Search } from "lucide-react";
import { type RefObject, useId, useState } from "react";
import { cn } from "@/lib/utils";
import { PluginMark } from "./plugin-mark";
import { type Destination, findSettings } from "./settings-pages";

export function SettingsSearch({
	inputRef,
	navigate,
}: {
	inputRef: RefObject<HTMLInputElement | null>;
	navigate: (d: Destination) => void;
}) {
	const [value, setValue] = useState("");
	const [cursor, setCursor] = useState(0);
	const listId = useId();
	const results = findSettings(value);
	const expanded = !!value.trim();
	function reset() {
		setValue("");
		setCursor(0);
	}
	function choose(index: number) {
		const result = results[index];
		if (!result) return;
		reset();
		navigate(result);
	}
	return (
		<div className="relative z-20 mx-0.5 mb-4">
			<div className="flex items-center gap-1.5 rounded-lg border bg-card px-2 text-muted-foreground focus-within:ring-2 focus-within:ring-primary">
				<Search size={15} />
				<input
					type="text"
					autoComplete="off"
					ref={inputRef}
					value={value}
					placeholder="Buscar ajustes"
					aria-label="Buscar ajustes"
					role="combobox"
					data-settings-search
					aria-autocomplete="list"
					aria-expanded={expanded}
					aria-controls={expanded ? listId : undefined}
					aria-activedescendant={results[cursor] ? listId + cursor : undefined}
					className="min-w-0 flex-1 py-2 text-[13px] text-foreground outline-none placeholder:text-muted-foreground"
					onChange={(e) => {
						setValue(e.target.value);
						setCursor(0);
					}}
					onBlur={reset}
					onKeyDown={(e) => {
						if (e.nativeEvent.isComposing || !expanded) return;
						if (e.key === "Escape") {
							e.preventDefault();
							e.stopPropagation();
							reset();
							return;
						}
						if (e.key === "Enter") {
							e.preventDefault();
							choose(cursor);
							return;
						}
						if (!results.length || !["ArrowDown", "ArrowUp"].includes(e.key))
							return;
						e.preventDefault();
						const next =
							(cursor + (e.key === "ArrowDown" ? 1 : -1) + results.length) %
							results.length;
						setCursor(next);
						document
							.getElementById(listId + next)
							?.scrollIntoView?.({ block: "nearest" });
					}}
				/>
				<kbd className="font-sans text-xs">⌘F</kbd>
			</div>
			{expanded && (
				<div
					id={listId}
					role="listbox"
					aria-label="Ajustes encontrados"
					className="absolute top-full mt-1.5 max-h-[min(54vh,400px)] w-[min(320px,80vw)] overflow-auto rounded-xl border bg-popover p-1.5 text-sm shadow-xl"
				>
					{results.length === 0 && (
						<p className="p-3 text-muted-foreground">
							Nenhum ajuste encontrado.
						</p>
					)}
					{results.map(({ group, page, title, setting }, i) => (
						<button
							type="button"
							tabIndex={-1}
							key={[group.id, page.id, title, setting].join(":")}
							role="option"
							id={listId + i}
							aria-selected={i === cursor}
							className={cn(
								"flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left hover:bg-muted",
								cursor === i && "bg-accent",
							)}
							onMouseDown={(e) => e.preventDefault()}
							onClick={() => choose(i)}
						>
							{group.plugin ? (
								<PluginMark id={group.id.slice(7)} />
							) : (
								<Search size={16} />
							)}
							<span>
								<span className="block font-medium">{title}</span>
								<span className="block text-xs text-muted-foreground">
									{group.label}
									{setting && group.plugin ? ` › ${page.label}` : ""}
								</span>
							</span>
						</button>
					))}
				</div>
			)}
		</div>
	);
}
