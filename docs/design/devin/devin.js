// Ícones Lucide sob a licença incluída em ../settings/icons.js.
const extraIcons = {
	Orbit:
		'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-orbit" aria-hidden="true"><path d="M20.341 6.484A10 10 0 0 1 10.266 21.85"></path><path d="M3.659 17.516A10 10 0 0 1 13.74 2.152"></path><circle cx="12" cy="12" r="3"></circle><circle cx="19" cy="5" r="2"></circle><circle cx="5" cy="19" r="2"></circle></svg>',
	ArrowLeft:
		'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-arrow-left" aria-hidden="true"><path d="m12 19-7-7 7-7"></path><path d="M19 12H5"></path></svg>',
	Paperclip:
		'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-paperclip" aria-hidden="true"><path d="m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551"></path></svg>',
	Square:
		'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-square" aria-hidden="true"><rect width="18" height="18" x="3" y="3" rx="2"></rect></svg>',
	FilePenLine:
		'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-file-pen-line lucide-file-signature" aria-hidden="true"><path d="M14.364 13.634a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506l4.013-4.009a1 1 0 0 0-3.004-3.004z"></path><path d="M14.487 7.858A1 1 0 0 1 14 7V2"></path><path d="M20 19.645V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l2.516 2.516"></path><path d="M8 18h1"></path></svg>',
	LogIn:
		'<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-log-in" aria-hidden="true"><path d="m10 17 5-5-5-5"></path><path d="M15 12H3"></path><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"></path></svg>',
};
function svg(name) {
	if (extraIcons[name]) return extraIcons[name];
	const key = name.replace(/([a-z])([A-Z0-9])/g, "$1-$2").toLowerCase();
	const path =
		icons[key] ||
		icons[{ "message-square": "message-square-text", "circle-alert": "circle-exclamation-point" }[key]];
	return (
		'<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' +
		path +
		"</svg>"
	);
}
const el = (id) => document.getElementById(id),
	escapeText = (t) => t.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const prompts = [
	[
		"Corrigir o cálculo do frete",
		"frete",
		"Verifique por que o frete grátis falha em compras de exatamente R$ 150. Corrija o cálculo e rode os testes.",
	],
	["Revisar a importação de clientes", "clientes", "Quais casos faltam nos testes de importação?"],
	["Documentar a API de pedidos", "pedidos", "Resuma os parâmetros da listagem de pedidos."],
];
function conversation(title, folder, text, sample = -1) {
	return {
		title,
		folder,
		text,
		sample,
		age: ["8 min", "2 h", "1 dia"][sample] ?? "agora",
		turn: sample > 0 ? 2 : 0,
		model: 0,
		servers: [],
		follow: [],
		reply: "",
	};
}
const defaults = () => ({
	page: 2,
	choice: 0,
	order: ["general", "github", "claude", "codex", "devin"],
	get enabled() {
		return this.order.includes("devin");
	},
	history: ["general"],
	position: 0,
	tab: "general",
	sidebar: innerWidth > 760,
	defaultModel: 0,
	conversations: prompts.map((args, index) => conversation(...args, index)),
	nextId: 1,
	get active() {
		return this.conversations[this.selected];
	},
	selected: 0,
	linked: false,
	auth: "ok",
	draft: "",
	model: 0,
	server: [],
});
let s = defaults(),
	timer;
const btn = (action, label, cls = "", attr = "") =>
	`<button type="button" data-do="${action}" class="${cls}" ${attr}>${label}</button>`;
const tabs = (a, p, active) =>
	a.map((x, i) => btn(p + i, x, "", 'aria-pressed="' + (i === active) + '"')).join("");
const connectionStatus = () =>
	s.auth === "ok"
		? '<span class="row"><i class="dot"></i>Conectado</span>'
		: s.auth === "login"
			? "Login necessário"
			: s.auth === "isolated"
				? "Perfil isolado necessário"
				: "CLI ausente";
const countLabel = () =>
	s.conversations.length === 1 ? "1 conversa" : s.conversations.length + " conversas";
const model = (settings = false) =>
	`<select aria-label="Modelo${settings ? " padrão" : ""}" id="model" ${s.auth !== "ok" ? "disabled" : ""}>${["Padrão do Devin", "Sonnet", "Opus"].map((m, i) => `<option value="${i}" ${(settings ? s.defaultModel : s.model) === i ? "selected" : ""}>${m}</option>`).join("")}</select>`;
