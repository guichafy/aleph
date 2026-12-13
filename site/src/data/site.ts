import { REPO } from "../../repository.mjs";

export type UseCase = {
	title: string;
	body: string;
	examples: readonly string[];
};

export type Highlight = {
	title: string;
	body: string;
};

export type Faq = {
	q: string;
	a: string;
};

export type ChatFeature = {
	title: string;
	body: string;
};

export type ChatShot = {
	src: string;
	alt: string;
	caption: string;
};

export type Screenshot = {
	src: string;
	alt: string;
	caption: string;
	plugin: string;
};

export const baseUrl = import.meta.env.BASE_URL.replace(/\/$/, "");

export function localePaths() {
	return [{ params: { lang: undefined } }, { params: { lang: "pt-br" } }];
}

function createContent(pt: boolean) {
	const locale = pt ? "pt-BR" : "en";
	const root = pt ? baseUrl + "/pt-br" : baseUrl;
	const t = (en: string, br: string) => (pt ? br : en);

	const SITE = {
		name: "Aleph",
		tagline: t("One shortcut for everything", "Um atalho para tudo"),
		description: t(
			"Customize your Mac’s command palette with plugins.",
			"Personalize a barra de comandos do seu Mac com plugins.",
		),
		githubUrl: `https://github.com/${REPO}`,
		releasesUrl: `https://github.com/${REPO}/releases`,
		hotkey: "⌘ + Shift + Space",
		requirements: t(
			"macOS 14 or later · Apple silicon",
			"macOS 14 ou superior · Apple Silicon",
		),
	} as const;

	const PLUGINS = [
		{
			id: "general",
			name: t("Local Search", "Busca local"),
			description: t(
				"Launch apps, run calculations and search Chrome bookmarks.",
				"Abra apps, faça contas e busque favoritos do Chrome.",
			),
		},
		{
			id: "github",
			name: "GitHub",
			description: t(
				"Preview and clone repositories, open projects in VS Code and search code, issues and users.",
				"Veja a prévia e clone repositórios, abra projetos no VS Code e busque código, issues e usuários.",
			),
		},
		{
			id: "claude",
			name: "Claude Code",
			description: t(
				"Chat with Claude and pick up previous conversations.",
				"Converse com o Claude e retome sessões anteriores.",
			),
		},
		{
			id: "codex",
			name: "Codex",
			description: t(
				"Enable Codex in Configurações → Plugins to chat with OpenAI’s agent.",
				"Ative o Codex em Configurações → Plugins para usar o agente da OpenAI no chat.",
			),
		},
		{
			id: "devin",
			name: "Devin",
			description: t(
				"Ask questions using the local Devin CLI and choose MCP servers for each conversation.",
				"Faça perguntas pelo Devin CLI local e escolha servidores MCP por conversa.",
			),
		},
	] as const;

	const USE_CASES: readonly UseCase[] = [
		{
			title: t(
				"For busy workdays",
				"Para quem trabalha no computador o dia todo",
			),
			body: t(
				"Between meetings, open the right app, check a calculation or ask Claude to polish an email without losing your train of thought.",
				"Entre uma reunião e outra, abra o app certo, confira uma conta ou peça ao Claude para melhorar aquele e-mail, sem perder o fio do que estava fazendo.",
			),
			examples: [
				t("Open Zoom in a second", "Abrir o Zoom em um segundo"),
				t("Review an email with Claude", "Revisar um e-mail com o Claude"),
			],
		},
		{
			title: t("For students", "Para quem estuda"),
			body: t(
				"Look up a concept, open a bookmarked YouTube tutorial or ask for a simpler explanation as you read, all with the same shortcut.",
				"Pesquise um conceito, abra uma videoaula salva nos favoritos ou peça uma explicação mais simples, tudo a partir do mesmo atalho, no meio da leitura.",
			),
			examples: [
				t("Find a bookmark", "Encontrar um favorito"),
				t("Summarize a long article", "Resumir um texto longo"),
			],
		},
		{
			title: t("For creators and organizers", "Para quem cria e organiza"),
			body: t(
				"Whether you freelance, create content or manage household bills, one shortcut lets you split costs, add up expenses and find references.",
				"Freelancers, criadores de conteúdo e quem cuida das contas da casa: dividir valores, somar gastos e achar referências fica a um atalho.",
			),
			examples: [
				t("Split a monthly bill", "Dividir a conta do mês"),
				t("Open a saved reference", "Abrir uma referência salva"),
			],
		},
		{
			title: t("For developers", "Para quem programa"),
			body: t(
				"Search GitHub with saved filters and chat with Claude Code, Codex or Devin in isolated workspaces. Connect MCP servers, use Bedrock and inspect context usage.",
				"Além do básico, um plugin de busca no GitHub com filtros salvos e uma janela de agentes (Claude Code, Codex ou Devin) com sessões isoladas, MCP servers, suporte a Bedrock e o detalhamento da janela de contexto.",
			),
			examples: [
				t("Search repositories", "Buscar repositórios"),
				t(
					"Resume Claude Code, Codex and Devin sessions",
					"Sessões do Claude Code, Codex e Devin",
				),
			],
		},
	] as const;

	const HIGHLIGHTS: readonly Highlight[] = [
		{
			title: t("Keep your hands on the keyboard", "Mãos no teclado"),
			body: t(
				"One shortcut brings up the palette over any app. Tab switches tools and Enter runs the selected action.",
				"Um único atalho abre a paleta sobre qualquer app. Tab troca de ferramenta, Enter executa.",
			),
		},
		{
			title: t("Out of the way", "Fica fora do caminho"),
			body: t(
				"Aleph lives in the menu bar and leaves your Dock free. It appears when you need it and disappears when you’re done.",
				"Mora na barra de menu, sem ícone no Dock. Aparece quando você chama e some quando termina.",
			),
		},
		{
			title: t("Make it yours", "Do seu jeito"),
			body: t(
				"Choose which tools appear and in what order. Turn off the ones you don’t use.",
				"Escolha quais ferramentas aparecem e em que ordem. Desative o que não usa.",
			),
		},
		{
			title: t("Free and open source", "Gratuito e aberto"),
			body: t(
				"Download the app for free or explore the code on GitHub.",
				"Baixe o app gratuitamente ou explore o código no GitHub.",
			),
		},
	] as const;

	const FAQ: readonly Faq[] = [
		{
			q: t("Why Aleph?", "Por que Aleph?"),
			a: t(
				"In Jorge Luis Borges’s short story The Aleph, one point contains every point in the universe. Aleph brings your apps, bookmarks, projects and conversations together in the menu bar.",
				"No conto O Aleph, de Jorge Luis Borges, um único ponto contém todos os pontos do universo. O Aleph da barra de menus reúne em um só lugar os caminhos para seus apps, favoritos, projetos e conversas.",
			),
		},
		{
			q: t("How do I update Aleph?", "Como atualizo o Aleph?"),
			a: t(
				"Download the latest version of Aleph. Quit the previous version before opening the new one to free up the keyboard shortcut. Your conversations, settings and Keychain credentials carry over.",
				"Baixe a versão mais recente do Aleph. Encerre a versão anterior antes de abrir a nova para liberar o atalho de teclado. Suas conversas, configurações e credenciais do Keychain continuam disponíveis.",
			),
		},
		{
			q: t(
				"Do I need to know how to code?",
				"Preciso saber programar para usar?",
			),
			a: t(
				"No. Download Aleph, drag it to Applications and press ⌘ + Shift + Space. The Local Search tab lets you open apps, run calculations and search Chrome bookmarks.",
				"Não. Basta baixar, arrastar para a pasta Aplicativos e apertar ⌘ + Shift + Space. Na aba Busca local você pode abrir apps, fazer contas e buscar favoritos do Chrome.",
			),
		},
		{
			q: t("How much does it cost?", "Quanto custa?"),
			a: t(
				"Aleph is free. Claude, Codex and Devin usage may cost extra depending on your plan.",
				"O Aleph é gratuito. Claude, Codex e Devin podem ter custos de uso conforme o plano da sua conta.",
			),
		},
		{
			q: t("Will it work on my Mac?", "Funciona no meu Mac?"),
			a: t(
				"Aleph runs on Macs with Apple silicon (M1 or newer) running macOS 14 Sonoma or later. Intel Macs are currently unsupported.",
				"Funciona em Macs com chip Apple (M1 ou mais recente) rodando macOS 14 Sonoma ou superior. Macs com processador Intel ainda não são suportados.",
			),
		},
		{
			q: t(
				"What do I need to chat with Claude?",
				"O que preciso para conversar com o Claude?",
			),
			a: t(
				"Install the Claude Code CLI in Configurações → Claude Code → Preferências. Sign in to Claude or configure an AWS Bedrock profile there.",
				"Instale a ferramenta de linha de comando do Claude Code em Configurações → Claude Code → Preferências. Na mesma tela, entre na sua conta do Claude ou configure um perfil do AWS Bedrock.",
			),
		},
		{
			q: t(
				"Can I use Codex instead of Claude?",
				"Posso usar o Codex em vez do Claude?",
			),
			a: t(
				"Yes. Enable Codex in Configurações → Plugins. In Configurações → Codex → Preferências, check your Codex CLI installation and sign-in (ChatGPT account or API key). Both agents share the same chat window. Each conversation has its own workspace.",
				"Sim. Ative o Codex em Configurações → Plugins. Em Configurações → Codex → Preferências, confira a instalação e o login do Codex CLI (conta do ChatGPT ou chave de API). Os dois agentes usam a mesma janela de chat. Cada conversa tem sua própria pasta de trabalho.",
			),
		},
		{
			q: t(
				"How can I check context usage and conversation costs?",
				"Como sei quanto do contexto já foi usado e quanto a conversa custou?",
			),
			a: t(
				"The gauge at the top of the chat shows the percentage of context used. Hover to see the last turn’s cost, total cost and number of compactions. Click for a breakdown of the system prompt, tools, memory files and messages. Codex provides no cost data and its context breakdown is an estimate.",
				"O indicador no topo do chat mostra a porcentagem da janela de contexto ocupada. Passe o mouse para ver o custo do último turno, o custo total da conversa e quantas compactações já aconteceram; clique para ver o que ocupa o contexto (prompt do sistema, ferramentas, arquivos de memória, mensagens). O Codex não informa custo, então para ele o detalhamento é uma estimativa.",
			),
		},
		{
			q: t(
				"Can I hide tools I don’t use?",
				"Posso esconder as ferramentas que não uso?",
			),
			a: t(
				"Yes. Enable, disable or reorder plugins in Configurações → Plugins. For example, you can turn off GitHub if you don’t write code.",
				"Sim. Em Configurações → Plugins, você pode ativar, desativar e reordenar os plugins. Quem não programa pode simplesmente desligar o GitHub.",
			),
		},
	] as const;

	/** What the agent chat shows, for the "Chat" section of the landing page. */
	const CHAT_FEATURES: readonly ChatFeature[] = [
		{
			title: t("Claude Code or Codex", "Claude Code ou Codex"),
			body: t(
				"Choose an agent for each conversation. Both use the same window and save conversations so you can pick up where you left off.",
				"Escolha o agente em cada conversa. Os dois usam a mesma janela e as conversas ficam salvas para retomar depois.",
			),
		},
		{
			title: t("See which model is running", "O modelo que está rodando"),
			body: t(
				"The picker shows which model the default uses, such as Claude Opus 4.5 or GPT-6 Astra. Each reply shows which model wrote it and how long it took.",
				"O seletor mostra o modelo real por trás do padrão, como Claude Opus 4.5 ou GPT-6 Astra, e cada resposta diz qual modelo a escreveu e quanto tempo levou.",
			),
		},
		{
			title: t("Track context usage", "Janela de contexto à vista"),
			body: t(
				"Click the context gauge to see how much space the system prompt, tools, MCP, memory files and messages take up.",
				"Um indicador mostra quanto do contexto já foi usado. Um clique abre o detalhamento: prompt do sistema, ferramentas, MCP, arquivos de memória e mensagens.",
			),
		},
		{
			title: t("Costs and compactions", "Custo e compactações"),
			body: t(
				"Track history compactions for both agents. Claude also reports the cost of the last turn and the whole conversation.",
				"Acompanhe as compactações do histórico nos dois agentes. O Claude também informa o custo do último turno e da conversa inteira.",
			),
		},
		{
			title: t("Follow each step", "Cada passo do agente"),
			body: t(
				"Expand cards to inspect commands, file edits, web searches and the agent’s plan.",
				"Comandos, arquivos editados, buscas na web e o plano do agente aparecem como cartões que você abre para ver os detalhes.",
			),
		},
		{
			title: t("Safe by default", "Seguro por padrão"),
			body: t(
				"Each conversation has its own workspace. Claude asks for approval before running risky actions.",
				"Cada conversa trabalha numa pasta própria. Ações arriscadas do Claude pedem sua aprovação antes de rodar.",
			),
		},
	] as const;

	/** Generated by `bun run screenshots:chat` (test/e2e-chat). */
	const CHAT_SCREENSHOTS: readonly ChatShot[] = [
		{
			src: "chat-claude.png",
			alt: t(
				"Claude Code creates a file, runs cat and replies in Aleph. Each reply shows the model, elapsed time and cost.",
				"Chat do Aleph com o Claude Code: o agente cria um arquivo, roda cat no terminal e responde; abaixo de cada resposta aparecem o modelo, o tempo e o custo",
			),
			caption: t(
				"Claude Code shows tool cards, model, time and cost per reply",
				"Claude Code: cartões para cada ferramenta, modelo, tempo e custo por resposta",
			),
		},
		{
			src: "chat-codex.png",
			alt: t(
				"Codex applies a patch, runs cat and replies in Aleph. The picker shows GPT-6.1 Sol as the default model.",
				"Chat do Aleph com o Codex: o agente aplica um patch, roda cat no terminal e responde; o seletor mostra GPT-6.1 Sol como modelo padrão",
			),
			caption: t(
				"Codex uses the same window and the model configured in the CLI",
				"Codex: a mesma janela, com o modelo configurado no Codex CLI",
			),
		},
		{
			src: "chat-claude-contexto.png",
			alt: t(
				"Context panel showing total cost, compactions and context usage by system tools, skills and messages",
				"Painel Janela de contexto: custo total da conversa, compactações, o uso da janela de contexto e as categorias Ferramentas do sistema, Skills e Mensagens",
			),
			caption: t(
				"Context breakdown, total cost and compactions",
				"O que ocupa o contexto, custo total da conversa e compactações",
			),
		},
	] as const;

	const SCREENSHOTS: readonly Screenshot[] = [
		{
			src: "estado-inicial.png",
			alt: t(
				"Aleph palette with the Local Search tab selected",
				"Paleta do Aleph com a aba Busca local selecionada",
			),
			caption: t(
				"One shortcut opens the palette over any app",
				"Um atalho abre a paleta por cima de qualquer app",
			),
			plugin: t("Local Search", "Busca local"),
		},
		{
			src: "busca-apps.png",
			alt: t(
				"A search for Safari returns the app and a Chrome bookmark",
				"Busca por Safari na aba Busca local com o aplicativo e um favorito do Chrome",
			),
			caption: t(
				"Find an app and a Chrome bookmark in one search",
				"A mesma busca encontra o app e um favorito do Chrome",
			),
			plugin: t("Local Search", "Busca local"),
		},
		{
			src: "calculadora.png",
			alt: t(
				"The Local Search tab shows 752 as the result of 245 * 3 + 17",
				"Aba Busca local com a expressão 245 * 3 + 17 e o resultado 752",
			),
			caption: t(
				"See calculation results as you type",
				"Calculadora: o resultado aparece enquanto você digita",
			),
			plugin: t("Local Search", "Busca local"),
		},
		{
			src: "busca-github.png",
			alt: t(
				"GitHub side panel showing the README and local folder for lume-labs/atlas beside the repository list",
				"Prévia lateral do GitHub com o README e a pasta local de lume-labs/atlas ao lado da lista de repositórios",
			),
			caption: t(
				"Browse your organizations, stars and lists, then open a local clone in VS Code.",
				"Explore suas organizações, Stars e listas e abra um clone local no VS Code.",
			),
			plugin: "GitHub",
		},
	] as const;

	return {
		locale,
		root,
		t,
		pt,
		SITE,
		PLUGINS,
		FAQ,
		USE_CASES,
		SCREENSHOTS,
		HIGHLIGHTS,
		CHAT_FEATURES,
		CHAT_SCREENSHOTS,
	};
}

const english = createContent(false);
const portuguese = createContent(true);

export function getContent(lang?: string) {
	return lang === "pt-br" ? portuguese : english;
}

export type Plugin = ReturnType<typeof getContent>["PLUGINS"][number];
