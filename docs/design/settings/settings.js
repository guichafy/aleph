// Protótipo local. Todo o estado, inclusive contas e instalações, vive nesta aba.
const $ = (s) => document.querySelector(s);
const article = $("article"),
	win = $("#window"),
	dlg = $("dialog");
const esc = (s) =>
	String(s)
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");
const clean = (s) =>
	s
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "");
const icon = (n, size = 17) =>
	`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[n]}</svg>`;
const assets = "../../../site/public/icons/";
const image = (n, size) => `<img alt="" src="${assets}${n}" width="${size}" height="${size}">`;
const logos = { local: "mark.svg", claude: "claude-code.svg", codex: "codex.svg" };
const logo = (n, size = 18) =>
	`<span class="mark ${n}" style="width:${size}px;height:${size}px">${n === "github" ? `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="currentColor">${githubPath}</svg>` : image(logos[n], size)}</span>`;
const badge = (n, size = 24) =>
	`<span class="badge ${n}">${plugins[n] ? logo(n, size) : icon(n, size)}</span>`;
const btn = (label, action, cls = "btn", extra = "") =>
	`<button type="button" class="${cls}" data-do="${action}" ${extra}>${label}</button>`;
const ib = (n, label, action, disabled = false) =>
	btn(
		icon(n),
		action,
		"icon",
		`title="${label}" aria-label="${label}" ${disabled ? "disabled" : ""}`,
	);
const sw = (name, on, action) =>
	btn("", action, "switch", `role="switch" aria-label="${esc(name)}" aria-checked="${on}"`);
const future = '<span class="pill">Proposta</span>';
const pill = (s) => `<span class="pill">${s}</span>`;
const dot = (s) => `<span class="green"><i class="dot"></i>${s}</span>`;
const body = (label, hint = "") =>
	`<span class="grow"><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}</span>`;
const row = (label, hint, control = "", lead = "", id = "") =>
	`<div class="row" ${id ? `id="${id}"` : ""}>${lead}${body(label, hint)}${control}</div>`;
const group = (html) => `<div class="group">${html}</div>`;
const section = (label, html, action = "") =>
	`<section class="section"><div class="bar"><h2>${label}</h2>${action}</div>${group(html)}</section>`;
const note = (s) => `<p class="note">${s}</p>`;
const callout = (s) => `<div class="callout">${icon("info")}<span>${s}</span></div>`;
const select = (label, key, opts, v = state[key]) =>
	`<select aria-label="${label}" data-key="${key}">${opts.map((o) => `<option ${o === v ? "selected" : ""}>${esc(o)}</option>`).join("")}</select>`;
const field = (label, name, value = "", placeholder = "", attrs = "required") =>
	`<label>${label}<input autocomplete="off" name="${name}" value="${esc(value)}" placeholder="${esc(placeholder)}" ${attrs}></label>`;
const keys = (...ks) => ks.map((k) => `<kbd>${k}</kbd>`).join(" ");
const plugins = {
	local: [
		"Busca local",
		"Aplicativos, cálculos e favoritos do Chrome",
		"Buscar apps, calcular ou abrir favoritos…",
	],
	github: ["GitHub", "Repositórios, código, issues e pull requests", "Buscar no GitHub…"],
	claude: ["Claude Code", "Conversas e projetos com o Claude", "Buscar conversas com o Claude…"],
	codex: ["Codex", "Conversas e projetos com o Codex", "Buscar conversas com o Codex…"],
};
const pages = {
	general: ["Geral", "settings-2"],
	plugins: ["Plugins", "blocks"],
	shortcuts: ["Atalhos", "keyboard"],
	network: ["Rede", "network"],
	files: ["Arquivos e pastas", "folder-search"],
};
const titleOf = (id) => plugins[id]?.[0] || pages[id][0];
const tabs = {
	local: ["Fontes", "Prefixos"],
	github: ["Conta", "Filtros", "Repositórios"],
	claude: ["Preferências", "Skills", "Extensões", "MCP", "Sessões"],
	codex: ["Preferências", "Skills", "Extensões", "MCP", "Sessões"],
};
const order = ["local", "github", "claude", "codex"];
const active = new Set(order.slice(0, 3));
const enabled = () => order.filter((i) => active.has(i));
const state = {
	apps: true,
	calc: true,
	bookmarks: true,
	learn: true,
	analytics: false,
	gh: true,
	sess: true,
	files: false,
	downloads: true,
	documents: true,
	proxy: "Automático",
	auth: "Claude Code CLI",
	account: "GitHub CLI",
	token: false,
	claude: true,
	codex: false,
	claudemodel: "Sonnet",
	codexmodel: "Padrão da CLI",
	effort: "Médio",
	sandbox: "Escrita no projeto",
	permission: "Aceitar edições",
	claudeCount: 12,
	codexCount: 3,
	org: "lume-labs",
	scope: "Todos",
	editor: "VS Code",
	folder: "~/Workspaces",
	profile: "default",
	region: "us-east-1",
	endpoint: "https://bedrock-runtime.us-east-1.amazonaws.com",
};
let filters = [
	["PRs para revisar", "Issues e PRs", "is:pr is:open review-requested:@me"],
	["Plataforma", "Equipe", "lume-labs", "plataforma"],
	["Projetos em TypeScript", "Repositórios", "language:typescript stars:>100"],
];
const resources = [
	["Revisão de código", "Equipe Aleph", "Lê alterações e sugere testes.", 1, true],
	["Documentos PDF", "anthropics/skills", "Extrai texto e organiza páginas.", 1, true],
	["Design de interfaces", "anthropics/skills", "Orienta a criação de interfaces.", 1, false],
	["Git para equipes", "Catálogo Aleph", "Comandos para revisar alterações.", 2, true],
	["Notas de versão", "Catálogo Aleph", "Organiza mudanças por versão.", 2, false],
	["Documentação", "HTTP · OAuth", "https://docs.example.com/mcp", 3, true, false],
	["Arquivos do projeto", "stdio", "servidor-local", 3, true, true],
];
const defaults = { claude: new Set([0, 3]), codex: new Set([1]) };
let route = ["plugins", 0],
	stack = [route],
	pos = 0,
	preview = "local",
	timer,
	catalog = false,
	proxyInfo = "",
	currentDialog,
	paletteId,
	selected = 0,
	results = [],
	query = "",
	filterId = -1;