const plugins = {
	general: ["Busca local", "mark.svg", "Aplicativos, cálculos e favoritos do Chrome"],
	github: ["GitHub", null, "Repositórios, código, issues e pull requests"],
	claude: ["Claude Code", "claude-code.svg", "Conversas e projetos com o Claude"],
	codex: ["Codex", "codex.svg", "Conversas e projetos com o Codex"],
	devin: ["Devin", null, "Conversas e projetos locais com o Devin CLI"],
};
const pages = { general: "Preferências", mcp: "MCP", sessions: "Sessões" };
const assets = "../../../site/public/icons/";
function mark(id) {
	const body = plugins[id][1]
		? `<img alt="" src="${assets + plugins[id][1]}">`
		: id === "github"
			? `<svg viewBox="0 0 24 24" fill="currentColor">${githubPath}</svg>`
			: svg("Orbit");
	return `<span class="mark ${id}">${body}</span>`;
}
function strip() {
	return `<div class="strip">${s.order.map((id) => (id === "devin" ? btn("p0", mark(id) + "Devin", "on") : `<span>${mark(id)}${plugins[id][0]}</span>`)).join("")}${btn("p2", svg("Settings2") + "Configurações")}</div>`;
}
const entry = (name, hint, controls, key) =>
	`<div class="entry" data-setting="${key}" tabindex="-1"><div><b>${name}</b><small>${hint}</small></div>${controls}</div>`;
