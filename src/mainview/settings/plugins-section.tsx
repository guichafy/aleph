import {
	closestCenter,
	DndContext,
	type DragEndEvent,
	KeyboardSensor,
	PointerSensor,
	useSensor,
	useSensors,
} from "@dnd-kit/core";
import {
	arrayMove,
	SortableContext,
	sortableKeyboardCoordinates,
	useSortable,
	verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronRight, GripVertical, Search, Settings2 } from "lucide-react";
import { useState } from "react";
import { Switch } from "@/components/ui/switch";
import { cn } from "@/lib/utils";
import dusk from "../../../docs/design/settings/dusk.svg?inline";
import {
	findPluginMeta,
	PLUGIN_META,
	PLUGIN_REGISTRY,
	type PluginMeta,
} from "../providers/registry";
import { PluginMark } from "./plugin-mark";
import { useSettings } from "./settings-context";

export function PluginToggle({ meta }: { meta: PluginMeta }) {
	const { enabledOrder, updateEnabledOrder } = useSettings();
	const active = enabledOrder.includes(meta.id);
	const locked = active
		? enabledOrder.length <= 1
		: enabledOrder.length >= PLUGIN_META.length;
	const action = active ? "Desabilitar" : "Habilitar";
	return (
		<Switch
			aria-label={`${action} ${meta.label}`}
			title={
				locked
					? active
						? "Pelo menos um plugin deve estar ativo"
						: `Máximo de ${PLUGIN_META.length} plugins ativos`
					: undefined
			}
			checked={active}
			disabled={locked}
			onCheckedChange={(on) =>
				updateEnabledOrder(
					on
						? [...enabledOrder, meta.id]
						: enabledOrder.filter((id) => id !== meta.id),
				)
			}
		/>
	);
}