const last = {};
function toast(msg) {
	clearTimeout(timer);
	$("#toast").textContent = msg;
	timer = setTimeout(() => ($("#toast").textContent = ""), 3000);
}
function go(id, tab, focus) {
	route = [id, Number(tab ?? last[id] ?? 0)];
	last[id] = route[1];
	stack.splice(++pos, Infinity, route);
	win.classList.remove("open");
	catalog = false;
	resourceQuery = "";
	render();
	article.scrollTop = 0;
	article.focus();
	if (focus) {
		const el = document.getElementById(focus);
		if (el) {
			el.scrollIntoView({ block: "center" });
			(el.querySelector("button,select,input") || el).focus();
			el.classList.add("target");
			setTimeout(() => el.classList.remove("target"), 1500);
		}
	}
}
let resourceQuery = "";
function filterResources() {
	const input = $("#resourceSearch");
	if (!input) return;
	input.value = resourceQuery;
	let found = false;
	for (const item of article.querySelectorAll(".group .row")) {
		item.hidden = !clean(item.textContent).includes(clean(resourceQuery));
		if (!item.hidden) found = true;
	}
	article.querySelector("#noMatch")?.remove();
	if (!found && resourceQuery)
		article
			.querySelector(".group")
			.insertAdjacentHTML(
				"beforeend",
				'<div class="empty" id="noMatch">Nenhum recurso encontrado.</div>',
			);
	input.oninput = () => {
		resourceQuery = input.value;
		filterResources();
	};
}
function navButton(id) {
	const isPlugin = !!plugins[id];
	return btn(
		(isPlugin ? logo(id) : icon(pages[id][1], 18)) +
			titleOf(id) +
			(isPlugin && !active.has(id) ? '<span class="off">Inativo</span>' : ""),
		"go:" + id,
		route[0] === id ? "active" : "",
		route[0] === id ? 'aria-current="page"' : "",
	);
}
$("#brand").innerHTML = image("icon.png", 37) + "Aleph";
$("#searchbox").innerHTML =
	`<label class="search">${icon("search", 16)}<input id="find" type="search" placeholder="Buscar ajustes" aria-label="Buscar ajustes" autocomplete="off"><kbd>⌘F</kbd></label><div id="matches"></div>`;
function render() {
	const [id, tab] = route;
	const top = article.scrollTop;
	$("nav").innerHTML =
		"<h3>Aplicativo</h3>" +
		["general", "plugins", "shortcuts", "network"].map(navButton).join("") +
		"<h3>Configurar plugins</h3>" +
		Object.keys(plugins).map(navButton).join("") +
		"<h3>Em estudo</h3>" +
		navButton("files");
	$("#tools").innerHTML =
		btn(icon("compass", 18) + "Guia do protótipo", "guide", "") +
		ib(
			document.documentElement.classList.contains("dark") ? "sun" : "moon",
			"Alternar tema",
			"theme",
		);
	$("header").innerHTML =
		ib("panel-left", "Alternar barra lateral", "menu") +
		ib("chevron-left", "Voltar", "back", pos === 0) +
		ib("chevron-right", "Avançar", "next", pos === stack.length - 1) +
		`<span class="crumb">Configurações</span><span class="breadcrumb muted">${icon("chevron-right", 13)}</span><b class="breadcrumb">${plugins[id] ? "Plugins" : titleOf(id)}</b>` +
		btn(icon("play", 14) + "Testar paleta", "palette");
	const intro = {
		plugins: "Escolha os plugins e defina a ordem das abas na paleta.",
		general: "Personalize o Aleph neste Mac.",
		network: "Conexão usada pelo GitHub, pelos agentes e pelas extensões.",
		shortcuts: "Consulte os comandos de teclado da paleta.",
		files: "Busque por nome com o Spotlight, só quando pedir.",
	};
	const heading = `<div class="title">${plugins[id] ? badge(id, 34) : ""}<div class="grow"><h1>${titleOf(id)}</h1><p>${plugins[id]?.[1] || intro[id]}</p></div>${plugins[id] ? `<div class="end"><small>${active.has(id) ? "Ativo" : "Inativo"}</small>${sw("Ativar " + titleOf(id), active.has(id), "toggle:" + id)}</div>` : id === "files" ? future : ""}</div>`;
	const tabBar = tabs[id]
		? `<div class="tabs">${tabs[id].map((t, i) => btn(t, "go:" + id + ":" + i, i === tab ? "active" : "", `aria-pressed="${i === tab}"`)).join("")}</div>`
		: "";
	const panel = {
		plugins: home,
		general: general,
		shortcuts: shortcuts,
		network: network,
		files: files,
		local: local,
		github: github,
		claude: agent,
		codex: agent,
	}[id](id, tab);
	article.innerHTML = `<div class="content">${heading}${tabBar}${plugins[id] && !active.has(id) ? callout("Você pode configurar este plugin agora. Ative-o para exibi-lo na paleta.") : ""}${panel}</div>`;
	article.scrollTop = top;
	filterResources();
}
function miniTabs(id, full) {
	return `<div class="miniTabs">${enabled()
		.map((p) =>
			btn(
				logo(p, full ? 17 : 15) + titleOf(p),
				(full ? "palette:" : "preview:") + p,
				p === id ? "active" : "",
			),
		)
		.join(
			"",
		)}${ib("sliders-horizontal", "Configurar " + titleOf(id), "go:" + id).replace('class="icon"', 'class="icon gear"')}</div>`;
}
function home() {
	if (!active.has(preview)) preview = enabled()[0];
	return (
		`<div class="stage"><div class="mini">${miniTabs(preview, false)}${btn(icon("search", 21) + `<span>${plugins[preview][2]}</span>`, "palette:" + preview, "miniQuery")}</div></div>` +
		section(
			"Ordem na paleta",
			order
				.map(
					(p, i) => `<div class="row plugin" draggable="true" data-plugin="${p}">
 ${btn(icon("grip-vertical", 18), "move:" + p, "icon grip", `aria-label="Mover ${titleOf(p)}" title="Arraste ou escolha a posição"`)}
 ${btn(badge(p) + body(titleOf(p), plugins[p][1]), "go:" + p, "left")}
 ${sw("Ativar " + titleOf(p), active.has(p), "toggle:" + p)}
 ${ib("chevron-right", "Configurar " + titleOf(p), "go:" + p)}</div>`,
				)
				.join(""),
			`<small>${active.size} de 4 ativos</small>`,
		) +
		note("Arraste os plugins para reordenar. A primeira aba ativa abre por padrão.")
	);
}
function toggleRow(n, label, hint, symbol = "") {
	return row(label, hint, sw(label, state[n], "flag:" + n), symbol ? icon(symbol, 19) : "", n);
}
function general() {
	return (
		section(
			"Paleta",
			row("Atalho global", "Mostrar ou ocultar o Aleph", keys("⌘", "⇧", "Espaço"), "", "hotkey") +
				row(
					"Aparência " + future,
					"Experimente os temas do protótipo.",
					btn(icon("palette") + "Alternar tema", "theme"),
					"",
					"appearance",
				),
		) +
		section(
			"Privacidade",
			toggleRow(
				"learn",
				"Aprendizado local",
				"Prioriza apps e favoritos escolhidos nos últimos 30 dias.",
			) +
				row(
					"Histórico de escolhas",
					"Desativar o aprendizado também apaga o histórico.",
					btn("Limpar histórico", "clear:learn", "btn danger", state.learn ? "" : "disabled"),
				) +
				toggleRow(
					"analytics",
					"Análise de uso",
					"Compartilhar métricas anônimas para melhorar o Aleph.",
				),
		)
	);
}
function shortcuts() {
	return (
		section(
			"Navegação",
			[
				["Mostrar ou ocultar a paleta", "⌘", "⇧", "Espaço"],
				["Trocar de plugin na busca", "Tab"],
				["Trocar de plugin em qualquer campo", "Ctrl", "Tab"],
				["Selecionar resultado", "↑", "↓"],
				["Abrir ações", "⌘", "K"],
				["Executar ação principal", "↵"],
				["Voltar ou fechar", "Esc"],
			]
				.map(([l, ...k]) => row(l, "", keys(...k)))
				.join(""),
		) +
		section(
			"Configurações",
			row("Buscar um ajuste " + future, "", keys("⌘", "F")) +
				row("Prefixos de busca " + future, "", btn("Configurar", "go:local:1")),
		)
	);
}
function local(_, tab) {
	if (tab)
		return (
			callout(
				"Proposta para a aba Busca local. O prefixo seguido de espaço prepara a ação. Enter confirma.",
			) +
			group(
				toggleRow(
					"gh",
					"gh · Buscar no GitHub",
					active.has("github")
						? "Exemplo de busca “gh aleph”"
						: "Ative o GitHub para usar este prefixo.",
				) +
					toggleRow(
						"sess",
						"sess · Retomar conversa",
						"Busca nos títulos de conversas dos agentes ativos.",
					) +
					row(
						"arq · Encontrar arquivos",
						"Escolha as pastas permitidas.",
						btn("Configurar", "go:files"),
					),
			) +
			section(
				"Experimente",
				row(
					"Do GitHub para o agente",
					"Prepare uma revisão sem enviar a mensagem.",
					btn("Testar revisão", "review"),
				),
			)
		);
	return (
		section(
			"Resultados na aba Busca local",
			toggleRow("apps", "Aplicativos", "Encontre pelo nome ou pelas iniciais.", "app-window") +
				toggleRow("calc", "Calculadora", "Copie o resultado de uma expressão.", "calculator") +
				toggleRow("bookmarks", "Favoritos do Chrome", "Busque páginas pelo título.", "bookmark"),
			future,
		) +
		note("As três fontes já existem. A proposta permite escolher quais entram na busca.") +
		section(
			"Ordenação",
			row(
				"Aprendizado local",
				state.learn ? "Ativo neste Mac" : "Desativado",
				btn("Ajustar", "go:general:0:learn"),
			),
		)
	);
}
function files() {
	return (
		callout("Simulação com arquivos de exemplo. Nenhuma pasta do Mac é lida.") +
		group(
			toggleRow("files", "Ativar o prefixo arq", "Digite “arq orçamento” na aba Busca local."),
		) +
		section(
			"Pastas incluídas",
			toggleRow("documents", "Documentos", "~/Documents", "folder") +
				toggleRow("downloads", "Downloads", "~/Downloads", "folder"),
		) +
		section(
			"Busca de exemplo",
			row(
				"Orçamento anual",
				"Somente nomes, sem acessar o conteúdo.",
				btn(
					"Testar busca",
					"samplefile",
					"btn",
					state.files && active.has("local") ? "" : "disabled",
				),
			),
		) +
		(!active.has("local") ? note("Ative a Busca local para testar o prefixo.") : "")
	);
}

