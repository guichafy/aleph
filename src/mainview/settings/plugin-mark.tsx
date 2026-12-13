import { cn } from "@/lib/utils";
import claude from "../../../site/public/icons/claude-code.svg?inline";
import codex from "../../../site/public/icons/codex.svg?inline";
import general from "../../../site/public/icons/mark.svg?inline";
import { PLUGIN_REGISTRY } from "../providers/registry";

const files: Record<string, string> = { general, claude, codex };
export function PluginMark({ id, size = 18 }: { id: string; size?: number }) {
	const Icon = PLUGIN_REGISTRY[id].icon;
	const tile = size >= 30;
	return (
		<span
			aria-hidden="true"
			style={{ width: size, height: size }}
			className={cn(
				"inline-grid shrink-0 place-items-center rounded-[26%]",
				id === "general" && "bg-[#20213b]",
				tile && id === "github" && "bg-[#20212a] text-white",
				tile &&
					id === "devin" &&
					"bg-indigo-100 text-indigo-700 dark:bg-indigo-900 dark:text-indigo-200",
				tile && id === "claude" && "bg-[#fce7db]",
				id === "codex" && "bg-white ring-1 ring-black/5",
			)}
		>
			{files[id] ? (
				<img
					alt=""
					src={files[id]}
					className={cn(
						"size-full",
						(tile || id === "general") && "size-[72%]",
					)}
				/>
			) : (
				<Icon className={tile ? "size-[64%]" : "size-full"} />
			)}
		</span>
	);
}
