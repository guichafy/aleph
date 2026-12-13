import type { ReactNode } from "react";
import type { ExtensionAgent } from "@/shared/agent-protocol";
import { PLUGIN_META, PLUGIN_REGISTRY } from "../providers/registry";
import type { SettingsSection } from "../providers/rpc";
import { AgentResourcePreferences } from "./agent-resources/preferences";
import { ClaudeSection } from "./claude-section";
import { CodexSection } from "./codex-section";
import { DevinMcpPreferences, DevinSection } from "./devin-section";
import { GeneralSection } from "./general-section";
import { GitHubSection } from "./github-section";
import { FilesSection, LocalSection, ShortcutsSection } from "./local-section";
import { NetworkSection } from "./network-section";
import { PluginsSection } from "./plugins-section";

type Entry = [label: string, setting: string, keywords?: string];
interface Actions {
	open: (id: string, tab?: string) => void;
	onTryPalette?: (id: string) => void;
}
export interface SettingsPage {
	id: string;
	label: string;
	entries: Entry[];
	render: (actions: Actions) => ReactNode;
	workspace?: boolean;
}
export interface SettingsGroup {
	id: string;
	label: string;
	description: string;
	pages: SettingsPage[];
	plugin?: boolean;
}
function agentPages(agent: ExtensionAgent): SettingsPage[] {
	const Component = agent === "claude" ? ClaudeSection : CodexSection;
	return [
		{
			id: "general",
			label: "Preferências",
			entries: [
				[
					"Autenticação",
					"auth",
					agent === "claude"
						? "CLI instalação login conta Amazon Bedrock AWS"
						: "CLI instalação login conta",
				],
				["Modelo padrão", "model", "conversas"],
				["Recursos padrão", "resources", "seleção"],
				...(agent === "codex"
					? ([
							["Esforço de raciocínio", "effort"],
							[
								"Acesso aos arquivos",
								"sandbox",
								"permissões projeto escrita leitura",
							],
						] as Entry[])
					: ([["Permissões", "permission", "edições planejar"]] as Entry[])),
			],
			render: ({ open }) => (
				<Component
					tab="preferences"
					onResources={() => open(`plugin:${agent}`, "skills")}
				/>
			),
		},
		...(["skills", "plugins", "mcp"] as const).map((page) => ({
			id: page,
			label: { skills: "Skills", plugins: "Extensões", mcp: "MCP" }[page],
			entries: [] as Entry[],
			workspace: true,
			render: () => (
				<AgentResourcePreferences key={agent} agent={agent} page={page} />
			),
		})),
		{
			id: "sessions",
			label: "Sessões",
			entries: [
				["Histórico de conversas", "sessions", "limpar apagar sessões"],
			],
			render: ({ open }) => (
				<Component
					tab="sessions"
					onResources={() => open(`plugin:${agent}`, "skills")}
				/>
			),
		},
	];
}