function network() {
	const manual = state.proxy === "Manual";
	return (
		section(
			"Proxy",
			row(
				"Modo de conexão",
				{
					Automático: "Ambiente, sistema e, por último, conexão direta.",
					Sistema: "Usar os ajustes de rede do macOS.",
					Ambiente: "Ler as variáveis de ambiente.",
					Manual: "Defina endereço e autenticação.",
					"Sem proxy": "Conectar diretamente.",
				}[state.proxy],
				select("Modo de conexão", "proxy", [
					"Automático",
					"Sistema",
					"Ambiente",
					"Manual",
					"Sem proxy",
				]),
				"",
				"proxy",
			),
		) +
		(manual
			? section(
					"Configuração manual",
					row(
						state.host ? esc(state.host) + ":" + state.port : "Nenhum endereço definido",
						esc(state.exceptions || "Sem exceções"),
						btn("Editar proxy", "proxy"),
					) +
						(state.host
							? row(
									"Dados do proxy",
									esc(state.user || "Sem autenticação"),
									btn("Remover", "clear:proxy", "btn danger"),
								)
							: ""),
				)
			: "") +
		section(
			"Diagnóstico",
			row(
				"Teste de conexão",
				proxyInfo || "Teste simulado com o modo selecionado.",
				btn(icon("wifi") + "Testar conexão", "test"),
			),
		) +
		note("Nenhuma solicitação será enviada. No modo manual, use falha.local para simular um erro.")
	);
}
function github(_, tab) {
	if (tab === 1)
		return (
			section(
				"Filtros personalizados",
				filters
					.map(([name, kind, value, team], i) =>
						row(
							esc(name),
							esc(kind + " · " + value + (team ? "/" + team : "")),
							`<div class="end">${ib("arrow-up", "Subir " + esc(name), "up:" + i, !i)}${ib("arrow-down", "Descer " + esc(name), "down:" + i, i === filters.length - 1)}${ib("pencil", "Editar " + esc(name), "filter:" + i)}${ib("trash", "Excluir " + esc(name), "delete:" + i)}</div>`,
							badge(kind === "Equipe" ? "users" : "list-filter"),
						),
					)
					.join("") || '<div class="empty">Crie um filtro para repetir uma busca.</div>',
				btn(icon("plus", 15) + "Novo filtro", "filter", "btn primary"),
			) + note("Os filtros ficam disponíveis na aba GitHub da paleta.")
		);
	if (tab === 2)
		return (
			callout(
				"Proposta para os resultados de repositórios. A prévia lateral acompanha a seleção.",
			) +
			section(
				"Busca",
				row(
					"Origem inicial",
					"Listas, organizações e estrelas exigem uma conta.",
					select(
						"Origem inicial",
						"scope",
						state.account === "Pública"
							? ["Todos", "Locais"]
							: ["Todos", "Organizações", "Stars", "Listas", "Locais"],
					),
				) + row("Organização", esc(state.org), btn("Alterar", "org")),
			) +
			section(
				"Projetos locais",
				row(
					"Pasta para clonar",
					esc(state.folder),
					btn("Escolher pasta", "folder"),
					icon("folder"),
				) +
					row(
						"Abrir projetos com",
						"Ao confirmar em um clone local.",
						select("Editor", "editor", ["VS Code", "Finder"]),
						"",
						"editor",
					),
			) +
			section(
				"Prévia",
				row("lume-labs/atlas", "TypeScript · 34 estrelas", btn("Testar repositório", "repo")),
			)
		);
	let cli = state.account === "GitHub CLI";
	return (
		section(
			"Conexão",
			row(
				state.account === "Pública" ? "Busca pública" : dot("@marina"),
				state.account === "Pública"
					? "Apenas repositórios públicos."
					: state.account + " · github.com",
				btn("Trocar conta", "account"),
				badge("github"),
			) +
				(state.account !== "Pública"
					? row(
							"Desconectar do Aleph",
							"Preserva a sessão da CLI e o token salvo.",
							btn("Desconectar", "disconnect"),
						)
					: ""),
			cli ? future : "",
		) +
		section(
			"Token de acesso pessoal",
			row(
				state.token ? "Token salvo no Chaves" : "Nenhum token salvo",
				"Alternativa à conexão pelo GitHub CLI.",
				`<div class="end">${state.token ? ib("trash", "Excluir token", "clear:token") : ""}${btn(state.token ? "Substituir" : "Adicionar token", "token")}</div>`,
				icon("lock"),
				"token",
			),
		) +
		section(
			"Busca",
			row(
				"Filtros personalizados",
				filters.length + " filtros disponíveis",
				btn("Gerenciar", "go:github:1"),
				icon("list-filter"),
			),
		) +
		note(
			"Conta de exemplo. A conexão pela CLI é uma proposta. Nenhuma credencial real é necessária.",
		)
	);
}
function agent(id, tab) {
	const claude = id === "claude",
		name = titleOf(id),
		count = state[id + "Count"];
	if (tab === 4)
		return (
			section(
				"Histórico",
				row(
					count + " conversas salvas",
					"A remoção afeta apenas " + name + ".",
					btn("Limpar histórico", "clear:" + id, "btn danger", count ? "" : "disabled"),
				),
			) +
			section(
				"Novas conversas",
				row(
					"Recursos padrão",
					defaults[id].size + " selecionados",
					btn("Revisar seleção", "summary"),
				),
			)
		);
	if (tab) return library(id, tab);
	const bed = claude && state.auth === "Amazon Bedrock";
	return (
		section(
			"Conexão",
			(claude
				? row(
						"Autenticação",
						"",
						select("Autenticação", "auth", ["Claude Code CLI", "Amazon Bedrock"]),
						"",
						"auth",
					)
				: "") +
				(bed
					? row(
							"Amazon Bedrock",
							esc(state.profile + " · " + state.region),
							btn("Configurar", "bedrock"),
							icon("cloud"),
							"bedrock",
						)
					: row(
							state[id] ? dot("Conectado") : "Login necessário",
							name +
								" CLI · " +
								(state[id]
									? "Conta de exemplo"
									: "Simule a instalação ou use uma sessão existente."),
							state[id] ? btn("Verificar", "check") : btn("Conectar", "login", "btn primary"),
							icon("terminal"),
							"login",
						)),
		) +
		section(
			"Novas conversas",
			row(
				"Modelo padrão",
				"Pode ser alterado por conversa.",
				select(
					"Modelo padrão",
					id + "model",
					claude
						? ["Padrão da CLI", "Sonnet", "Opus", "Haiku"]
						: ["Padrão da CLI", "GPT-5.4", "GPT-5.3-Codex"],
				),
				"",
				"model",
			) +
				(claude
					? row(
							"Permissões",
							"Modo usado pelo Claude Code.",
							select("Permissões", "permission", [
								"Aceitar edições",
								"Apenas planejar",
								"Não perguntar",
								"Automático completo",
							]),
							"",
							"permission",
						)
					: row(
							"Esforço de raciocínio",
							"",
							select("Esforço de raciocínio", "effort", [
								"Padrão da CLI",
								"Baixo",
								"Médio",
								"Alto",
								"Muito alto",
							]),
							"",
							"effort",
						) +
						row(
							"Acesso aos arquivos",
							"Sempre limitado à pasta da conversa.",
							select("Sandbox", "sandbox", ["Somente leitura", "Escrita no projeto"]),
							"",
							"sandbox",
						)),
		) +
		section(
			"Recursos padrão",
			row(
				"Seleção do " + name,
				defaults[id].size + " recursos para novas conversas",
				btn("Revisar seleção", "summary"),
				badge("layers"),
			),
		) +
		note("Alterações nos padrões preservam as conversas existentes.")
	);
}
function library(id, tab) {
	const title = tabs[id][tab],
		isMcp = tab === 3;
	const entries = resources
		.map((r, i) => ({ r, i }))
		.filter(({ r }) => r[3] === tab && (catalog ? !r[4] : r[4]));
	return (
		`<div class="bar"><div class="picker">${btn("Biblioteca", "library", !catalog ? "active" : "")}${!isMcp ? btn("Catálogo", "catalog", catalog ? "active" : "") : ""}</div>${tab === 1 ? btn(icon("plus", 15) + "Importar Skill", "import") : isMcp ? btn(icon("plus", 15) + "Novo servidor", "server") : ""}</div>` +
		`<label class="search">${icon("search", 16)}<input id="resourceSearch" type="search" placeholder="Buscar em ${title}" aria-label="Buscar em ${title}"></label>` +
		section(
			catalog ? "Disponíveis para instalar" : title + " · " + titleOf(id),
			entries
				.map(({ r: [n, src, desc, t, installed, connected], i }) =>
					row(
						esc(n),
						esc(src) + (isMcp ? (connected ? " · Conectado" : " · Aguardando conexão") : ""),
						`<div class="end">${catalog ? btn("Instalar", "install:" + i) : isMcp && !connected ? btn("Conectar", "connect:" + i) : sw("Usar " + n, defaults[id].has(i), "default:" + i)}${ib("chevron-right", "Detalhes de " + esc(n), "detail:" + i)}</div>`,
						badge(["", "book-open", "puzzle", "server"][t]),
					),
				)
				.join("") || '<div class="empty">Nenhum item nesta lista.</div>',
			!catalog ? "<small>Padrão em novas conversas</small>" : "",
		) +
		callout(
			"A biblioteca é compartilhada por Claude e Codex. " +
				(catalog
					? "Instalar não ativa o recurso."
					: "Os controles acima mudam apenas os padrões do " + titleOf(id) + "."),
		) +
		btn("Revisar seleção", "summary")
	);
}
const searchIndex = [
	["Aprendizado local", "general", 0, "learn", "histórico escolhas privacidade"],
	["Análise de uso", "general", 0, "analytics", "telemetria dados privacidade"],
	["Atalho global", "general", 0, "hotkey", "teclado"],
	["Ordem na paleta", "plugins", 0, "", "ativar desativar plugin"],
	["Comandos de teclado", "shortcuts", 0, "", "atalhos"],
	["Proxy", "network", 0, "proxy", "manual sistema ambiente rede conexão"],
	["Aplicativos", "local", 0, "apps", "apps"],
	["Calculadora", "local", 0, "calc"],
	["Favoritos do Chrome", "local", 0, "bookmarks"],
	["Prefixos", "local", 1, "gh", "gh sess"],
	["Token de acesso", "github", 0, "token", "conta login"],
	["Filtros personalizados", "github", 1, "", "equipes"],
	["Repositórios", "github", 2, "", "clonar projeto"],
	["Arquivos e pastas", "files", 0, "files", "spotlight"],
	["Esforço de raciocínio", "codex", 0, "effort"],
	["Acesso aos arquivos", "codex", 0, "sandbox", "permissões sandbox"],
	["Amazon Bedrock", "claude", 0, "auth", "aws"],
	["Permissões", "claude", 0, "permission"],
	...["claude", "codex"].flatMap((id) => [
		["Modelo padrão", id, 0, "model"],
		["Autenticação", id, 0, id === "claude" ? "auth" : "login", "cli conta login"],
		...tabs[id]
			.slice(1)
			.map((t, i) => [
				t,
				id,
				i + 1,
				"",
				"biblioteca " + ["importar", "plugins", "servidores oauth", "histórico"][i],
			]),
	]),
];
searchIndex.push(
	...Object.keys(plugins).map((id) => [titleOf(id), id, 0, "", "plugin ativar configurar"]),
	["Aparência", "general", 0, "appearance", "tema escuro claro"],
	["Exceções e servidor do proxy", "network", 0, "proxy", "senha conexão manual"],
	["Editor de projetos", "github", 2, "editor", "VS Code Finder pasta"],
);
let matches = [],
	cursor = 0;
