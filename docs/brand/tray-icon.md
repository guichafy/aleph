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

O macOS aplica a cor ao PNG transparente conforme a aparência da barra. O arco tem traço de 2 pt e o ponto tem 4,5 pt de diâmetro. Essa variante deixa mais espaço entre o ponto e o arco quando o símbolo aparece ao lado de outros ícones. O arquivo de 88 × 88 px é exibido a 22 × 22 pt, com uma área de clique de 28 pt de largura. As prévias simulam fundos claros e escuros em escala 2×.

![Fundo claro](tray-preview-light.png)
![Fundo escuro](tray-preview-dark.png)

## Gerar os arquivos

A aba Busca local e o ícone do app usam [aleph-mark.ts](../../src/lib/aleph-mark.ts). A variante da barra de menus tem geometria própria em `template`. O [gerador](../../scripts/build-brand.ts) desenha o ícone do macOS, omite as linhas finas até 64 px e exporta as variantes do site e da barra de menus. Na raiz do projeto, com as dependências instaladas, execute os comandos abaixo.

```sh
bunx playwright install chromium
bun run build:brand
```

Confira o diff de [aleph.iconset](../../aleph.iconset), [tray-icon.png](../../src/bun/tray-icon.png), das prévias desta pasta, de [icons](../../site/public/icons) e de [favicon.png](../../site/public/favicon.png). Uma mudança restrita à barra de menus deve alterar apenas o PNG da barra e as duas prévias entre os arquivos gerados.