// Plugins with multiple pages declare navigation, search targets and views together.
// A plugin that only implements configComponent automatically gets a single page.
const pluginPages: Record<string, SettingsPage[]> = {
	general: [
		{
			id: "sources",
			label: "Fontes",
			entries: [
				["Aplicativos", "apps", "apps"],
				["Calculadora", "calc", "contas"],
				["Favoritos do Chrome", "bookmarks", "sites"],
			],
			render: () => <LocalSection tab="sources" />,
		},
		{
			id: "prefixes",
			label: "Prefixos",
			entries: [
				["Buscar no GitHub", "gh", "prefixo"],
				["Retomar conversa", "sess", "prefixo sessões"],
			],
			render: () => <LocalSection tab="prefixes" />,
		},
	],
	github: [
		{
			id: "account",
			label: "Conta",
			entries: [
				["Conexão", "account", "autenticação login gh CLI"],
				["Token de acesso pessoal", "token", "chaves PAT"],
			],
			render: () => <GitHubSection tab="account" />,
		},
		{
			id: "filters",
			label: "Filtros",
			entries: [
				["Filtros personalizados", "filters", "pesquisa equipe qualificadores"],
			],
			render: () => <GitHubSection tab="filters" />,
		},
		{
			id: "repositories",
			label: "Repositórios",
			entries: [
				[
					"Origem inicial",
					"scope",
					"organização listas stars estrelas favoritos locais",
				],
				["Pasta para clonar", "folder", "destino projeto clone git"],
				[
					"Abrir projetos com",
					"editor",
					"editor VS Code Visual Studio Code Finder",
				],
			],
			render: () => <GitHubSection tab="repositories" />,
		},
	],
	claude: agentPages("claude"),
	codex: agentPages("codex"),
	devin: [
		{
			id: "general",
			label: "Preferências",
			entries: [
				["Conexão", "auth", "login autenticação CLI perfil isolado instalação"],
				["Modelo padrão", "model", "conversas"],
				["Permissões", "permission", "confirmar ação"],
				["Pasta da conversa", "folder", "projeto"],
			],
			render: ({ open }) => (
				<DevinSection onResources={() => open("plugin:devin", "mcp")} />
			),
		},
		{
			id: "mcp",
			label: "MCP",
			workspace: true,
			entries: [],
			render: () => <DevinMcpPreferences />,
		},
		{
			id: "sessions",
			label: "Sessões",
			entries: [
				["Histórico de conversas", "sessions", "limpar apagar sessões"],
			],
			render: () => <DevinSection tab="sessions" />,
		},
	],
};
function single(
	id: string,
	label: string,
	description: string,
	entries: Entry[],
	render: SettingsPage["render"],
): SettingsGroup {
	return {
		id,
		label,
		description,
		pages: [{ id: "main", label, entries, render }],
	};
}
export const appGroups = [
	single(
		"general",
		"Geral",
		"Personalize o Aleph neste Mac.",
		[
			["Aprendizado local", "learn", "histórico escolhas limpar"],
			["Análise de uso", "analytics", "privacidade métricas"],
			["Aparência", "appearance", "tema claro escuro sistema"],
		],
		({ open }) => <GeneralSection onShortcuts={() => open("shortcuts")} />,
	),
	single(
		"plugins",
		"Plugins",
		"Escolha os plugins e defina a ordem das abas na paleta.",
		[["Ordem na paleta", "order", "ativar desativar reordenar plugins"]],
		({ open, onTryPalette }) => (
			<PluginsSection
				onNavigateToPlugin={(id) => open(`plugin:${id}`)}
				onTryPalette={onTryPalette}
			/>
		),
	),
	single(
		"shortcuts",
		"Atalhos",
		"Configure a tecla de ativação e consulte os comandos da paleta.",
		[["Atalho global", "hotkey", "teclado combinação espaço"]],
		() => <ShortcutsSection />,
	),
	single(
		"network",
		"Rede",
		"Conexão usada pelo GitHub, pelos agentes e pelas extensões.",
		[
			[
				"Modo de proxy",
				"proxy",
				"servidor autenticação manual sistema ambiente",
			],
			["Status atual", "status", "conexão recarregar"],
		],
		() => <NetworkSection />,
	),
	single(
		"files",
		"Arquivos e pastas",
		"Busque pelo nome com o Spotlight, só quando pedir.",
		[
			["Ativar busca de arquivos", "files", "prefixo arq Spotlight"],
			["Documentos", "documents", "pastas"],
			["Downloads", "downloads", "pastas"],
		],
		() => <FilesSection />,
	),
];
export const groups: SettingsGroup[] = [
	...appGroups,
	...PLUGIN_META.flatMap((meta) => {
		const Config = PLUGIN_REGISTRY[meta.id].configComponent;
		const pages =
			pluginPages[meta.id] ??
			(Config
				? [
						{
							id: "general",
							label: "Preferências",
							entries: [],
							render: () => <Config />,
						},
					]
				: []);
		return pages.length
			? [{ ...meta, id: `plugin:${meta.id}`, plugin: true, pages }]
			: [];
	}),
];

export interface Destination {
	group: SettingsGroup;
	page: SettingsPage;
	setting?: string;
}
export function destination(
	id: string,
	tab?: string,
	setting?: string,
): Destination {
	const group =
		groups.find((g) => g.id === id) ?? groups.find((g) => g.id === "plugins")!;
	return {
		group,
		page: group.pages.find((p) => p.id === tab) ?? group.pages[0],
		setting,
	};
}
export function initialDestination(section?: SettingsSection | null) {
	if (section === "extensions") return destination("plugin:claude", "plugins");
	if (section?.startsWith("agent:") || section?.startsWith("plugin:")) {
		const [, id, tab] = section.split(":");
		return destination(`plugin:${id}`, tab);
	}
	return destination(section ?? "plugins");
}

const aliases: Record<string, string> = {
	skills: "biblioteca catálogo importar marketplace",
	plugins: "plugins pacotes biblioteca catálogo marketplace",
	mcp: "servidores oauth stdio http",
};
const normalize = (s: string) =>
	s
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "")
		.toLowerCase();
const searchIndex = groups.flatMap((group) =>
	group.pages.flatMap((page, index) => {
		const entries: Entry[] = [...page.entries];
		if (group.plugin) entries.push([page.label, "", aliases[page.id]]);
		if (!index)
			entries.push([
				group.label,
				"",
				group.plugin ? "plugin ativar desativar" : "",
			]);
		return entries.map(([title, setting, hints]) => ({
			title,
			group,
			page,
			setting,
			keywords: normalize(
				[group.label, page.label, title, setting, hints].join(" "),
			),
		}));
	}),
);
export function findSettings(query: string) {
	const q = normalize(query.trim());
	if (!q) return [];
	const terms = q.split(/\s+/);
	return searchIndex
		.filter((item) => terms.every((term) => item.keywords.includes(term)))
		.sort(
			(a, b) =>
				Number(normalize(b.title).startsWith(q)) -
				Number(normalize(a.title).startsWith(q)),
		);
}