function search() {
	const q = clean($("#find").value.trim());
	matches = q
		? searchIndex.filter(([label, id, tab, key, extra]) =>
				q.split(/\s+/).every((w) => clean([label, titleOf(id), extra, key].join(" ")).includes(w)),
			)
		: [];
	$("#matches").innerHTML = q
		? matches
				.map(([label, id, t, f], i) =>
					btn(
						(plugins[id] ? logo(id) : icon(pages[id][1])) + body(label, titleOf(id)),
						"go:" + id + ":" + t + ":" + f,
						cursor === i ? "active" : "",
					),
				)
				.join("") || '<span class="empty">Nenhum ajuste encontrado.</span>'
		: "";
	$("#matches .active")?.scrollIntoView({ block: "nearest" });
}
$("#find").oninput = () => {
	cursor = 0;
	search();
};
function clearSearch() {
	$("#find").value = "";
	search();
}
function modal(title, html, ok, submit, danger = false) {
	if (dlg.open) dlg.close();
	dlg.className = "";
	currentDialog = "modal";
	dlg.innerHTML = `<form autocomplete="off"><div class="bar"><h2 id="modalTitle">${title}</h2>${ib("x", "Fechar", "close")}</div><div class="fields">${html}</div>${ok ? `<footer>${btn("Cancelar", "close")}<button class="btn primary ${danger ? "danger" : ""}">${ok}</button></footer>` : ""}</form>`;
	dlg.querySelector("form").onsubmit = (e) => {
		e.preventDefault();
		if (!submit) return;
		for (const input of e.target.querySelectorAll("input[required]")) {
			if (!input.value.trim()) {
				input.value = "";
				input.reportValidity();
				return;
			}
		}
		const data = Object.fromEntries(new FormData(e.target));
		dlg.close();
		submit(data);
		render();
	};
	dlg.showModal();
	(dlg.querySelector("input,select") || dlg.querySelector(".primary"))?.focus();
}
function confirmAction(title, desc, action, run) {
	modal(title, `<p>${desc}</p>`, action, run, true);
}
function guide() {
	modal(
		"Guia do protótipo",
		`<p>Explore o Aleph com dados de exemplo. Recarregue a página para começar de novo. ${future} indica uma hipótese para validar.</p>` +
			[
				["Organizar a paleta", "Ative o Codex, mova-o e teste a ordem com Tab.", "plugins"],
				[
					"Preparar uma conversa",
					"Escolha o modelo, instale uma Skill e ative-a só no Claude.",
					"claude:0",
				],
				["Criar uma busca", "Salve um filtro e experimente-o na paleta.", "github:1"],
				["Revisar um PR", "Passe do GitHub ao rascunho de um agente.", "local:1"],
				[
					"Recuperar uma conexão",
					"Use o proxy manual falha.local e depois corrija o endereço.",
					"network",
				],
				["Buscar um arquivo", "Ative arq e confira o efeito das pastas selecionadas.", "files"],
			]
				.map(
					([l, h, p]) =>
						`<div class="row">${btn(body(l, h) + icon("chevron-right"), "go:" + p, "left")}</div>`,
				)
				.join("") +
			"<p>⌘F busca ajustes. Esc volta. Não informe dados reais.</p>",
	);
}
function move(id, index) {
	order.splice(order.indexOf(id), 1);
	order.splice(index, 0, id);
	preview = enabled()[0];
	render();
	toast("Ordem atualizada");
}
function filterForm(i) {
	const [name = "", type = "Repositórios", value = "", team = ""] = filters[i] || [];
	modal(
		name ? "Editar filtro" : "Novo filtro",
		field("Nome", "name", name, "Ex. Meus projetos") +
			"<label>Tipo" +
			select(
				"Tipo",
				"kind",
				["Repositórios", "Código", "Issues e PRs", "Usuários", "Equipe"],
				type,
			) +
			'</label><div class="fields" id="specific"></div>',
		"Salvar filtro",
		(d) => {
			const entry = [d.name.trim(), d.kind, d.value.trim()];
			if (d.team) entry.push(d.team.trim());
			filters[i] = entry;
			toast("Filtro salvo na aba GitHub");
		},
	);
	const kind = dlg.querySelector("select");
	kind.name = "kind";
	kind.onchange = () => {
		$("#specific").innerHTML =
			kind.value === "Equipe"
				? field("Organização", "value", team ? value : "", "lume-labs") +
					field("Equipe", "team", team, "plataforma")
				: field(
						"Qualificadores",
						"value",
						team ? "" : value,
						"org:lume-labs language:typescript",
						"",
					) + note("Combine termos como org:, language: ou is:open.");
	};
	kind.onchange();
}
function proxyForm() {
	modal(
		"Proxy manual",
		field("Servidor", "host", state.host || "", "proxy.example.com") +
			field("Porta", "port", state.port || 8080, "", 'required type="number" min="1" max="65535"') +
			"<label>Protocolo" +
			select("Protocolo", "protocol", ["http", "https"], state.protocol) +
			"</label>" +
			field("Usuário de exemplo", "user", state.user || "", "", "") +
			field("Exceções", "exceptions", state.exceptions || "", "localhost, .example.com", "") +
			"<p>Simulação sem senha. Use falha.local para testar a recuperação.</p>",
		"Salvar proxy",
		(d) => {
			Object.assign(state, d);
			proxyInfo = "";
			toast("Proxy salvo no protótipo");
		},
	);
	dlg.querySelector("select").name = "protocol";
}