const group = (name, rows) => `<div class="group"><h3>${name}</h3><div class="rows">${rows}</div></div>`;
const current = () => s.history[s.position];
const servers = ["Documentação da equipe", "Projetos"];
function preferences() {
	const info = {
		ok: [
			'<span class="green">Conectado via Devin CLI</span>',
			(s.isolated ? "Perfil isolado" : "Perfil do CLI") + " · ACP · versão 3000.17.16",
			"Verificar",
		],
		missing: ["CLI ausente", "O comando devin não foi encontrado neste Mac.", "Ver instalação"],
		login: [
			"Login necessário",
			"Autorize o acesso pelo Terminal usando sua conta do Devin.",
			"Entrar no Devin",
		],
		isolated: [
			"Perfil isolado necessário",
			"O login atual carrega configurações globais. Entre em um perfil separado para manter o isolamento.",
			"Entrar em perfil isolado",
		],
	}[s.auth];
	return (
		group(
			"Conexão",
			entry(
				info[0],
				info[1] + ' <span id="verified" role="status"></span>',
				btn("verify", info[2], s.auth === "ok" ? "alt" : "primary"),
				"auth",
			),
		) +
		group(
			"Novas conversas",
			entry("Modelo padrão", "Pode ser alterado ao iniciar cada conversa.", model(true), "model") +
				entry(
					"Permissões",
					"Quando o Devin pedir autorização, revise a ação no chat.",
					'<span class="row muted">' + svg("ShieldCheck") + " Permitir uma vez ou recusar</span>",
					"permission",
				) +
				entry(
					"Pasta da conversa",
					"Cada conversa usa uma pasta própria neste Mac.",
					'<span class="row muted">' + svg("Folder") + " projects/…</span>",
					"folder",
				),
		) +
		group(
			"Servidores MCP",
			entry(
				"Seleção por conversa",
				"Conectar um servidor não o ativa nas conversas.",
				btn("go:mcp", "Gerenciar servidores", "alt"),
				"resources",
			),
		)
	);
}
function mcp() {
	return `<div class="spread mcpHead"><div><h3>Servidores MCP</h3><small>Escolha os servidores em Configurar antes de enviar a primeira mensagem.</small></div>${btn("newServer", svg("Plus") + "Novo servidor", "alt")}</div>
 <div class="rows">${servers.map((n, i) => entry(svg("Server") + " " + n, !i || s.linked ? "HTTP · Conectado" : "HTTP · Login necessário", !i || s.linked ? btn("details:" + i, "Ver detalhes", "alt") : btn("connect", "Conectar", "alt"), "server" + i)).join("")}</div>
 <p class="muted">O cadastro é compartilhado entre agentes. O Devin começa cada conversa sem servidores selecionados.</p>`;
}
function sessions() {
	return group(
		"Histórico",
		entry(
			countLabel(),
			"Somente conversas do Devin neste Mac.",
			btn("clear", "Limpar histórico", "alt danger", !s.conversations.length ? "disabled" : ""),
			"sessions",
		),
	);
}
function selectResources() {
	return modal(
		"Servidores MCP",
		"<p>Somente os servidores selecionados estarão disponíveis nesta conversa.</p>" +
			servers
				.map(
					(n, i) =>
						`<label><input type="checkbox" value="${n}" ${s.server.includes(n) ? "checked" : ""} ${i && !s.linked ? "disabled" : ""}>${n}${i && !s.linked ? '<small class="warn">Login necessário</small>' : ""}</label>`,
				)
				.join("") +
			btn("go:mcp", "Gerenciar servidores", "plain"),
		"save",
		"Aplicar",
	);
}
function toggle(id) {
	const active = s.order.includes(id);
	return btn(
		"toggle:" + id,
		"",
		"switch",
		`role="switch" aria-label="${active ? "Desabilitar" : "Habilitar"} ${plugins[id][0]}" aria-checked="${active}" ${active && s.order.length === 1 ? "disabled" : ""}`,
	);
}
function overview() {
	const all = [...s.order, ...Object.keys(plugins).filter((id) => !s.order.includes(id))];
	return `<h2>Plugins</h2><p class="muted">Escolha os plugins e defina a ordem das abas na paleta.</p>
 <div class="preview">${strip()}</div><div class="spread"><h3>Ordem na paleta</h3><small>${s.order.length} de ${all.length} ativos</small></div>
 <div class="rows">${all.map((id, i) => entry(plugins[id][0], plugins[id][2], `<div class="row">${s.order.includes(id) ? btn("up:" + id, svg("ArrowUp"), "", 'aria-label="Mover ' + plugins[id][0] + ' para cima" ' + (!i ? "disabled" : "")) : ""}${toggle(id)}${id === "devin" ? btn("go:" + s.tab, svg("ChevronRight"), "", 'aria-label="Configurar Devin"') : ""}</div>`, id).replace("<div><b>", mark(id) + "<div><b>")).join("")}</div>`;
}
function scenario() {
	return `<label class="row">Simular CLI <select id="auth">${Object.entries({
		ok: "Conectado",
		login: "Sem login",
		isolated: "Perfil isolado necessário",
		missing: "CLI ausente",
	})
		.map(([k, v]) => `<option value="${k}" ${s.auth === k ? "selected" : ""}>${v}</option>`)
		.join("")}</select></label>`;
}
function settings() {
	const page = current(),
		overviewOpen = page === "plugins";
	const general = [
		["Settings2", "Geral"],
		["Blocks", "Plugins"],
		["Keyboard", "Atalhos"],
		["Network", "Rede"],
		["FolderSearch", "Arquivos e pastas"],
	];
	const side = `<aside><div class="logo row"><img src="${assets}icon.png" alt="">Aleph</div>
 <div class="lookup"><label class="row">${svg("Search")}<input id="find" autocomplete="off" aria-label="Buscar ajustes" role="combobox" aria-expanded="false" aria-controls="matches" placeholder="Buscar ajustes"><span>⌘F</span></label><div id="matches" role="listbox" hidden></div></div>
 <nav aria-label="Seções de Configurações"><small>Aplicativo</small>
 ${general.map(([ic, name]) => (name === "Plugins" ? btn("go:plugins", svg(ic) + name, overviewOpen ? "on" : "") : `<span>${svg(ic)}${name}</span>`)).join("")}
 <small>Configurar plugins</small>
 ${Object.entries(plugins)
		.map(([id, [name]]) => {
			const label = mark(id) + name + (s.order.includes(id) ? "" : '<small class="right">Inativo</small>');
			return id === "devin" ? btn("go:" + s.tab, label, !overviewOpen ? "on" : "") : `<span>${label}</span>`;
		})
		.join("")}</nav></aside>`;
	return `<div class="window prefs">${s.sidebar ? side + btn("sidebar", "", "shade", 'aria-label="Fechar menu"') : ""}
 <div class="panel"><div class="toolbar row">${btn("sidebar", svg("PanelLeft"), "", 'aria-label="Alternar barra lateral"')}${btn("back", svg("ChevronLeft"), "", 'aria-label="Voltar" ' + (!s.position ? "disabled" : ""))}${btn("forward", svg("ChevronRight"), "", 'aria-label="Avançar" ' + (s.position + 1 >= s.history.length ? "disabled" : ""))}
 <span class="row extra">Configurações ${svg("ChevronRight")} ${btn("go:plugins", "Plugins")}</span>
 ${btn("try", svg("Play") + "Testar paleta", "alt right")}${btn("p0", svg("X"), "", 'aria-label="Fechar configurações"')}</div>
 <article>${
		overviewOpen
			? overview()
			: `<div class="row heading">${mark("devin")}<div><h2>Devin</h2><div class="muted">${plugins.devin[2]}</div></div>
 <small class="right">${s.enabled ? "Ativo" : "Inativo"}</small>${toggle("devin")}</div>
 <nav class="tabs" aria-label="Devin">${Object.entries(pages)
		.map(([id, name]) => btn("go:" + id, name, "", 'aria-pressed="' + (page === id) + '"'))
		.join("")}</nav>
 ${s.enabled ? "" : '<p class="notice">Você pode configurar este plugin agora. Ative-o para exibi-lo na paleta.</p>'}
 ${{ general: preferences, mcp, sessions }[page]()}`
 }</article></div></div>`;
}
const targets = [
	["Autenticação", "general", "auth", "conexão CLI login ACP conta perfil isolado"],
	["Modelo padrão", "general", "model", "novas conversas"],
	["Permissões", "general", "permission", "aprovação autorizar"],
	["Pasta da conversa", "general", "folder", "projeto arquivos"],
	["Servidores MCP", "mcp", "", "recursos HTTP OAuth stdio"],
	["Histórico de conversas", "sessions", "sessions", "limpar apagar"],
	["Devin", "general", "", "ativar desativar plugin"],
];
let matches = [],
	cursor = 0;
