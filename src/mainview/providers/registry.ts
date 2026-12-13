import { BookMarked, Bot, SquareTerminal } from "lucide-react";
import { AlephIcon } from "@/components/aleph-icon";
import { claudeProvider } from "./claude-provider";
import { codexProvider } from "./codex-provider";
import { generalProvider } from "./general-provider";
import { githubProvider } from "./github-provider";
import type { IconComponent, SearchProvider } from "./types";

export const PLUGIN_REGISTRY: Record<string, SearchProvider> = {
	general: generalProvider,
	github: githubProvider,
	claude: claudeProvider,
	codex: codexProvider,
};

export interface PluginMeta {
	id: string;
	label: string;
	description: string;
	icon: IconComponent;
}

export const PLUGIN_META: PluginMeta[] = [
	{
		id: "general",
		label: "Geral",
		description: "Buscar apps, calcular e abrir favoritos",
		icon: AlephIcon,
	},
	{
		id: "github",
		label: "GitHub",
		description: "Buscar, clonar e abrir projetos no VS Code",
		icon: BookMarked,
	},
	{
		id: "claude",
		label: "Claude Code",
		description: "Sessões de chat com Claude Code",
		icon: Bot,
	},
	{
		id: "codex",
		label: "Codex",
		description: "Sessões de chat com o Codex da OpenAI",
		icon: SquareTerminal,
	},
];

export const KNOWN_PLUGIN_IDS = PLUGIN_META.map((p) => p.id);

/**
 * Plugins enabled on a fresh install. Codex is opt-in: it needs its own CLI
 * and sign-in, so it starts in the "available" list in Settings → Plugins.
 */
export const DEFAULT_ENABLED_ORDER = KNOWN_PLUGIN_IDS.filter(
	(id) => id !== "codex",
);

export function findPluginMeta(id: string): PluginMeta | undefined {
	return PLUGIN_META.find((p) => p.id === id);
}

export function hasPluginConfig(id: string): boolean {
	return !!PLUGIN_REGISTRY[id]?.configComponent;
}
