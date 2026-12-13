# Aleph no GitHub Pages

![Página inicial do Aleph](../docs/brand/aleph-site.png)

O site apresenta a paleta de comandos e o chat do Aleph. A página [Downloads](src/pages/%5B...lang%5D/releases.astro) lista as versões e oferece os arquivos para Macs com chip Apple.

O inglês é o idioma padrão em `/`, `/docs/` e `/releases/`. O português do Brasil usa o prefixo `/pt-br/`. O seletor no cabeçalho troca o idioma da página atual e preserva a âncora. Mantenha os textos em pares com `t(inglês, português)`. Use `root` nos links de navegação e `baseUrl` nos arquivos compartilhados, como imagens e `latest.json`.

O [guia de uso](src/pages/%5B...lang%5D/docs.astro) fica em `/docs/` dentro do caminho do projeto. Ao adicionar uma funcionalidade, atualize a tarefa correspondente, seus atalhos e as permissões necessárias. Preserve os identificadores das seções para manter os links antigos. O build executa [check-docs.mjs](check-docs.mjs) para verificar a navegação, a URL canônica e as âncoras do índice antes da publicação.

## Desenvolvimento

Na raiz do repositório, com Bun e a versão do Node indicada em [`.node-version`](../.node-version), rode os comandos abaixo.

```sh
bun install --cwd site --frozen-lockfile
bun run dev:site
```

Abra a URL com o caminho do projeto que o Astro imprimir no terminal. Use `bun run build:site` para gerar `site/dist/` e `bun run preview:site` para conferir o resultado.

- [Textos e capturas](src/data/site.ts) alimentam a página inicial. As imagens da paleta usam o renderer com dados de exemplo. Para recriar as do chat com os agentes locais e APIs simuladas, rode `bun run screenshots:chat` na raiz com as dependências do app e o Chromium do Playwright instalados.
- Os ícones de [Claude Code](https://lobehub.com/icons/claudecode) e [Codex](https://lobehub.com/icons/codex) vêm de `@lobehub/icons-static-svg` 1.107.0 e ficam em `public/icons/` com a [licença MIT](public/icons/lobe-icons-LICENSE.txt).
- O [guia da marca](../docs/brand/tray-icon.md) explica o ponto de luz inspirado em Borges e a geração dos ícones. As cores e fontes do site ficam em [global.css](src/styles/global.css).
- A [consulta de releases](src/lib/releases.ts) usa a API do GitHub durante o build. Se a consulta falhar, o site oferece um link para a lista no GitHub.

## Publicação e downloads

O [workflow Site](../.github/workflows/site.yml) roda após o workflow Release da `main` e é o único que publica em `gh-pages`. Ele preserva os arquivos existentes, espelha o ZIP mais recente e atualiza `latest.json`. Versões antigas usam os prefixos `ptolemy-` e `ptolomeu-`. Novos downloads seguem `v<versão>/aleph-<versão>-macos-arm64.zip`.

O [endereço do site](repository.mjs) acompanha `GITHUB_REPOSITORY` no CI e usa o campo `repository.url` do pacote principal localmente. Para republicar, execute o workflow Site com `gh workflow run site.yml`.

## Lançamento do Aleph

Antes da troca pública, use `GITHUB_REPOSITORY=guichafy/ptolemy bun run build:site` para testar os downloads existentes. Sem essa variável, a prévia usa o novo endereço e a lista de versões fica vazia enquanto o repositório ainda se chama Ptolemy.

1. Na hora do lançamento, antes de integrar a mudança à `main`, renomeie o repositório existente de `guichafy/ptolemy` para `guichafy/aleph`. Confira se o ID continua sendo `1202433649`.
2. Na seção *About* do GitHub, copie `description` e `homepage` do [package.json](../package.json) para a descrição e o site. Esses campos não são sincronizados automaticamente.
3. Atualize o remoto local com `git remote set-url origin https://github.com/guichafy/aleph.git`. Essa configuração é compartilhada pelas worktrees.
4. Após a integração na `main`, acompanhe os workflows Release e Site. Confira [a página inicial](https://guichafy.github.io/aleph/), [os downloads](https://guichafy.github.io/aleph/releases) e [latest.json](https://guichafy.github.io/aleph/latest.json). Teste o ZIP do Aleph e um ZIP histórico com o nome original.
