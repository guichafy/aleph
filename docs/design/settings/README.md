# Configurações do Aleph

[Abrir o protótipo](index.html) no navegador. Funciona diretamente do checkout, sem servidor ou instalação. Os dados são fictícios e voltam ao estado inicial ao recarregar a página. O botão **Guia do protótipo** abre seis tarefas e leva ao começo de cada uma. A lua alterna o tema.

## Decisão de design

**Protótipo aprovado em 12/12/2026** como referência visual e de navegação para as Configurações do Aleph. A aprovação abrange a barra lateral estável, a organização por plugin, a busca por ajuste e a prévia da paleta. A tabela de escopo distingue as capacidades da base das propostas simuladas. A aprovação visual não comprova a implementação ou a usabilidade das integrações.

A integração deve manter as duas entradas de Configurações (aba da paleta e janela de preferências), o acesso direto por seção e as opções de teclado. Os controles precisam refletir o estado persistido do aplicativo. Preservar o salvamento explícito de padrões de agente, com erro e nova tentativa, até que exista tratamento equivalente para alterações imediatas. Não usar os dados de exemplo do protótipo no app.

## O que queremos descobrir

Hoje [a barra lateral](../../../src/mainview/settings/settings-dialog.tsx) só oferece ajustes dos plugins ativos com painel próprio. Ao selecionar um agente, ela cresce um nível. A palavra “Geral” serve para o app e para a busca, e “Plugins” serve tanto para as abas da paleta quanto para os pacotes dos agentes.

A proposta mantém os quatro plugins visíveis em posições fixas. O usuário pode preparar um agente antes de ativá-lo. Arrastar na área **Plugins** muda a ordem da paleta, preservando a posição dos atalhos na lateral. A primeira aba ativa recebe o foco ao testar a ordem. **Busca local** é o novo nome proposto para o plugin Geral. **Extensões** designa os pacotes dos agentes. A escolha de uma aba fica em memória por plugin até recarregar. Avaliar se o usuário consegue prever onde cada mudança aparece.

## Roteiro de validação

Comece em Plugins. Para observar a descoberta espontânea, dê apenas a tarefa e guarde as colunas seguintes para a avaliação. Registre primeiro clique, caminho percorrido, desvios, necessidade de ajuda e como a pessoa descreve o efeito da mudança.

| Tarefa para a pessoa | O que observar | Sinal de sucesso |
| --- | --- | --- |
| Deixe o Codex pronto para ler um projeto e faça com que abra primeiro. | Encontra o agente inativo? Distingue login e ativação? | Escolhe Somente leitura, simula login, ativa e move o Codex. Testar paleta abre nele. Tab muda para a aba seguinte. |
| Ajuste o esforço de raciocínio sem abrir os agentes um por um. | Descobre a busca ou ⌘F? | “esforço” e Enter levam ao campo no Codex. Voltar recupera o painel anterior. |
| Use Design de interfaces só nas próximas conversas do Claude. | Distingue instalar de ativar? Entende “Extensões”? | Instala pelo catálogo de Skills. A biblioteca do Codex contém a Skill desligada. A nova conversa do Claude mostra o recurso. |
| Conecte Documentação sem usá-la automaticamente. | Consegue prever o que o outro agente verá? | A conexão em MCP é compartilhada e o padrão continua desligado. |
| Salve uma pesquisa de PRs e prepare uma revisão sem enviá-la. | Entende de onde vêm as opções da paleta? | Cria filtro de Issues e PRs, testa o filtro no GitHub e chega a um rascunho editável. |
| Abra um projeto pela segunda vez. | Diferencia um resultado remoto de um clone? | Em GitHub → Repositórios testa a prévia lateral, confirma um destino e vê a ação mudar para abrir. |
| Corrija uma conexão que falhou. | Encontra o endereço e consegue repetir o teste? | Em Rede escolhe Manual, salva `falha.local`, testa, troca por `proxy.example.com` e verifica o sucesso. |
| Encontre um orçamento sem incluir Downloads. | Entende a necessidade do prefixo? | Ativa Arquivos e pastas, exclui Downloads e testa `arq orçamento`. Só aparece Documentos. |
| Cancele uma limpeza de sessões. | Entende o alcance da exclusão? | Esc preserva o total de conversas no agente selecionado. |

## Escopo e decisões em aberto