const normal = (text) =>
	text
		.toLowerCase()
		.normalize("NFD")
		.replace(/[\u0300-\u036f]/g, "");
function search() {
	const q = normal(el("find").value.trim());
	matches = targets.filter(
		(t) => q && q.split(/\s+/).every((word) => normal(["Devin", pages[t[1]], ...t].join(" ")).includes(word)),
	);
	const results = el("matches");
	results.hidden = !q;
	el("find").setAttribute("aria-expanded", String(!!q));
	el("find").removeAttribute("aria-activedescendant");
	if (matches.length) el("find").setAttribute("aria-activedescendant", "r" + cursor);
	results.innerHTML =
		matches
			.map(([name, page], i) =>
				btn(
					"hit:" + i,
					mark("devin") + `<div>${name}<small>Devin › ${pages[page]}</small></div>`,
					i === cursor ? "on" : "",
					`role="option" id="r${i}" aria-selected="${cursor === i}" tabindex="-1"`,
				),
			)
			.join("") || "<p>Nenhum ajuste encontrado.</p>";
	el("r" + cursor)?.scrollIntoView({ block: "nearest" });
}
function navigate(page, setting) {
	if (current() !== page) {
		s.history = s.history.slice(0, s.position + 1).slice(-49);
		s.position = s.history.push(page) - 1;
	}
	if (page !== "plugins") s.tab = page;
	if (innerWidth <= 760) s.sidebar = false;
	s.page = 2;
	el("modal").close();
	render();
	const row = setting && document.querySelector('[data-setting="' + setting + '"]');
	if (row) {
		row.scrollIntoView({ block: "center" });
		(row.querySelector("button:not(:disabled),select:not(:disabled)") || row).focus();
	} else {
		const heading = document.querySelector("article h2");
		heading.tabIndex = -1;
		heading.focus({ preventScroll: true });
	}
}
function settingsKey(e) {
	if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f") {
		e.preventDefault();
		if (!s.sidebar) {
			s.sidebar = true;
			render();
		}
		el("find").focus();
		el("find").select();
		return true;
	}
	if (e.target.id !== "find" || !e.target.value) return false;
	if (e.key === "Escape") {
		e.target.value = "";
		search();
		return true;
	}
	if (!matches.length) return false;
	if (e.key === "Enter") {
		e.preventDefault();
		navigate(matches[cursor][1], matches[cursor][2]);
		return true;
	}
	if (["ArrowUp", "ArrowDown"].includes(e.key)) {
		e.preventDefault();
		cursor = (cursor + (e.key === "ArrowDown" ? 1 : -1) + matches.length) % matches.length;
		search();
		return true;
	}
	return false;
}
document.addEventListener("input", (e) => {
	if (e.target.id === "find") {
		cursor = 0;
		search();
	}
});
document.addEventListener("mousedown", (e) => {
	if (e.target.closest("#matches")) e.preventDefault();
});
document.addEventListener("focusout", (e) => {
	if (e.target.id === "find" && el("find") === e.target) {
		e.target.value = "";
		search();
	}
});
function handleSettings(action) {
	const [op, id] = action.split(":");
	if (op === "hit") {
		navigate(matches[id][1], matches[id][2]);
		return true;
	}
	if (op === "go") {
		navigate(id);
		return true;
	}
	if (op === "p2" && (!s.enabled || s.auth !== "ok")) {
		navigate("general");
		return true;
	}
	if (op === "try") {
		if (s.enabled) act("p0");
		else
			modal(
				"Devin inativo",
				"<p>O Aleph abriria " +
					plugins[s.order[0]][0] +
					", o primeiro plugin ativo. Ative o Devin para testar sua paleta nesta simulação.</p>",
			);
		return true;
	}
	if (op === "back" || op === "forward") {
		s.position += op === "back" ? -1 : 1;
		if (current() !== "plugins") s.tab = current();
	}
	if (op === "sidebar") s.sidebar = !s.sidebar;
	if (op === "toggle")
		s.order = s.order.includes(id) ? s.order.filter((name) => name !== id) : [...s.order, id];
	if (op === "up") {
		const i = s.order.indexOf(id);
		if (i > 0) s.order.splice(i - 1, 0, ...s.order.splice(i, 1));
	}
	if (op === "clear") {
		modal(
			"Limpar histórico do Devin?",
			`<p>Você vai excluir ${countLabel()} e os arquivos dos projetos que ficarem sem conversas. Essa ação não pode ser desfeita.</p>` +
				btn("close", "Cancelar", "alt"),
			"confirmClear",
			"Excluir conversas",
		);
		return true;
	}
	if (op === "confirmClear") {
		s.conversations = [];
		s.choice = s.selected = 0;
		clearTimeout(timer);
		el("modal").close();
	}
	if (op === "connect") {
		modal(
			"Conectar Projetos",
			"<p>O login será compartilhado. A seleção continua separada por conversa.</p>",
			"linked",
			"Simular conexão",
		);
		return true;
	}
	if (op === "linked") {
		s.linked = true;
		el("modal").close();
	}
	if (op === "details") {
		modal(
			servers[id],
			"<p>Conexão HTTP disponível no registro compartilhado. Selecione em Configurar para usar em uma nova conversa.</p>",
		);
		return true;
	}
	if (op === "newServer") {
		modal(
			"Novo servidor",
			"<p>O editor compartilhado permite cadastrar servidores HTTP ou stdio. Esta simulação usa apenas os dois servidores de exemplo.</p>",
		);
		return true;
	}
	if (op === "proceed") s.isolated = s.auth === "isolated";
	return false;
}

