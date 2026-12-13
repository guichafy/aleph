# GitHub no Aleph — busca de repositórios com prévia lateral

12 de dezembro de 2026 · Proposta para validação

## Objetivo

Encontrar um projeto da conta que a pessoa usa neste Mac, conferir se é o repositório certo e abrir o código no Visual Studio Code. A mesma busca deve servir para o primeiro clone e para voltar a um projeto amanhã.

## Alternativas e escolha

| Opção | Vantagem | Custo |
| --- | --- | --- |
| A · Prévia sob demanda | Mantém a largura atual de 630 px | Exige alternar entre a lista e os detalhes |
| B · Prévia lateral | Permite comparar os resultados com as setas sem perder a lista | Usa mais largura e precisa cancelar prévias pendentes |

O usuário escolheu B no mockup. As demais decisões abaixo são propostas para a primeira versão.

## Paleta

Ao entrar em GitHub → Repositórios, a paleta abre com cerca de 760 × 500 px. A largura fica estável enquanto a pessoa navega. A coluna esquerda ocupa 46% da área útil e a direita fica reservada à prévia. Cada uma rola de forma independente. Ao trocar de plugin, restaurar as dimensões usuais. Respeitar área útil, vidro nativo, contraste e temas do Aleph. Em telas estreitas, reduzir primeiro os metadados secundários e permitir a quebra de textos longos.

~~~text
 Geral    [GitHub]    Claude Code    Settings              ● @marina ▾
 Buscar repositórios…                                 Repositórios ▾
 [Todos]    Organizações ▾    Stars    Listas ▾    Locais
 ─────────────────────────────────────────────────────────────────────
  vercel/next.js                   │  lume-labs/atlas            Privado
  Framework React                  │  Biblioteca de componentes
 ›lume-labs/atlas           Local   │  TypeScript   ☆ 34   main   há 1 h
  Biblioteca de componentes        │  ~/Workspaces/atlas
  withastro/astro                  │  README
  Framework para sites de conteúdo │  Componentes e tokens de design…
                                   │  Abrir no GitHub ↗
 ─────────────────────────────────────────────────────────────────────
 ↑ ↓ Navegar                    Ações ⌘K          Abrir no VS Code ↵
~~~

- A busca começa com foco no campo de texto. O primeiro resultado válido fica selecionado. Clique ou ↑ ↓ muda a seleção e a prévia. Manter a seleção pelo ID quando possível. Digitar após navegar continua a busca.
- **Enter** abre a escolha de destino para um repositório remoto. Em um clone válido, abre a pasta no VS Code. O rodapé sempre indica o efeito. Esta proposta muda o Enter atual, que abre o navegador.
- **⌘K** oferece a ação principal, abrir no GitHub, copiar URL e título, vincular um clone existente ou, se local, mostrar no Finder e desvincular. Desvincular só remove o registro do Aleph. **Esc** fecha primeiro o menu ou diálogo, depois segue o comportamento da paleta. Preservar Tab, Ctrl+Tab, ⌘F e os atalhos numéricos existentes.
- Manter o seletor de tipos. Código, issues, PRs, usuários e filtros personalizados conservam o fluxo de hoje. A prévia e os novos escopos se aplicam à busca nativa de repositórios.

## Conta e privacidade

Na primeira entrada, oferecer **Usar @login do GitHub CLI** para a conta ativa em github.com. Resolver o executável pelo PATH de login do usuário do macOS. Sem sessão, oferecer o fluxo interativo de login do próprio gh, iniciado pela pessoa. Sem gh, oferecer instruções de instalação, token manual ou busca pública. Instalações com token já configurado continuam usando o Chaves até a pessoa escolher trocar. Mostrar conta e origem no menu. Desconectar do Aleph mantém a sessão da CLI e o token salvo. Excluir o token continua sendo uma ação separada em Preferências.

