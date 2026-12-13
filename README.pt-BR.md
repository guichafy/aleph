<img src="site/public/icons/icon.png" width="88" alt="" />

# Aleph

**Seu Mac em um só ponto.**

Aleph é um app de menu bar para macOS construído com [Electrobun](https://electrobun.dev/) (runtime Bun) e React. Ele abre uma command palette global (`⌘+Shift+Space`) extensível por plugins: cada plugin é um provider que adiciona uma nova capacidade. Vem com 5 plugins integrados, incluindo uma janela de chat com Claude Code, Codex da OpenAI e Devin.

> Ao atualizar o Aleph, encerre a versão anterior antes de abrir a nova. Suas configurações, conversas e credenciais do Keychain continuam disponíveis.

🇺🇸 [Read in English](README.md)

[Guia de uso](https://guichafy.github.io/aleph/pt-br/docs/) · Busque pelas iniciais em Busca local, use `⌘K` no resultado para ver mais ações e controle o aprendizado local em Configurações → Geral.

## Instalação

Requisitos: macOS 14+ em Apple Silicon (arm64).

1. Baixe o `.zip` mais recente em [GitHub Releases](https://github.com/guichafy/aleph/releases) ou no [site do projeto](https://guichafy.github.io/aleph/pt-br/).
2. Descompacte e arraste o app para `/Applications`. Na primeira execução, autorize em Ajustes do Sistema → Privacidade e Segurança.
3. Aperte `⌘+Shift+Space`. O ícone fica na barra de menus (não há ícone no Dock).

Em **Configurações → Claude Code → Preferências**, instale o Claude Code CLI (`claude`) e entre na sua conta do Claude ou configure um perfil do AWS Bedrock. O plugin do Codex (desligado por padrão, ative em **Configurações → Plugins**) precisa do Codex CLI (`codex`) instalado e autenticado com o ChatGPT ou uma API key; as configurações dele também podem instalá-lo e abrir o login.

O Devin é opcional. Instale o Devin CLI, execute `devin auth login` e ative **Configurações → Plugins → Devin**. Use **Devin → Preferências → Verificar** para confirmar a conexão ACP. O CLI roda localmente e envia mensagens ao serviço do Devin, com custos conforme seu plano.

## Início rápido (desenvolvimento)

```bash
# Pré-requisitos: macOS (arm64), Bun, Xcode Command Line Tools
bun install
bun run dev:hmr
```

O primeiro `bun install` precisa de rede: ele roda `electrobun sync`, que baixa o toolchain do Electrobun 2 (Hutch, conferido pelo SHA-256 do release) para `~/.hutch` (cerca de 110 MB) e projeta o SDK em `.hutch/devkit/`. Typecheck, Vite e os testes resolvem `electrobun/*` a partir dali.

## Plugins integrados

| Plugin | Descrição |
|--------|-----------|
| **Busca local** | Buscar apps do macOS, calcular expressões e abrir favoritos do Google Chrome. |
| **GitHub** | Buscar repositórios, código, issues e usuários. Visualizar e clonar projetos ou abri-los no VS Code. Inclui filtros personalizados, construtor de qualificadores e repositórios de equipes. |
| **Claude Code** | Conversar com o Claude em uma janela dedicada: respostas em streaming, sessões persistentes, seletor de modelo, aprovação de ferramentas e servidores MCP. Cada conversa roda em um workspace isolado. |
| **Codex** | Conversar com o Codex da OpenAI na mesma janela de chat, via Codex SDK e o seu Codex CLI: sessões persistentes, seletor de modelo e de esforço de raciocínio, comandos, alterações de arquivos e plano ao vivo. O sandbox do Codex limita a escrita à pasta da conversa e oferece um modo somente leitura. Opcional. |
| **Devin** | Conversar via ACP em modo `ask`, sem edição de código. A pasta e a conexão ficam visíveis. Escolha os servidores MCP antes da primeira mensagem. A seleção fica fixa ao retomar. |

### Configurações

Abra **Configurações** e use `⌘F` para localizar um ajuste. Experimente digitar `esforço` e pressionar Enter para ir ao Codex, mesmo quando ele estiver inativo. Em **Plugins**, arraste as abas, confira a prévia e selecione **Testar paleta**. Em **Atalhos**, escolha uma das seis combinações para abrir o Aleph.

Em **Busca local**, escolha as fontes e os prefixos. `gh aleph` seguido de Enter abre a consulta no GitHub. `sess deploy` busca nos títulos de conversas dos agentes ativos. Para usar `arq orçamento`, ative **Arquivos e pastas** e escolha Documentos, Downloads ou ambos. A busca por nome usa o índice do Spotlight.

Em **Configurações → GitHub → Repositórios**, defina a origem inicial, a pasta para clonar e se os projetos devem abrir no Finder ou no Visual Studio Code. Em um resultado de pull request, use `⌘K` para preparar uma revisão com um agente ativo. Confira o rascunho e envie quando quiser.

### Repositórios do GitHub

Abra **GitHub → Repositórios** e escolha **Conectar** para usar a conta ativa do GitHub CLI em github.com. No menu da conta, escolha **Conta e token…** para trocar de conexão ou **Preferências de repositórios…** para alterar os padrões. Ao definir uma organização ou lista como origem inicial, o Aleph salva o login junto com essa preferência neste Mac. Você pode buscar e clonar repositórios públicos sem login.

1. Escolha uma organização, **Stars** ou uma coleção em **Listas**. Digite para filtrar e use ↑ e ↓ para conferir a prévia de cada repositório e seu README.
2. Pressione `Enter` para escolher a pasta pai. O seletor começa na pasta de sua preferência, se configurada. Confira o destino e clique em **Clonar**. A clonagem requer Git. Já tem um clone? Selecione **Já tenho um clone** e escolha a pasta raiz do projeto. O Aleph verifica a origem do Git.
3. Em **Locais**, pressione `Enter` para abrir o projeto vinculado no aplicativo escolhido (Visual Studio Code por padrão), inclusive offline. Use `⌘K` para escolher o outro aplicativo ou desvincular o projeto sem apagar arquivos.

Desconectar do Aleph preserva a sessão da CLI e os vínculos locais. Consulte o [guia do plugin do GitHub](https://guichafy.github.io/aleph/pt-br/docs/#github) para ver opções de conta, filtros e atalhos.

## Skills e extensões dos agentes

Claude e Codex usam um composer AI Elements compacto com um botão **Configurar**: o resumo de recursos abre o modal compartilhado de Skills, Plugins e MCP. Escolha os recursos antes da primeira mensagem ou altere uma conversa existente entre turnos, preservando histórico e workspace. Aplicar e Cancelar controlam o rascunho da conversa; salvar padrões é uma ação separada para cada agente. Seleções explicitamente vazias desabilitam recursos gerenciados. Revisões congeladas permanecem disponíveis após remover uma instalação; sessões antigas mantêm o comportamento legado até receber configuração explícita.

Em **Configurações → Claude Code ou Codex**, gerencie páginas dedicadas de **Skills / Extensões / MCP**, com biblioteca e descoberta próprias. Explore os catálogos públicos Anthropic Skills, plugins Claude e plugins OpenAI, adicione fontes GitHub, examine componentes antes de instalar e habilite apenas os compatíveis. Os detalhes das Skills mostram o CLI responsável ou a origem na biblioteca compartilhada, com ações explícitas de instalação/remoção e retorno à lista. Arquivos nativos do CLI continuam gerenciados pelo harness. skills.sh abre como descoberta externa; a instalação usa GitHub público. Comandos preservam argumentos e expansão dinâmica; agentes compatíveis delegam pelo runtime nativo. Hooks exigem autorização explícita para a revisão instalada exata.

O cadastro MCP é compartilhado pelos três agentes e suporta stdio e HTTP, credenciais mascaradas no Keychain, salvar explícito e OAuth pelo navegador com refresh. Configurado significa disponível para selecionar; não significa conectado ou testado. O Codex pode executar ferramentas MCP selecionadas sem confirmação por chamada. O Claude mantém seu permission gate. Ambos mantêm o limite do workspace da conversa. Hooks executáveis e comandos dinâmicos leem um snapshot protegido do pacote no backend; escritas pertencem a `PLUGIN_DATA`, dentro da conversa.

Em **Configurações → Geral → Aparência**, escolha **Sistema**, **Claro** ou **Escuro** para a paleta e as configurações. O chat sempre acompanha a aparência do macOS. A paleta usa Liquid Glass nativo no macOS 26+ e fallback vibrancy, respeitando redução de transparência, contraste e movimento.

Limites do runtime são informados por componente: desabilitar parte dos builtins Claude bloqueia execução, mas pode manter descrições visíveis; comandos exclusivos do terminal Codex ficam indisponíveis pelo `exec`; recursos proprietários de apps/LSP/output styles e semânticas de hook sem suporte aparecem como incompatibilidades explícitas. Enter inicia a conversa, Shift+Enter insere uma linha e `/` descobre comandos selecionados. Na busca, Tab troca de plugin; Shift+Tab e Tab nos demais controles mantêm a navegação normal do foco. Esquerda/Direita troca a aba de plugin focada, Cima/Baixo navega resultados e opções, e Ctrl+Tab/Ctrl+Shift+Tab troca de plugin a partir de qualquer controle da paleta. Veja o [guia de Skills e extensões](docs/skills.md) para seleção, OAuth, limites e persistência e as [decisões de arquitetura](docs/architecture/agent-extension-decisions.md) para os tradeoffs da implementação.

## Sistema de plugins

As interfaces completas de [SearchProvider e SearchResult](src/mainview/providers/types.ts) incluem resultados parciais, cancelamento e ações adicionais. O exemplo abaixo usa a RPC do Aleph para abrir a página do pacote.

### Criando um plugin

```typescript
// src/mainview/providers/npm-provider.ts
import { Package } from "lucide-react";
import { rpc } from "./rpc";
import type { SearchProvider } from "./types";

export const npmProvider: SearchProvider = {
  id: "npm",
  label: "npm",
  icon: Package,
  placeholder: "Buscar pacotes npm...",

  async search(query, signal) {
    if (!query) return [];
    const res = await fetch(
      `https://registry.npmjs.org/-/v1/search?text=${encodeURIComponent(query)}&size=10`,
      { signal },
    );
    if (!res.ok) throw new Error("Não foi possível buscar pacotes npm.");
    type PackageInfo = { name: string; description?: string; version: string };
    const data: { objects: { package: PackageInfo }[] } = await res.json();
    return data.objects.map((obj) => ({
      id: obj.package.name,
      title: obj.package.name,
      subtitle: obj.package.description,
      badge: obj.package.version,
      onSelect: () => rpc.request.openUrl({ url: `https://www.npmjs.com/package/${obj.package.name}` }),
    }));
  },
};
```

Registre em `src/mainview/providers/registry.ts`:

```typescript
import { npmProvider } from "./npm-provider";

export const PLUGIN_REGISTRY: Record<string, SearchProvider> = {
  // ... plugins existentes
  npm: npmProvider,
};

export const PLUGIN_META: PluginMeta[] = [
  // ... entradas existentes
  { id: "npm", label: "npm", description: "Buscar pacotes npm", icon: npmProvider.icon },
];
```

Labels e descrições da UI ficam em português (pt-BR), como no resto do app.

### Ideias de plugins

Procurando inspiração? Alguns plugins que a comunidade pode construir:

- **Jira / Linear**: issues, boards, status de sprint
- **Slack**: canais, mensagens, pessoas
- **AWS Console**: serviços, recursos, CloudWatch
- **Docker**: containers, imagens, compose stacks
- **npm / PyPI**: busca em registry de pacotes
- **Homebrew**: formulae, casks
- **Kubernetes**: pods, deployments, services
- **CI/CD**: status de runs do GitHub Actions, CircleCI
- **Bookmarks**: busca em favoritos do navegador
- **Notas**: Apple Notes, vault do Obsidian

Não viu sua ferramenta? Construa um plugin e abra um PR.

## Arquitetura

| Processo / view | Caminho | Papel |
|-----------------|---------|-------|
| **Main (Bun)** | `src/bun/` | System tray, janelas, FFI nativo, atalho global, gerente de sessões dos agentes (Claude, Codex e Devin), fetch com proxy. |
| **Renderer da palette** | `src/mainview/` | App React da command palette em uma BrowserWindow oculta, alternada por `⌘+Shift+Space`. |
| **Renderer do chat** | `src/chatview/` | App React separado para a janela de chat dos agentes (Claude, Codex ou Devin), criada na primeira abertura. |

```
                       ┌───────────────────┐
                  RPC  │  Palette (React)  │
              ┌──────► │  cmdk, plugins    │
┌──────────────┐       └───────────────────┘
│  Main (Bun)   │
│  tray, FFI,   │       ┌───────────────────┐
│  Agentes      │  RPC  │  Chat (React)     │
│  proxy, RPC   ├─────► │  AI Elements      │
└──────────────┘       └───────────────────┘
```

Cada janela tem sua própria instância RPC do Electrobun (um transporte por janela), mas compartilha o mesmo conjunto de handlers. Veja o [AGENTS.md](AGENTS.md) para a arquitetura detalhada, a referência de RPC e as convenções. Ele também é o arquivo de instruções para agentes de IA que trabalham neste repositório.

## Desenvolvimento

**Dev com HMR (recomendado)**

```bash
bun run dev:hmr            # Vite (mainview + chatview) + Electrobun, todos em watch
```

**Build**

```bash
bun run build:native       # Compila Objective-C → liboverlay.dylib
bun run build:vite         # Build do mainview (dist/) e do chatview (dist-chat/)
bun run build:dev-bundle   # Bundle .app de dev (necessário para E2E)
bun run build:canary       # Build de produção (canal canary)
bun run build:release      # Build de produção (canal stable)
```

**Testes**

```bash
bun run test               # Vitest: projetos node + jsdom
bun run test:watch         # Vitest em modo watch
bun run test:coverage      # Relatório de cobertura (HTML em ./coverage/)
bun run test:e2e           # E2E (Appium Mac2; precisa do dev bundle)
bun run test:integration   # Integração Claude + Codex, contra mocks locais das APIs (offline)
bun run test:integration:live  # O mesmo, contra os serviços reais (usa os CLIs logados)
bun run screenshots        # Build do dev bundle + E2E + regenera docs/screenshots/
bun run screenshots:chat   # E2E do chat (Claude + Codex contra mocks locais) + regenera site/public/screenshots/chat-*.png
```

A suíte E2E controla o app real do macOS via Appium Mac2 e grava screenshots PNG em `docs/screenshots/`. Tanto o job `e2e` da CI quanto o script `screenshots` geram o dev bundle com `electrobun build --env=dev` antes de rodar.

O Vitest roda dois projetos lado a lado:

- `node`: módulos de backend (`src/bun/**`, `src/chatview/lib/**`, `src/chatview/hooks/**`)
- `jsdom`: UI React (`src/mainview/**`, `src/chatview/components/**`, `src/lib/**`)

Os testes de integração dos agentes (`test/integration/`) rodam uma conversa por agente pelo session manager real: criar um arquivo, rodar um comando e conferir que o agente lembra da conversa, inclusive depois de trocar de agente. O `test:integration` usa os SDKs reais e os CLIs que vêm com eles, conversando com mocks locais das APIs da Anthropic e da OpenAI, então não precisa de rede nem de login e roda na CI. O `test:integration:live` roda o mesmo cenário com os CLIs `claude` e `codex` instalados e logados na sua máquina (`claude /login`, `codex login`); um agente ausente ou deslogado é pulado com aviso. Para rodar só um agente ou escolher modelos, use `ALEPH_IT_AGENTS=claude` (ou `codex`), `ALEPH_IT_CLAUDE_MODEL=sonnet` ou `ALEPH_IT_CODEX_MODEL=gpt-6-luna`, na linha de comando ou num arquivo `.env.test.local` (ignorado pelo git e lido pelo `bun test`). Suas configurações e sessões do Aleph nunca são tocadas: os testes usam uma pasta de dados temporária. Guia completo: [docs/testing/integration-tests.md](docs/testing/integration-tests.md).

O `screenshots:chat` (`test/e2e-chat/`) roda o mesmo cenário pela interface real do chat: os handlers RPC do Bun, o session manager, os SDKs e os CLIs que vêm com eles são reais (contra os mocks locais), e o chat é compilado pelo Vite e controlado pelo Playwright no Chromium, com um WebSocket no lugar do RPC do Electrobun. Ele confere os cartões de ferramentas, o modelo exibido, o indicador e o detalhamento do contexto, e grava as capturas usadas no site. Roda em qualquer sistema; instale o navegador uma vez com `bunx playwright install chromium`.

**Lint e tipos**

```bash
bun run lint               # Biome check
bun run lint:fix           # Biome auto-fix
bun run typecheck          # tsc --noEmit
```

**Git hooks (lefthook)**

O lefthook é instalado automaticamente via `bun install` (o script `prepare` executa `lefthook install`). Cada commit roda o Biome nos arquivos staged e o Vitest nos testes afetados pela mudança. Para pular uma vez: `LEFTHOOK=0 git commit …`.

**Landing page**

O site do projeto fica em `site/` (Astro). Rode com `bun run dev:site`; o deploy no GitHub Pages é feito por `.github/workflows/site.yml`, que roda depois do workflow Release e é o único que publica no `gh-pages` (site, mirror da release e `latest.json` num só commit; depois espera o Pages servir esse commit). Para publicar de novo, rode o workflow Site; não repita execuções antigas de "pages build and deployment".

## Releases

A CI roda nos pull requests para a `main`. Após o merge, o semantic-release usa os Conventional Commits e a última tag Git para decidir se publica uma versão. As tags Git e o [GitHub Releases](https://github.com/guichafy/aleph/releases) são o histórico oficial. O build estável recebe `ALEPH_RELEASE_VERSION` e publica `aleph-<versão>-macos-arm64.zip`. Os builds locais usam `0.0.0-dev` por padrão. O workflow Site espelha o download no GitHub Pages automaticamente.

Para cada nova versão, revise o commit e aprove a implantação em `production`. O [workflow de release](.github/workflows/release.yml) assina o app com Developer ID em um runner separado, envia o app à Apple para notarização e anexa o comprovante antes de gerar o ZIP. A publicação exige assinatura e comprovante válidos, aprovação do Gatekeeper e testes dos executores incluídos no app.

## Contribuindo

### Reportar bugs

Abra uma issue com passos para reproduzir. Inclua sua versão do macOS, a versão do Bun e os passos.

### Sugerir um plugin

Abra uma issue com a tag `plugin-idea`. Descreva a ferramenta ou serviço e quais buscas ele permitiria.

### Construir um plugin

1. Implemente a interface `SearchProvider` (veja [Sistema de plugins](#sistema-de-plugins) acima)
2. Adicione seu provider ao `PLUGIN_REGISTRY` em `src/mainview/providers/registry.ts`
3. Adicione uma entrada `PluginMeta` com ícone, label e descrição
4. Abra um PR

### Padrões de código

- **Linter/formatter:** Biome; rode `bun run lint:fix` antes de commitar
- **Commits:** Conventional Commits (`feat(scope):`, `fix(scope):`)
- **Labels da UI:** português (pt-BR), por exemplo "Abrir", "Sair", "Buscar"
- **Gerenciador de pacotes:** apenas Bun (`bun install`, `bun run`)
- **Path alias:** `@/*` mapeia para `src/*`

### Processo de PR

1. Faça fork do repo
2. Crie uma branch (`feat/meu-plugin`)
3. Rode `bun run lint:fix && bun run typecheck && bun run test`
4. Abra um PR descrevendo as mudanças

## Licença

Apache 2.0, veja [LICENSE](LICENSE) para detalhes.

---

Em *O Aleph*, de Jorge Luis Borges, um único ponto contém todos os pontos do universo. No Mac, o [símbolo do Aleph](docs/brand/tray-icon.md) marca o lugar onde seus apps, favoritos e conversas se encontram.