function palette(id, term = "") {
	if (dlg.open) dlg.close();
	paletteId = active.has(id) ? id : enabled()[0];
	selected = 0;
	filterId = -1;
	query = term;
	dlg.className = "palette";
	currentDialog = "palette";
	dlg.innerHTML = `<h2 class="sr" id="modalTitle">Testar paleta</h2>${miniTabs(paletteId, true)}<label class="search">${icon("search", 21)}<input id="query" autocomplete="off" value="${esc(term)}" placeholder="${plugins[paletteId][2]}">${paletteId === "github" ? select("Filtro", "currentFilter", ["Todos", ...filters.map((f) => f[0])], "Todos") : ""}</label><div id="results"></div><footer><small>Dados de exemplo · Tab para trocar</small>${btn("Voltar aos ajustes", "close")}</footer>`;
	dlg.showModal();
	$("#query").focus();
	$("#query").oninput = () => {
		selected = 0;
		query = $("#query").value;
		listResults();
	};
	listResults();
}
function listResults() {
	const q = clean(query.trim());
	const match = ([label]) => clean(label).includes(q);
	if (paletteId === "local") {
		results = [
			...(state.apps
				? [
						["Aleph", "Aplicativo", "fake", "app-window"],
						["Calendário", "Aplicativo", "fake", "app-window"],
					]
				: []),
			...(state.bookmarks ? [["Guia do Aleph", "Favorito do Chrome", "fake", "bookmark"]] : []),
		].filter(match);
		const calc = q.match(/^(\d+)\s*([+*/-])\s*(\d+)$/);
		if (calc && state.calc) {
			const [, a, op, b] = calc;
			const v = { "+": +a + +b, "-": a - b, "*": a * b, "/": a / b }[op];
			results = [
				[Number.isFinite(v) ? String(v) : "Divisão inválida", "Calculadora", "fake", "calculator"],
			];
		}
		if (q.startsWith("gh ") && state.gh && active.has("github"))
			results = [
				[
					"Buscar “" + query.slice(3) + "” no GitHub",
					"Proposta · Enter para continuar",
					"ghsearch",
					"search",
				],
			];
		if (q.startsWith("sess ") && state.sess)
			results = ["claude", "codex"]
				.filter((a) => active.has(a) && state[a + "Count"] && "deploy da api".includes(q.slice(5)))
				.map((a) => ["Deploy da API", titleOf(a), "resume:" + a, "message-square-text"]);
		if (q.startsWith("arq ") && state.files)
			results = [
				...(state.documents ? [["Orçamento anual.pdf", "~/Documents", "fake", "file-text"]] : []),
				...(state.downloads
					? [["Orçamento revisto.xlsx", "~/Downloads", "fake", "file-text"]]
					: []),
			].filter(([l]) => clean(l).includes(q.slice(4)));
	} else if (paletteId === "github") {
		const f = filters[filterId];
		results = (
			f
				? [
						[
							f[1] === "Issues e PRs" ? "#42 · Melhorar a busca" : "lume-labs/atlas",
							f[0] + " · " + f.slice(2).join("/"),
							f[1] === "Issues e PRs" ? "review" : "repo",
							"list-filter",
						],
					]
				: [
						["lume-labs/atlas", state.scope + " · TypeScript", "repo", "git-branch"],
						["guichafy/aleph", "Repositório · TypeScript", "repo:aleph", "git-branch"],
						[
							"#42 · Melhorar a busca",
							"Pull request · Preparar revisão",
							"review",
							"git-pull-request",
						],
					]
		).filter(match);
	} else {
		const agent = paletteId;
		results = state[agent]
			? state[agent + "Count"]
				? [["Deploy da API", "Retomar conversa", "resume:" + agent, "clock-3"]].filter(match)
				: []
			: [];
		results.unshift(
			state[agent]
				? [
						"Nova conversa",
						state[agent + "model"] + " · " + defaults[agent].size + " recursos",
						"compose:" + agent,
						"plus",
					]
				: ["Conectar " + titleOf(agent), "Login necessário", "go:" + agent + ":0", "terminal"],
		);
	}
	$("#results").innerHTML =
		results
			.map(([l, h, a, n], i) =>
				btn(
					badge(n, 19) + body(esc(l), esc(h)) + (i === selected ? icon("corner-down-left") : ""),
					a,
					"result " + (i === selected ? "active" : ""),
				),
			)
			.join("") ||
		'<span class="empty">Nenhum resultado. Tente outro termo ou reveja as fontes de busca.</span>';
	$("#results .active")?.scrollIntoView({ block: "nearest" });
}
function compose(id, review = false, resume = false) {
	if (!state[id]) {
		go(id, 0);
		return;
	}
	modal(
		resume ? "Deploy da API" : "Nova conversa com " + titleOf(id),
		note(
			esc(state[id + "model"]) +
				" · " +
				(resume
					? "Configuração preservada"
					: Array.from(defaults[id], (i) => esc(resources[i][0])).join(", ") ||
						"Sem recursos padrão"),
		) +
			field(
				"Rascunho",
				"prompt",
				review
					? "Revise o PR #42 · https://github.com/lume-labs/atlas/pull/42"
					: resume
						? ""
						: query,
				"Escreva uma mensagem…",
			) +
			note("Nada será enviado a um agente."),
		"Simular envio",
		() => {
			if (!resume) state[id + "Count"]++;
			toast("Mensagem simulada. Nenhum dado foi enviado.");
		},
	);
}
function repo(key = "atlas") {
	const projects = {
		atlas: ["lume-labs/atlas", "Componentes da plataforma · 34 estrelas"],
		aleph: ["guichafy/aleph", "Paleta de comandos para macOS"],
	};
	const [name, desc] = projects[key];
	const path = state.folder + "/" + key;
	const links = Object.entries(projects)
		.map(([k, [title]]) =>
			btn(
				badge("git-branch", 18) + body(k, title.split("/")[0]),
				"repo:" + k,
				"left " + (k === key ? "active" : ""),
			),
		)
		.join("");
	modal(
		"Repositórios " + future,
		`<div class="repo"><div>${links}</div><div><h2>${name}</h2>${note("TypeScript · " + desc)}${callout(esc(path) + " · " + state.editor)}${note(state[name] ? "Disponível neste Mac · Simulação" : "Confirme o destino para simular o clone.")}</div></div>`,
		state[name] ? "Abrir no " + state.editor : "Simular clone",
		() => {
			if (state[name]) toast("Abertura simulada no " + state.editor);
			else {
				state[name] = true;
				repo(key);
			}
		},
	);
	dlg.classList.add("wideDialog");
}
function run(action) {
	if (!action) return;
	const [op, k, t, f] = action.split(":"),
		i = Number(k),
		[id, tab] = route;
	if (dlg.open) dlg.close();
	clearSearch();
	if (op === "go") {
		go(k, t, f);
		return;
	}
	if (op === "close") return;
	if (op === "guide") return guide();
	if (op === "menu") {
		win.classList.toggle(matchMedia("(max-width:840px)").matches ? "open" : "closed");
		return;
	}
	if (op === "zoom") {
		win.classList.toggle("zoom");
		return;
	}
	if (op === "theme") document.documentElement.classList.toggle("dark");
	if (op === "back" || op === "next") {
		pos += op === "back" ? -1 : 1;
		route = stack[pos];
		catalog = false;
		resourceQuery = "";
		article.scrollTop = 0;
	}
	if (op === "preview") preview = k;
	if (op === "palette") return palette(k || (active.has(id) ? id : enabled()[0]));
	if (op === "ghsearch") return palette("github", query.slice(3));
	if (op === "samplefile") return palette("local", "arq orçamento");
	if (op === "returnSearch") return palette(paletteId, query);
	if (op === "fake") return toast("Ação simulada na paleta");
	if (op === "repo") return repo(k);
	if (op === "compose" || op === "draft" || op === "resume")
		return compose(k, op === "draft", op === "resume");
	if (op === "review") {
		const agents = enabled().filter((p) => ["claude", "codex"].includes(p));
		return modal(
			"Preparar revisão " + future,
			"<p>PR #42 · Melhorar a busca</p>" +
				(!active.has("github")
					? btn("Ativar GitHub", "go:github")
					: agents.length
						? agents
								.map((a) =>
									btn(
										logo(a) + " " + (state[a] ? "Preparar no " : "Conectar ") + titleOf(a),
										state[a] ? "draft:" + a : "go:" + a + ":0",
									),
								)
								.join("")
						: btn("Ativar um agente", "go:plugins")) +
				note("Você poderá editar o rascunho antes do envio."),
		);
	}
	if (op === "toggle") {
		if (active.has(k) && active.size === 1) return toast("Mantenha pelo menos um plugin ativo.");
		if (active.has(k)) active.delete(k);
		else active.add(k);
		preview = enabled()[0];
	}
	if (op === "move")
		return modal(
			"Mover " + titleOf(k),
			order
				.map((p, j) => btn(j + 1 + "º lugar" + (p === k ? " · atual" : ""), "place:" + k + ":" + j))
				.join(""),
		);
	if (op === "place") return move(k, +t);
	if (op === "flag") {
		if (k === "learn" && state.learn)
			return confirmAction(
				"Desativar o aprendizado?",
				"Isso também apaga o histórico de escolhas deste Mac.",
				"Desativar e apagar",
				() => {
					state.learn = false;
					toast("Aprendizado desativado");
				},
			);
		state[k] = !state[k];
	}
	if (op === "clear")
		return confirmAction(
			k === "proxy" ? "Remover proxy?" : k === "token" ? "Excluir token?" : "Limpar histórico?",
			k === "learn"
				? "O aprendizado continuará ativo."
				: k === "proxy"
					? "O Aleph voltará ao modo automático."
					: k === "token"
						? "O acesso por token ficará indisponível."
						: "As conversas de " + titleOf(k) + " serão apagadas. Essa ação não pode ser desfeita.",
			"Confirmar",
			() => {
				if (k === "proxy") {
					Object.assign(state, {
						proxy: "Automático",
						host: "",
						user: "",
						exceptions: "",
						port: 8080,
					});
					proxyInfo = "";
				} else if (k === "token") {
					state.token = false;
					if (state.account === "Token") {
						state.account = "Pública";
						state.scope = "Todos";
					}
				} else if (k !== "learn") state[k + "Count"] = 0;
				toast("Alteração simulada");
			},
		);
	if (op === "proxy") return proxyForm();
	if (op === "test")
		proxyInfo =
			state.proxy === "Manual" && (!state.host || state.host === "falha.local")
				? "Falha ao conectar. Edite o servidor e teste novamente."
				: "Conexão bem-sucedida · Simulação";
	if (op === "filter") return filterForm(k === undefined ? filters.length : i);
	if (op === "up" || op === "down") {
		let j = i + (op === "up" ? -1 : 1);
		[filters[i], filters[j]] = [filters[j], filters[i]];
	}
	if (op === "delete")
		return confirmAction(
			"Excluir filtro?",
			"Remover “" + esc(filters[i][0]) + "” da paleta.",
			"Excluir",
			() => filters.splice(i, 1),
		);
	if (op === "disconnect" || op === "public") {
		state.account = "Pública";
		state.scope = "Todos";
	}
	if (op === "account")
		return modal(
			"Conectar ao GitHub",
			btn("Usar @marina do GitHub CLI", "cli") +
				btn(state.token ? "Usar token salvo" : "Adicionar token", "token") +
				btn("Usar busca pública", "public") +
				note("Simulação local. Nenhuma sessão será acessada."),
		);
	if (op === "cli") state.account = "GitHub CLI";
	if (op === "token")
		return modal(
			"Token de acesso pessoal",
			callout("Use o token fictício abaixo. Não cole credenciais reais.") +
				field("Token de exemplo", "example", "ghp_demo_aleph", "", "readonly"),
			"Usar token",
			() => {
				state.token = true;
				state.account = "Token";
			},
		);
	if (op === "org" || op === "folder")
		return modal(
			op === "org" ? "Organização" : "Pasta para projetos",
			field(op === "org" ? "Nome" : "Caminho de exemplo", op, state[op]),
			"Salvar",
			(d) => Object.assign(state, d),
		);
	if (op === "check") toast("Conexão verificada · Simulação");
	if (op === "login")
		return modal(
			"Conectar " + titleOf(id),
			"<p>O Aleph usa a autenticação da CLI. Neste protótipo, a instalação e o login são simulados.</p>" +
				btn("Simular CLI ausente", "missing"),
			"Simular login",
			() => {
				state[id] = true;
				toast("Conta conectada");
			},
		);
	if (op === "missing")
		return modal(
			"CLI não encontrada",
			"<p>Simule a instalação para continuar. Nenhum comando será executado.</p>",
			"Simular instalação",
			() => run("login"),
		);
	if (op === "bedrock")
		return modal(
			"Amazon Bedrock",
			field("Endpoint", "endpoint", state.endpoint) +
				field("Perfil AWS", "profile", state.profile) +
				field("Região", "region", state.region),
			"Salvar",
			(d) => Object.assign(state, d),
		);
	if (op === "library" || op === "catalog") {
		catalog = op === "catalog";
		resourceQuery = "";
	}
	if (op === "summary")
		return modal(
			"Padrões do " + titleOf(id),
			note("Somente para novas conversas.") +
				[1, 2, 3]
					.map((n) =>
						row(
							tabs[id][n],
							Array.from(defaults[id])
								.filter((j) => resources[j][3] === n)
								.map((j) => esc(resources[j][0]))
								.join(", ") || "Nenhum",
							btn("Editar", "go:" + id + ":" + n),
						),
					)
					.join(""),
		);
	if (op === "default") {
		const d = defaults[id];
		if (d.has(i)) d.delete(i);
		else d.add(i);
		toast("Padrões do " + titleOf(id) + " atualizados");
	}
	if (op === "detail" || op === "install") {
		const [n, s, desc, type, installed, connected] = resources[i];
		return modal(
			esc(n),
			note(esc(s)) +
				"<p>" +
				esc(desc) +
				"</p>" +
				callout(
					installed
						? "Instalado na biblioteca compartilhada."
						: "A instalação é compartilhada e não altera os padrões dos agentes.",
				) +
				(type === 3 ? btn("Editar servidor", "editServer:" + i) : "") +
				(installed ? btn("Remover da biblioteca", "remove:" + i, "btn danger") : ""),
			!installed
				? "Instalar"
				: type === 3 && !connected
					? "Conectar"
					: defaults[id].has(i)
						? "Desativar para " + titleOf(id)
						: "Usar no " + titleOf(id),
			() => {
				if (!installed) {
					resources[i][4] = true;
					catalog = false;
					resourceQuery = "";
					toast("Instalado. Ative o recurso para usá-lo por padrão.");
				} else run(type === 3 && !connected ? "connect:" + i : "default:" + i);
			},
		);
	}
	if (op === "editServer") {
		const r = resources[i];
		modal(
			"Editar servidor",
			field("Nome", "serverName", r[0]) +
				field(r[1] === "stdio" ? "Comando" : "URL", "url", r[2]) +
				callout("Ao mudar o destino, revise a conexão e os padrões de cada agente."),
			"Salvar servidor",
			(d) => {
				r[0] = d.serverName;
				if (r[2] !== d.url) {
					r[2] = d.url;
					r[5] = r[1] === "stdio";
					defaults.claude.delete(i);
					defaults.codex.delete(i);
				}
			},
		);
		return;
	}
	if (op === "remove")
		return confirmAction(
			"Remover da biblioteca?",
			"Claude e Codex perderão acesso a este item em novas conversas. As conversas existentes serão preservadas.",
			"Remover",
			() => {
				resources[i][4] = false;
				defaults.claude.delete(i);
				defaults.codex.delete(i);
			},
		);
	if (op === "connect")
		return modal(
			"Conectar servidor",
			note("Autorização OAuth simulada. A conexão não ativa este servidor nas conversas."),
			"Simular autorização",
			() => {
				resources[i][5] = true;
				toast("Servidor conectado. Escolha se deseja ativá-lo.");
			},
		);
	if (op === "server" || op === "import") {
		const mcp = op === "server";
		modal(
			mcp ? "Novo servidor MCP" : "Importar Skill",
			field("Nome", "name", mcp ? "Design" : "Testes") +
				(mcp
					? "<label>Transporte" +
						select("Transporte", "transport", ["HTTP · OAuth", "stdio"]) +
						"</label>"
					: "") +
				field(
					mcp ? "Endereço ou comando" : "URL pública do GitHub",
					"url",
					mcp ? "https://design.example.com/mcp" : "https://github.com/exemplo/testes",
				) +
				note("Use dados fictícios. Nada será executado ou baixado."),
			"Adicionar à biblioteca",
			(d) => {
				resources.push([
					d.name,
					d.transport || "GitHub",
					d.url,
					mcp ? 3 : 1,
					true,
					d.transport === "stdio",
				]);
				catalog = false;
				resourceQuery = "";
				toast("Adicionado à biblioteca");
			},
		);
		setTransport();
		return;
	}
	render();
}
function setTransport() {
	const s = dlg.querySelector("select");
	if (s) {
		s.name = "transport";
		s.onchange = () => {
			dlg.querySelector("[name=url]").value =
				s.value === "stdio" ? "servidor-local" : "https://design.example.com/mcp";
		};
	}
}
document.addEventListener("click", (e) => {
	const el = e.target.closest("[data-do]");
	if (!e.target.closest("#searchbox")) clearSearch();
	if (!el) return;
	const action = el.dataset.do;
	run(action);
	if (!dlg.open && !action.startsWith("go:"))
		Array.from(document.querySelectorAll("button[data-do]"))
			.find((b) => b.dataset.do === action)
			?.focus({ preventScroll: true });
});
document.addEventListener("change", (e) => {
	const k = e.target.dataset.key;
	if (!k || e.target.closest("form")) return;
	if (k === "currentFilter") {
		filterId = e.target.selectedIndex - 1;
		selected = 0;
		listResults();
		$("#query").focus();
		return;
	}
	state[k] = e.target.value;
	if (k === "proxy") proxyInfo = "";
	render();
	document.querySelector('[data-key="' + k + '"]')?.focus();
});
document.addEventListener("keydown", (e) => {
	const key = e.key;
	if (dlg.open) {
		if (currentDialog !== "palette") return;
		if (key === "Tab" && ((e.target.id === "query" && !e.shiftKey) || e.ctrlKey)) {
			e.preventDefault();
			palette(
				enabled()[
					(enabled().indexOf(paletteId) + (e.shiftKey ? active.size - 1 : 1)) % active.size
				],
			);
			return;
		}
		if (e.target.id !== "query" || !results.length) return;
		if (key === "ArrowUp" || key === "ArrowDown") {
			e.preventDefault();
			selected = (selected + results.length + (key === "ArrowUp" ? -1 : 1)) % results.length;
			listResults();
		}
		if (key === "Enter" || ((e.metaKey || e.ctrlKey) && key === "k")) {
			e.preventDefault();
			const [, , act] = results[selected];
			if (key === "Enter") run(act);
			else
				modal(
					"Ações",
					btn(act === "review" ? "Preparar revisão" : "Abrir resultado", act) +
						btn("Simular cópia", "fake") +
						btn("Voltar à busca", "returnSearch"),
				);
		}
		return;
	}
	if ((e.metaKey || e.ctrlKey) && key.toLowerCase() === "f") {
		e.preventDefault();
		win.classList.remove("closed");
		win.classList.add("open");
		$("#find").focus();
		$("#find").select();
		return;
	}
	if (key === "Escape") {
		if ($("#find").value) clearSearch();
		else win.classList.remove("open");
		return;
	}
	if (e.target !== $("#find") || !matches.length) return;
	if (["ArrowUp", "ArrowDown"].includes(key)) {
		e.preventDefault();
		cursor = (cursor + matches.length + (key === "ArrowUp" ? -1 : 1)) % matches.length;
		search();
	}
	if (key === "Enter") $("#matches .active").click();
});
let dragId;
article.ondragstart = (e) => {
	dragId = e.target.closest("[data-plugin]")?.dataset.plugin;
	if (dragId) e.dataTransfer.setData("text/plain", dragId);
};
article.ondragover = (e) => {
	const r = e.target.closest("[data-plugin]");
	if (r && dragId) {
		e.preventDefault();
		$(".drop")?.classList.remove("drop");
		r.classList.add("drop");
	}
};
article.ondragend = () => {
	dragId = null;
	$(".drop")?.classList.remove("drop");
};
article.ondrop = (e) => {
	const r = e.target.closest("[data-plugin]");
	if (r && dragId) {
		e.preventDefault();
		move(dragId, order.indexOf(r.dataset.plugin));
		dragId = null;
	}
};
render();