| Área | Base da main em `7becd5d` | Hipóteses da maquete |
| --- | --- | --- |
| Aplicativo | Ordenar e ativar 1 a 4 plugins, aprendizado local, análise de uso, cinco modos de proxy e atalhos da paleta | Prévia funcional, busca global de ajustes, histórico de navegação, acesso por plugin inativo, índice de atalhos e alternância visual de tema |
| Busca local | Apps, cálculo, favoritos, aprendizado e ações | Controles independentes de fonte, prefixos `gh`, `sess` e `arq`, escopos de arquivos e revisão de PR |
| GitHub | Token, filtros de busca e de equipe | Conta via CLI, origens, projetos locais, prévia e ação de clonar. Referência no [desenho de repositórios](../../superpowers/specs/2026-12-12-github-repositorios-design.md). Pasta e editor configuráveis são hipóteses adicionais. |
| Agentes | CLI, Bedrock, modelos, permissões, esforço no Codex, sessões e [biblioteca compartilhada com padrões separados](../../skills.md) | Abas estáveis, resumo de seleção, nomes e controles diretos para novas conversas. A revisão de PR exige envio explícito. |

O protótipo valida navegação e entendimento. Busca, cálculos, catálogos, modelos, diálogos e respostas usam exemplos limitados. Ações não executam comandos nem acessam APIs, arquivos pessoais, Chaves ou configurações reais. O protótipo simplifica autenticação, edição de qualificadores, permissões por componente, confiança em revisões, fontes do marketplace, remoção e erros. A implementação deve preservar os contratos reais desses fluxos e o isolamento das conversas. A paleta de teste não registra atalhos globais do macOS.

## Referência técnica do Alfred

Análise estática local com REA e Hopper em **Alfred 6.0.6, build 3247**, executável arm64 de Alfred Preferences. SHA-256 `ebc2b35f1354919d53349eb44954cfe105a0d3094189b6c1e2364c2666ca975d`. As observações a seguir são derivadas do binário. A disposição visual, a terminologia, o comportamento em execução e a eficácia da proposta do Aleph não foram inferidos como fatos sobre o Alfred.

| Evidência | O que o REA mostrou | Aplicação no Aleph |
| --- | --- | --- |
| A | Componentes de pesquisa com seleção anterior e seguinte, células com subtítulo e tabela de recursos | Resultados com contexto e navegação pelas setas |
| B | `showConfigForSelectedItem` associa nome, descrição, imagem e configuração ao item selecionado | Cabeçalho comum e painel específico por plugin |
| C | `selectLastFeature` lê a seleção e compara o tempo transcorrido com 43.200 segundos | Restaurar a aba ao alternar entre agentes durante a visita. Não se adotou expiração de 12 horas. |
| D e E | `doActionAndFinishSearch:` encaminha um destino interno. `navigateToPreferenceTree:` seleciona o recurso por identificador e tenta focar o componente | Busca abre a seção e, quando existe alvo direto, destaca e foca o controle |

### Identificadores REA

- Inspeção Mach-O — `ev_48a5d181d46866ffb93f71c2313d81c1324d235b5ecd4f6da1f603521cfdafc9`
- A · pesquisa de procedimentos — `ev_f95634413de5abbfcd2c50f6df132c4edd98ba1b5a2ebced769945ded76c2af9`
- B · `0x10000ccc4` — `ev_326668427994d77ee17d30a6423d3676549f2c543960805d3ba56579aece8a4c`
- C · `0x10000cb94` — `ev_52f7119e3f01e621e91cec6367bd5efef5be2516f41826bb5f57ff92be2394d9`
- D · `0x10000e1e4` — `ev_ab587799dd42768185071262b2a5c4a348b1b87e471b0bb0b697c0745ee4235a`
- E · `0x10000d0f4` — `ev_3593f36e8d3836d8d0b8f65cc59bfc514556f9a79ea2d51ec66ad6d7155eeaf4`

O protótipo reutiliza as marcas já presentes no site do Aleph e ícones Lucide, com licença em [icons.js](icons.js). O cenário de montanhas foi desenhado para a prévia. Não foram incorporados código ou imagens do Alfred.

## Verificação local

Com as dependências do projeto e os navegadores Playwright disponíveis, execute da raiz do checkout.

```sh
node docs/design/settings/verify.cjs
node docs/design/settings/verify.cjs webkit
```

O teste abre o HTML localmente, verifica os principais fluxos e mede o transbordamento horizontal nas seções em 1080 e 390 px. As capturas de [Plugins](plugins.png) e [Skills](biblioteca.png) são referências visuais para a revisão.