O Bun resolve a identidade autenticada e mantém as credenciais fora da webview. Usar a mesma identidade para API e clone. Não alterar configurações globais do Git ou da CLI. Ao reabrir a paleta e antes de clonar, conferir a identidade. Se a conta ativa mudou, ocultar dados anteriores, fechar ações pendentes, pedir a escolha da nova conta e recomeçar em Todos. Não recorrer silenciosamente a outro token. Distinguir expiração de credencial, permissão da organização, limite de requisições e indisponibilidade de rede.

Preferências mantém o formulário de token manual. A única exceção à regra de credenciais na interface é a entrada transitória do token digitado, enviado ao Bun e imediatamente removido do formulário. A interface nunca recebe o segredo salvo ou o token do gh.

Isolar caches de busca, equipes, páginas e prévias por origem, ID da conta e geração da conexão. Invalidar na troca, desconexão ou alteração de token. Uma resposta antiga não pode preencher o cache da nova conexão. Não registrar consultas, caminhos, dados privados ou credenciais em logs e analytics.

## Onde buscar

Selecionar uma origem por vez. Ao mudar de origem, manter o texto e reiniciar a paginação. Ao reabrir, começar em Todos. Exibir carregamento, falha com nova tentativa e estado vazio com opção de limpar filtros.

| Origem | Sem texto | Com texto |
| --- | --- | --- |
| Todos | Clones recentes e depois repositórios recentes da conta, sem duplicatas | Busca global do GitHub com os qualificadores atuais |
| Organizações | Escolher uma organização da conta ou informar seu login. Listar repositórios acessíveis por atualização | Restringir a busca à organização escolhida |
| Stars | Favoritos da conta, mais recentes primeiro | Filtrar por nome completo e descrição |
| Listas | Escolher uma lista de Stars do GitHub e mostrar os membros | Filtrar somente dentro da lista |
| Locais | Projetos clonados ou vinculados, por último uso | Filtrar por proprietário, nome ou pasta |

Sem autenticação, permitir busca, clone HTTPS anônimo e vinculação de repositórios públicos, sem recorrer a credenciais salvas do Git. Sem texto e sem projetos, mostrar a opção de conexão e a busca pública. Offline, Locais continua disponível. As pastas pertencem ao usuário do macOS. Até a conta atual confirmar acesso ao repositório, listar e filtrar os vínculos em Locais e nos recentes de Todos somente pelo nome e caminho da pasta. Ocultar proprietário, nome remoto, link e demais dados remotos. Manter a abertura local após verificar a origem no disco.

