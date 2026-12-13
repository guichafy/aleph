# Aleph · Identidade visual

<img src="../../site/public/icons/icon-512.png" alt="Ícone do Aleph" width="192" />

Em *O Aleph*, de Jorge Luis Borges, todos os pontos do universo cabem em um só ponto. Na marca, a luz dourada ocupa o lugar da barra horizontal do A. As curvas ao redor dela representam os caminhos que se encontram na paleta de comandos.

## Cor e forma

| Uso | Cor |
| --- | --- |
| Fundo do site | Azul-tinta `#101127` |
| Texto sobre fundo escuro | Branco `#F6F5FF` |
| Extremidades do arco | Verde-água `#75EFE1` e lavanda `#B5A0FF` |
| Ponto central | Dourado `#FFD28A` |
| Ações e foco no app | Violeta `#5B45BB` no tema claro e lavanda `#BDB1FF` no escuro |

O site usa Iowan Old Style, Palatino ou Georgia nos títulos. A paleta e o chat mantêm a fonte do sistema. As cores dos dois modos e os ajustes de acessibilidade ficam em [app-theme.css](../../src/lib/app-theme.css).

## Barra de menus

O macOS aplica a cor ao PNG transparente. O símbolo ocupa cerca de 18 pt em uma imagem de 22 pt, dentro de um espaço de 28 pt. A versão monocromática também identifica a aba Geral. As prévias abaixo simulam os dois fundos em escala 2×.

![Fundo claro](tray-preview-light.png)
![Fundo escuro](tray-preview-dark.png)

## Gerar os arquivos

A geometria compartilhada fica em [aleph-mark.ts](../../src/lib/aleph-mark.ts). O [gerador](../../scripts/build-brand.ts) desenha o ícone do macOS, omite as linhas finas até 64 px e exporta as variantes do site e da barra de menus. Na raiz do projeto, com as dependências instaladas, execute os comandos abaixo.

```sh
bunx playwright install chromium
bun run build:brand
```

Inclua no mesmo commit [aleph.iconset](../../aleph.iconset), [tray-icon.png](../../src/bun/tray-icon.png), as prévias desta pasta, [icons](../../site/public/icons) e [favicon.png](../../site/public/favicon.png).