function compose(chat = false) {
	const busy = chat && [0, 1].includes(s.active.turn),
		value = chat ? s.active.reply : s.draft;
	return `<div class="compose"><textarea aria-label="Mensagem para Devin" id="msg" placeholder="${chat ? "Pergunte algo ao Devin…" : "O que vamos fazer com Devin?"}" rows="2">${escapeText(value)}</textarea><div class="tools">
 ${chat ? btn("attach", svg("Paperclip"), "", 'aria-label="Anexar imagem"') : ""}
 ${chat ? '<span style="padding:4px">' + ["Padrão do Devin", "Sonnet", "Opus"][s.active.model ?? 0] + "</span>" : model()}
 ${btn("resources", svg("Settings2") + (chat ? "MCP (" + s.active.servers.length + ")" : "Configurar" + (s.server.length ? " (" + s.server.length + ")" : "")), "", "")}
 <span class="right extra">${busy ? "" : "⇧↵ nova linha"}</span>${busy ? btn("stop", svg("Square"), "primary send", 'aria-label="Parar" title="Parar"') : btn("send", svg("ArrowUp"), "primary send", 'aria-label="Enviar" id="send" ' + (value.trim() ? "" : "disabled"))}</div></div>`;
}
function sessionRow(item, index) {
	const selected = s.choice === index;
	const readOnly = item.sample === 2 || !s.enabled || s.auth !== "ok";
	const label = readOnly ? "Consultar" : "Retomar";
	return btn(
		"open" + index,
		svg("MessageSquare") +
			`<span>${escapeText(item.title)}<small>projects/${item.folder} · ${item.sample === 2 ? "Só histórico · " : ""}${item.age}</small></span>` +
			`<span class="right">${selected ? label + " ↵" : ""}</span>`,
		"session " + (selected ? "chosen" : ""),
	);
}
function palette() {
	let ready = s.enabled && s.auth === "ok";
	return `<div class="window">${strip()}${ready ? `<div class="source">${svg("Laptop")} Devin local <span class="extra">· Uma pasta por conversa</span><span class="right">${connectionStatus()}</span></div>` : ""}
 ${ready ? compose() : `<section><h2>${!s.enabled ? "Ative o plugin Devin" : s.auth === "isolated" ? "Configure o perfil isolado" : s.auth === "login" ? "Entre no Devin para continuar" : "Instale o Devin CLI"}</h2><p>Seu histórico continua disponível para consulta.</p>${btn("p2", "Abrir configurações", "primary")}</section>`}
 <div class="recent"><small>Sessões recentes</small>${s.conversations.length ? s.conversations.map(sessionRow).join("") : '<p class="muted" style="text-align:center">Sua próxima conversa começa acima.</p>'}</div>
 <footer><span>↑↓ navegar</span><span>${ready ? "↵ iniciar ou retomar" : "↵ consultar histórico"}</span></footer></div>`;
}
const tool = (icon, name, cmd, output) =>
	`<details><summary>${svg(icon)}<b>${name}</b><code>${cmd}</code><span class="right"><span class="green">${svg("CircleCheck")}</span> Concluído</span>${svg("ChevronDown")}</summary><pre>${output}</pre></details>`;