Usar a busca REST existente e a [API GraphQL de usuários](https://docs.github.com/en/graphql/reference/users) para listas e favoritos. Paginar também os seletores. Para coleções filtradas localmente, carregar páginas em sequência sob demanda com cache em memória e sinalizar resultados parciais. Só anunciar ausência de correspondências ao esgotar as páginas. Não permitir que qualificadores ampliem um escopo escolhido. Sem acesso a uma lista, explicar o erro e manter os demais escopos funcionais.

## Prévia lateral

Mostrar proprietário/nome, visibilidade, descrição, linguagem, estrelas, branch padrão, última atualização, caminho local quando houver e link para o GitHub. Exibir um trecho inicial do README como texto simples, limitado e sem imagens, scripts ou conteúdo externo. A ausência do README ou uma falha ao buscar o trecho não bloqueia ações válidas.

Usar imediatamente os dados da linha selecionada. Após uma breve pausa na navegação, buscar apenas os detalhes que faltam. Limpar conteúdo anterior na troca. Descartar respostas obsoletas por conta, origem, consulta e ID do repositório. Bloquear ações de resultados desatualizados inclusive por mouse. Uma prévia lenta não deve impedir o uso das setas.

## Da busca ao VS Code

1. **Clonar…** abre o seletor nativo de diretórios do macOS, inicialmente na última pasta pai válida ou na pasta pessoal. Ao voltar, mostrar proprietário/nome e destino final, por exemplo `~/Projetos/atlas`. **Clonar** confirma. Cancelar preserva busca, seleção e foco. Verificar que o seletor não dispara o fechamento da paleta ao receber foco.
2. O Bun verifica identidade, acesso, nome e destino. Criar apenas uma subpasta nova sob a pasta escolhida, sem sobrescrever arquivos nem seguir links para outro destino. Se já existir um clone correspondente, oferecer vinculação. Em qualquer outro conflito, sugerir outra pasta.
3. Executar Git por argumentos separados, sem shell e sem prompts invisíveis. Usar HTTPS com credencial temporária da conexão apenas para o host autorizado, sem segredo na URL, argumentos, configuração persistente ou saída. Respeitar proxy e não executar scripts do projeto, tarefas ou submódulos. Mostrar progresso e cancelamento. Permitir um clone por vez. Ocultar a paleta mantém a operação no Bun e reabrir mostra o estado. Parar ao sair do app. Em falha ou cancelamento, informar eventual pasta parcial e preservar arquivos preexistentes.
4. Só após sucesso e verificação do remoto, registrar a pasta e trocar para **Abrir no VS Code**. A abertura depende de ação explícita. **Já tenho um clone** usa o seletor para escolher a raiz de um projeto existente e validar a origem HTTPS ou SSH. Nunca varrer o disco. Se houver outro caminho para o mesmo projeto, pedir confirmação antes de substituir o vínculo.
5. Guardar localmente em `alephDataDir()` o identificador do GitHub, nome completo, caminho canônico e último uso, com um vínculo ativo por repositório. Revalidar existência e origem antes de abrir. Se a pasta mudou ou a origem divergir, oferecer localizar novamente ou desvincular. Usar o aplicativo macOS Visual Studio Code sem exigir o comando `code`. Se ausente, oferecer Finder. Respeitar as verificações de confiança do editor.

Cada clone pertence à conexão usada na confirmação. Ao detectar troca de conta, desconexão ou substituição da credencial em uso, cancelar o clone autenticado e informar o caminho de eventuais arquivos já gravados. Revalidar a conexão antes de registrar o vínculo. Se a verificação falhar, preservar a pasta para vinculação manual, sem abrir a IDE ou associar o projeto automaticamente. Clones públicos iniciados anonimamente podem terminar sem conta.

## Integração e limites

- Concentrar acesso a rede, Git, seletor e registro no Bun. Compartilhar tipos de RPC entre Bun e as duas views. Receber IDs opacos de operações, resultados e destinos escolhidos, validando-os no backend. O renderer não pode mandar executar comandos, clonar URLs arbitrárias ou abrir caminhos livres.
- Integrar à busca e ao menu de ações da paleta. Preservar a regra de não redimensionar janelas ocultas. Manter a leitura e a migração dos ajustes existentes, inclusive filtros de equipes e o serviço atual do Chaves.
- Primeira versão limitada a github.com e VS Code estável. Ficam de fora edição de listas, criação de Stars, pull, push, gerenciamento de branches, varredura de pastas e outras IDEs.
- Cabem à implementação o mecanismo nativo do seletor, a divisão dos módulos, os limites de cache e a duração do atraso de prévia. Referências da CLI para [conta ativa](https://cli.github.com/manual/gh_auth_status) e [login](https://cli.github.com/manual/gh_auth_login).

## Como validar

- Cobrir em testes de unidade e componentes a troca de conta durante uma busca, resultados fora de ordem, navegação rápida, filtros com mais de uma página, lista vazia, README ausente, falha de rede e recuperação por teclado.
- Usar repositórios descartáveis e credenciais simuladas para verificar destino ocupado, cancelamento, clone incompleto, associação de origem SSH/HTTPS, caminho com espaços, pasta movida, origem divergente e VS Code ausente. Confirmar que nenhuma falha gera vínculo incorreto ou abre a IDE.
- Conferir no app macOS a sequência organização → busca → prévia → seletor → confirmação → clone → VS Code. Reabrir em Locais e repetir offline. Verificar foco, ocultação durante o clone e os temas claro e escuro. Repetir o fluxo de busca anterior para os demais tipos e plugins.