function PluginRow({
	meta,
	active,
	onNavigate,
}: {
	meta: PluginMeta;
	active: boolean;
	onNavigate?: (id: string) => void;
}) {
	const {
		attributes,
		listeners,
		setNodeRef,
		transform,
		transition,
		isDragging,
	} = useSortable({ id: meta.id, disabled: !active });
	return (
		<div
			ref={setNodeRef}
			style={{ transform: CSS.Transform.toString(transform), transition }}
			className={cn(
				"relative flex items-center gap-2 py-3 pl-3 pr-10 @lg:gap-3",
				isDragging && "relative z-10 rounded-lg bg-popover shadow-lg",
			)}
		>
			<button
				type="button"
				{...attributes}
				{...listeners}
				disabled={!active}
				className="cursor-grab rounded p-0.5 text-muted-foreground hover:bg-muted active:cursor-grabbing disabled:invisible"
				aria-label={`Arrastar ${meta.label}`}
			>
				<GripVertical size={18} />
			</button>
			<button
				type="button"
				aria-label={`Configurar ${meta.label}`}
				className="flex min-w-0 flex-1 items-center gap-3 rounded-lg text-left hover:text-primary"
				onClick={() => onNavigate?.(meta.id)}
			>
				<PluginMark id={meta.id} size={38} />
				<span className="flex min-w-0 flex-col gap-0.5">
					<span className="text-[15px] font-semibold tracking-tight">
						{meta.label}
					</span>
					<span className="text-xs leading-relaxed text-muted-foreground">
						{meta.description}
					</span>
				</span>
				<ChevronRight
					aria-hidden
					className="absolute right-2 top-1/2 size-6 -translate-y-1/2 p-1 text-muted-foreground"
				/>
			</button>
			<PluginToggle meta={meta} />
		</div>
	);
}
export function PluginsSection({
	onNavigateToPlugin,
	onTryPalette,
}: {
	onNavigateToPlugin?: (id: string) => void;
	onTryPalette?: (id: string) => void;
}) {
	const { enabledOrder, updateEnabledOrder } = useSettings();
	const [selected, setSelected] = useState<string>();
	const preview =
		selected && enabledOrder.includes(selected) ? selected : enabledOrder[0];
	const sensors = useSensors(
		useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
		useSensor(KeyboardSensor, {
			coordinateGetter: sortableKeyboardCoordinates,
		}),
	);
	function move({ active, over }: DragEndEvent) {
		if (!over || active.id === over.id) return;
		const from = enabledOrder.indexOf(String(active.id)),
			to = enabledOrder.indexOf(String(over.id));
		if (from >= 0 && to >= 0) {
			updateEnabledOrder(arrayMove(enabledOrder, from, to));
			setSelected(undefined);
		}
	}
	return (
		<div className="space-y-5">
			<div
				className="grid grid-cols-1 h-[clamp(136px,24vh,196px)] place-items-center rounded-2xl bg-[#564291] bg-cover bg-center"
				style={{ backgroundImage: `url("${dusk}")` }}
			>
				<div className="w-[min(92%,490px)] overflow-hidden rounded-2xl border border-white/25 bg-[#1b1b35]/95 text-[#cfcee3] shadow-xl">
					<div className="flex items-center gap-1 overflow-x-auto border-b border-white/10 px-3 py-2">
						{enabledOrder.map((id) => (
							<button
								key={id}
								type="button"
								aria-pressed={id === preview}
								aria-label={`Prévia de ${findPluginMeta(id)?.label}`}
								onClick={() => setSelected(id)}
								className="inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-xs hover:bg-white/10 aria-pressed:bg-white/10 aria-pressed:text-white aria-pressed:ring-1 aria-pressed:ring-white/20"
							>
								<PluginMark id={id} size={15} />
								{findPluginMeta(id)?.label}
							</button>
						))}
						<button
							type="button"
							onClick={() => onNavigateToPlugin?.(preview)}
							aria-label="Configurar aba da prévia"
							className="ml-auto rounded-md p-1 hover:bg-white/10"
						>
							<Settings2 size={16} />
						</button>
					</div>
					<button
						type="button"
						className="flex w-full items-center gap-3 px-5 py-4 text-base hover:bg-white/5"
						onClick={() => onTryPalette?.(preview)}
						disabled={!onTryPalette}
					>
						<Search className="size-5 shrink-0 text-[#c3b1ff]" />
						<span className="truncate">
							{PLUGIN_REGISTRY[preview]?.placeholder}
						</span>
					</button>
				</div>
			</div>
			<section data-setting="order">
				<div className="mb-2.5 flex items-center justify-between">
					<h3 className="text-[15px] font-semibold tracking-tight">
						Ordem na paleta
					</h3>
					<span className="text-xs text-muted-foreground">
						{enabledOrder.length} de {PLUGIN_META.length} ativos
					</span>
				</div>
				<div className="divide-y divide-border/70 rounded-xl border border-border/80 bg-card shadow-xs">
					<DndContext
						sensors={sensors}
						collisionDetection={closestCenter}
						onDragEnd={move}
					>
						<SortableContext
							items={enabledOrder}
							strategy={verticalListSortingStrategy}
						>
							{enabledOrder.map((id) => {
								const meta = findPluginMeta(id);
								return meta ? (
									<PluginRow
										key={id}
										meta={meta}
										active
										onNavigate={onNavigateToPlugin}
									/>
								) : null;
							})}
						</SortableContext>
					</DndContext>
					{PLUGIN_META.filter((meta) => !enabledOrder.includes(meta.id)).map(
						(meta) => (
							<PluginRow
								key={meta.id}
								meta={meta}
								active={false}
								onNavigate={onNavigateToPlugin}
							/>
						),
					)}
				</div>
				<p className="mt-3 text-xs leading-relaxed text-muted-foreground">
					Arraste os plugins ativos para mudar a ordem das abas. Use Tab na
					busca para alternar entre elas.
				</p>
			</section>
		</div>
	);
}
