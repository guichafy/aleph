import { REPO } from "../../repository.mjs";

export const SITE = {
	name: "Aleph",
	tagline: "Um atalho para tudo",
	description:
		"Personalize a barra de comandos do seu Mac com plugins.",
	githubUrl: `https://github.com/${REPO}`,
	releasesUrl: `https://github.com/${REPO}/releases`,
	hotkey: "⌘ + Shift + Space",
	requirements: "macOS 14 ou superior · Apple Silicon",
} as const;

export const PLUGINS = [
	{
		id: "general",
		name: "Geral",
		description: "Abra apps, faça contas e busque favoritos do Chrome.",
	},
	{
		id: "github",
		name: "GitHub",
		description: "Encontre repositórios, código, issues e usuários.",
	},
	{
		id: "claude",
		name: "Claude Code",
		description: "Converse com o Claude e retome sessões anteriores.",
	},
	{
		id: "codex",
		name: "Codex",
		description: "Ative o Codex nas preferências para usar o agente da OpenAI no chat.",
	},
] as const;

export type Plugin = (typeof PLUGINS)[number];

export type UseCase = {
	title: string;
	body: string;
	examples: readonly string[];
};

export const USE_CASES: readonly UseCase[] = [
	{
		title: "Para quem trabalha no computador o dia todo",
		body: "Entre uma reunião e outra, abra o app certo, confira uma conta ou peça ao Claude para melhorar aquele e-mail, sem perder o fio do que estava fazendo.",
		examples: ["Abrir o Zoom em um segundo", "Revisar um e-mail com o Claude"],
	},
	{
		title: "Para quem estuda",
		body: "Pesquise um conceito, encontre uma videoaula no YouTube ou peça uma explicação mais simples, tudo a partir do mesmo atalho, no meio da leitura.",
		examples: ["Encontrar um favorito", "Resumir um texto longo"],
	},
	{
		title: "Para quem cria e organiza",
		body: "Freelancers, criadores de conteúdo e quem cuida das contas da casa: dividir valores, somar gastos e achar referências fica a um atalho.",
		examples: ["Dividir a conta do mês", "Organizar favoritos"],
	},
	{
		title: "Para quem programa",
		body: "Além do básico, um plugin de busca no GitHub com filtros salvos e uma janela de agentes (Claude Code ou Codex) com sessões isoladas, MCP servers, suporte a Bedrock e o detalhamento da janela de contexto.",
		examples: ["Buscar repositórios", "Sessões do Claude Code e do Codex"],
	},
] as const;

export type Highlight = {
	title: string;
	body: string;
};

export const HIGHLIGHTS: readonly Highlight[] = [
	{
		title: "Mãos no teclado",
		body: "Um único atalho abre a paleta sobre qualquer app. Tab troca de ferramenta, Enter executa.",
	},
	{
		title: "Fica fora do caminho",
		body: "Mora na barra de menu, sem ícone no Dock. Aparece quando você chama e some quando termina.",
	},
	{
		title: "Do seu jeito",
		body: "Escolha quais ferramentas aparecem e em que ordem. Desative o que não usa.",
	},
	{
		title: "Gratuito e aberto",
		body: "Baixe o app gratuitamente ou explore o código no GitHub.",
	},
] as const;

export type Faq = {
	q: string;
	a: string;
};

export const FAQ: readonly Faq[] = [
	{
		q: "Por que Aleph?",
		a: "No conto O Aleph, de Jorge Luis Borges, um único ponto contém todos os pontos do universo. O Aleph da barra de menus reúne em um só lugar os caminhos para seus apps, favoritos, projetos e conversas.",
	},
	{
		q: "Já uso o Ptolemy. Como faço para atualizar?",
		a: "Feche o Ptolemy antes de abrir o Aleph para liberar o atalho. Suas conversas, configurações e credenciais do Keychain continuam disponíveis.",
	},
	{
		q: "Preciso saber programar para usar?",
		a: "Não. Basta baixar, arrastar para a pasta Aplicativos e apertar ⌘ + Shift + Space. Na aba Geral você pode abrir apps, fazer contas e buscar favoritos do Chrome.",
	},
	{
		q: "Quanto custa?",
		a: "O Aleph é gratuito. Claude e Codex podem ter custos de uso conforme o plano da sua conta.",
	},
	{
		q: "Funciona no meu Mac?",
		a: "Funciona em Macs com chip Apple (M1 ou mais recente) rodando macOS 14 Sonoma ou superior. Macs com processador Intel ainda não são suportados.",
	},
	{
		q: "O que preciso para conversar com o Claude?",
		a: "Uma conta no Claude. Nas preferências do plugin, o próprio Aleph instala a ferramenta de linha de comando do Claude e abre a tela de login para você. Quem usa AWS também pode conectar um perfil do Bedrock.",
	},
	{
		q: "Posso usar o Codex em vez do Claude?",
		a: "Pode. Ative o plugin Codex nas preferências; o Aleph usa o Codex CLI já instalado e o login dele (conta do ChatGPT ou chave de API). A janela de chat é a mesma, e cada conversa trabalha numa pasta própria, sem acesso ao resto do Mac.",
	},
	{
		q: "Como sei quanto do contexto já foi usado e quanto a conversa custou?",
		a: "O indicador no topo do chat mostra a porcentagem da janela de contexto ocupada. Passe o mouse para ver o custo do último turno, o custo total da conversa e quantas compactações já aconteceram; clique para ver o que ocupa o contexto (prompt do sistema, ferramentas, arquivos de memória, mensagens). O Codex não informa custo, então para ele o detalhamento é uma estimativa.",
	},
	{
		q: "Posso esconder as ferramentas que não uso?",
		a: "Sim. Nas preferências você ativa, desativa e reordena os plugins. Quem não programa pode simplesmente desligar o GitHub.",
	},
] as const;