function chat() {
	if (!s.active)
		return (
			'<div class="window"><section><h2>Histórico vazio</h2>' +
			btn("p0", "Nova conversa", "primary") +
			"</section></div>"
		);
	const read = s.active.sample === 2 || !s.enabled || s.auth !== "ok",
		main = s.active.sample <= 0;
	const fixed = s.active.sample === 0;
	const content = !main
		? [
				"",
				"Faltam testes para linhas duplicadas, campos vazios e arquivos com acentuação.",
				"A listagem aceita página, limite e filtro por status.",
			][s.active.sample]
		: `${fixed ? "Encontrei a causa. O cálculo exclui pedidos de exatamente R$ 150." : "Vou verificar a tarefa na pasta desta conversa."}
 ${fixed ? tool("FilePenLine", "Aplicar alterações", "src/frete.ts", "− subtotal &gt; 150\n+ subtotal &gt;= 150") : ""}
 ${s.active.turn === 0 && !read ? `<div class="approval"><div class="row"><span class="warn">${svg("ShieldCheck")}</span><b>Permitir que o Devin execute este comando?</b></div><p><code>bun test${fixed ? " frete" : ""}</code> <span class="muted">em</span> <code>${s.active.folder}/</code></p><div class="row">${btn("deny", "Recusar", "alt")}${btn("allow", "Permitir uma vez", "primary")}</div></div>` : s.active.turn === 1 ? '<p class="muted">Executando testes…</p>' : s.active.turn === 2 ? tool("Terminal", "Terminal", "bun test" + (fixed ? " frete" : ""), "8 testes passaram · 0 falhas") + (fixed ? "Corrigi a condição para incluir R$ 150. Os 8 testes passaram." : "Os 8 testes passaram.") : s.active.turn === 3 ? "<p>Você recusou o comando. Os testes não foram executados.</p>" : s.active.turn === 4 ? "<p>Execução interrompida.</p>" : ""}`;
	return `<div class="window chat"><div class="row bar">${btn("p0", svg("ArrowLeft"), "", 'aria-label="Voltar à paleta"')}${svg("Orbit")}<b>Devin</b>${read ? "" : '<i class="dot"></i>'}<small class="right">${read ? "Somente leitura" : s.active.turn === 0 ? "Aguardando permissão" : s.active.turn === 1 ? "Em execução" : "a4c82bf1"}</small>${btn("p2", svg("Settings2"), "", 'aria-label="Configurações"')}</div>
 <div class="source">${svg("Folder")} projects/${s.active.folder}<span class="right">Devin local</span>${connectionStatus()}</div>
 <div class="transcript" id="log"><div class="bubble">${escapeText(s.active.text)}</div>${content}
 ${s.active.follow.map((t) => `<div class="bubble" style="margin-top:16px">${escapeText(t)}</div><p class="muted">Mensagem recebida na simulação. Nenhum dado foi enviado ao Devin.</p>`).join("")}</div>
 ${s.active.sample === 2 && s.enabled && s.auth === "ok" ? `<section><div class="part"><b>O Devin não encontrou esta sessão.</b><p>O histórico está salvo no Aleph. Uma nova conversa terá outra pasta e começará sem estas mensagens.</p>${btn("fresh", "Nova conversa", "primary")}</div></section>` : read ? `<section class="spread">Histórico local · Somente leitura ${btn("p2", "Configurar Devin", "alt")}</section>` : compose(true)}</div>`;
}
window.matchMedia("(max-width:760px)").addEventListener("change", (event) => {
	if (s.sidebar === !event.matches || document.activeElement?.id === "find") return;
	s.sidebar = !event.matches;
	if (s.page === 2) render();
});
function render() {
	el("theme").innerHTML = svg(document.documentElement.classList.contains("dark") ? "Sun" : "Moon");
	el("reset").innerHTML = svg("RotateCcw");
	el("views").innerHTML = tabs(["Paleta", "Chat", "Configurações"], "p", s.page);
	el("scenario").innerHTML = s.page === 2 ? scenario() : "";
	el("stage").innerHTML = [palette, chat, settings][s.page]();
	el("hint").textContent = [
		"Escolha uma sessão ou escreva uma mensagem para iniciar outra conversa.",
		"Revise o comando e escolha se deseja permitir a execução.",
		"Use ⌘F para buscar um ajuste do Devin. Testar paleta abre uma simulação sem acessar sua conta.",
	][s.page];
	if (el("msg") && s.page === 0) el("msg").focus({ preventScroll: true });
	if (el("log") && s.active.follow.length) el("log").scrollTop = el("log").scrollHeight;
}
function modal(title, body, action = "close", label = "Entendi") {
	el("modal").innerHTML =
		`<div class="spread"><h2>${title}</h2>${btn("close", svg("X"), "", 'aria-label="Fechar"')}</div>${body}<div class="row" style="justify-content:end">${btn(action, label, "primary")}</div>`;
	el("modal").showModal();
}
function selectConversation(index) {
	if (s.selected !== index && s.active?.turn === 1) {
		clearTimeout(timer);
		s.active.turn = 4;
	}
	s.choice = s.selected = index;
	s.page = 1;
}
function act(a) {
	if (a === "close") return el("modal").close();
	if (a === "theme") {
		document.documentElement.classList.toggle("dark");
		el("theme").innerHTML = svg(document.documentElement.classList.contains("dark") ? "Sun" : "Moon");
		return;
	}
	if (a === "reset") {
		s = defaults();
		clearTimeout(timer);
	}
	if (/^p\d/.test(a)) s.page = +a[1];
	if (handleSettings(a)) return;
	if (a === "fresh") {
		s.page = 0;
		s.choice = 0;
		s.server = [];
		s.model = s.defaultModel;
	}

	if (a === "attach")
		return modal(
			"Anexar imagem",
			"<p>Na proposta, o chat aceita imagens quando o CLI informa suporte. Esta simulação não abre arquivos.</p>",
		);

	if (a === "resources" && s.page === 1)
		return modal(
			"MCP desta conversa",
			"<p>" +
				(s.active.servers.length ? s.active.servers.join(", ") : "Nenhum servidor selecionado.") +
				"</p><p>Para usar outros servidores, inicie uma nova conversa.</p>",
		);
	if (a === "resources") return selectResources();
	if (a === "save") {
		s.server = [...el("modal").querySelectorAll("input:checked")].map((i) => i.value);
		el("modal").close();
	}
	if (a === "verify") {
		if (s.auth === "isolated")
			return modal(
				"Entrar em perfil isolado",
				"<p>O CLI usará um perfil exclusivo do Aleph. Seu login atual e suas configurações serão preservados. A simulação não abre o navegador.</p>",
				"proceed",
				"Simular login isolado",
			);
		if (s.auth === "ok") {
			el("verified").textContent = "Conexão verificada";
			return;
		}
		return modal(
			s.auth === "login" ? "Login pelo navegador" : "Instalar o Devin CLI",
			"<p>" +
				(s.auth === "login"
					? "O CLI iniciaria o login com <code>devin auth login</code>."
					: "O Aleph abriria o guia de instalação e verificaria o CLI novamente.") +
				" Esta simulação não altera seu Mac.</p>",
			"proceed",
			s.auth === "login" ? "Simular login" : "Simular instalação",
		);
	}
	if (a === "proceed") {
		el("modal").close();
		s.auth = s.auth === "missing" ? "login" : "ok";
	}
	if (a.startsWith("open")) {
		selectConversation(Number(a.slice(4)));
	}
	if (a === "send") {
		if (!s.enabled || s.auth !== "ok") return;
		if (s.page === 0 && s.draft.trim()) {
			const text = s.draft.trim();
			const item = conversation(text.slice(0, 60), "conversa-" + s.nextId++, text);
			item.servers = s.server;
			item.model = s.model;
			s.conversations.unshift(item);
			s.selected++;
			selectConversation(0);
			s.draft = "";
			s.server = [];
			s.model = s.defaultModel;
		} else if (s.page === 1 && s.active.turn >= 2 && s.active.reply.trim()) {
			s.active.follow.push(s.active.reply.trim());
			s.active.reply = "";
		}
	}
	if (a === "allow") {
		s.active.turn = 1;
		const pending = s.active;
		timer = setTimeout(() => {
			if (s.active !== pending) return;
			pending.turn = 2;
			if (s.page === 1) render();
		}, 2400);
	}
	if (a === "deny") s.active.turn = 3;
	if (a === "stop") {
		clearTimeout(timer);
		s.active.turn = 4;
	}
	render();
}
document.addEventListener("click", (e) => {
	const b = e.target.closest("button");
	if (b && !b.disabled) act(b.dataset.do || b.id);
});
document.addEventListener("input", (e) => {
	if (e.target.id === "msg") {
		if (s.page === 0) s.draft = e.target.value;
		else s.active.reply = e.target.value;
		if (el("send")) el("send").disabled = !e.target.value.trim();
	}
});
document.addEventListener("change", (e) => {
	if (e.target.id === "model") {
		s.model = +e.target.value;
		if (s.page === 2) s.defaultModel = s.model;
	}
	if (e.target.id === "auth") {
		s.auth = e.target.value;
		s.isolated = false;
		render();
	}
});
document.addEventListener("keydown", (e) => {
	if (e.isComposing || el("modal").open) return;
	if (s.page === 2 && settingsKey(e)) return;
	if (e.key === "Escape" && s.page !== 0) {
		act("p0");
		return;
	}
	if (e.target.id !== "msg" || e.shiftKey) return;
	if (e.key === "Enter") {
		e.preventDefault();
		act(!s.page && s.conversations.length && !s.draft.trim() ? "open" + s.choice : "send");
	}
	if (!s.page && s.conversations.length && !s.draft && ["ArrowUp", "ArrowDown"].includes(e.key)) {
		e.preventDefault();
		const count = s.conversations.length;
		s.choice = (s.choice + (e.key === "ArrowUp" ? -1 : 1) + count) % count;
		render();
		document.querySelector(".session.chosen")?.scrollIntoView({ block: "nearest" });
	}
});
render();