export type ChatFeature = {
	title: string;
	body: string;
};

/** What the agent chat shows, for the "Chat" section of the landing page. */
export const CHAT_FEATURES: readonly ChatFeature[] = [
	{
		title: "Claude Code ou Codex",
		body: "Escolha o agente em cada conversa. Os dois usam a mesma janela e as conversas ficam salvas para retomar depois.",
	},
	{
		title: "O modelo que está rodando",
		body: "O seletor mostra o modelo real por trás do padrão, como Claude Opus 4.5 ou GPT-6 Astra, e cada resposta diz qual modelo a escreveu e quanto tempo levou.",
	},
	{
		title: "Janela de contexto à vista",
		body: "Um indicador mostra quanto do contexto já foi usado. Um clique abre o detalhamento: prompt do sistema, ferramentas, MCP, arquivos de memória e mensagens.",
	},
	{
		title: "Custo e compactações",
		body: "Custo do último turno e da conversa inteira, além de quantas vezes o agente precisou compactar o histórico.",
	},
	{
		title: "Cada passo do agente",
		body: "Comandos, arquivos editados, buscas na web e o plano do agente aparecem como cartões que você abre para ver os detalhes.",
	},
	{
		title: "Seguro por padrão",
		body: "Cada conversa trabalha numa pasta própria. Ações arriscadas do Claude pedem sua aprovação antes de rodar.",
	},
] as const;

export type ChatShot = {
	src: string;
	alt: string;
	caption: string;
};

/** Generated by `bun run screenshots:chat` (test/e2e-chat). */
export const CHAT_SCREENSHOTS: readonly ChatShot[] = [
	{
		src: "chat-claude.png",
		alt: "Chat do Aleph com o Claude Code: o agente cria um arquivo, roda cat no terminal e responde; abaixo de cada resposta aparecem o modelo, o tempo e o custo",
		caption: "Claude Code: cartões para cada ferramenta, modelo, tempo e custo por resposta",
	},
	{
		src: "chat-codex.png",
		alt: "Chat do Aleph com o Codex: o agente aplica um patch, roda cat no terminal e responde; o seletor mostra GPT-6.1 Sol como modelo padrão",
		caption: "Codex: a mesma janela, com o modelo configurado no Codex CLI",
	},
	{
		src: "chat-claude-contexto.png",
		alt: "Painel Janela de contexto: custo total da conversa, compactações, o uso da janela de contexto e as categorias Ferramentas do sistema, Skills e Mensagens",
		caption: "O que ocupa o contexto, custo total da conversa e compactações",
	},
] as const;

export type Screenshot = {
	src: string;
	alt: string;
	caption: string;
	plugin: string;
};

export const SCREENSHOTS: readonly Screenshot[] = [
	{
		src: "estado-inicial.png",
		alt: "Paleta do Aleph com a aba Geral selecionada",
		caption: "Um atalho abre a paleta por cima de qualquer app",
		plugin: "Geral",
	},
	{
		src: "busca-apps.png",
		alt: "Busca por Safari na aba Geral com o aplicativo e um favorito do Chrome",
		caption: "A mesma busca encontra o app e um favorito do Chrome",
		plugin: "Geral",
	},
	{
		src: "calculadora.png",
		alt: "Aba Geral com a expressão 245 * 3 + 17 e o resultado 752",
		caption: "Calculadora: o resultado aparece enquanto você digita",
		plugin: "Geral",
	},
	{
		src: "busca-github.png",
		alt: "Aba GitHub buscando repositórios com a query 'bun', listando oven-sh/bun, uptrace/bun e oven-sh/setup-bun",
		caption: "GitHub: busca de repositórios, código e issues para quem programa",
		plugin: "GitHub",
	},
] as const;
