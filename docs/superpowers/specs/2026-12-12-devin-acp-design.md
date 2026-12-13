# Devin local no Aleph via ACP

Revisão de 13 de dezembro de 2026 sobre a `main` em `f7cc245` (Aleph 0.21.0). Este documento descreve uma proposta. A branch contém o desenho e um [protótipo navegável](../../design/devin/index.html). A implementação e seus limites estão descritos no [guia de integração](../../testing/integration-tests.md#devin-local-por-acp).

O usuário escolheu o Devin local, uma pasta por conversa e a opção B, com pasta e conexão sempre visíveis. MCP com seleção por conversa faz parte da primeira versão. Só oferecer login isolado se reutilizar o login do CLI exigir configurações globais. Os detalhes abaixo adaptam essas decisões ao [painel de configurações](../../../src/mainview/settings/settings-dialog.tsx) da 0.21.

## Configurar o Devin

A pessoa pode preparar o Devin antes de habilitá-lo. A aba Configurações da paleta e a janela de preferências usam o mesmo `SettingsPanel`. Em ambas, **Configurar plugins → Devin** permanece na lateral, abaixo de Codex, com o indicador “Inativo” quando necessário. A página **Plugins** controla ativação, ordem e prévia. Arrastar na lista muda a paleta e preserva a ordem da lateral.

![Preferências do Devin](../mockups/devin-configuracoes.png)

O cabeçalho do grupo `plugin:devin` traz a marca Orbit, nome, descrição, estado e `PluginToggle`. Ativar o plugin o coloca na paleta. Autenticar o CLI conecta a conta. Essas ações são independentes. “Testar paleta” abre o Devin quando selecionado e ativo. Se estiver inativo, aplica-se a regra do painel de abrir o primeiro plugin ativo.

| Aba | Acesso direto | O que a pessoa encontra |
| --- | --- | --- |
| [Preferências](../mockups/devin-configuracoes.png) | `plugin:devin:general` | Conexão, modelo padrão, permissões, pasta e atalho para servidores |
| [MCP](../mockups/devin-servidores.png) | `plugin:devin:mcp` | Cadastro e autenticação de servidores independentes no registro compartilhado |
| [Sessões](../mockups/devin-sessoes.png) | `plugin:devin:sessions` | Total local, limpeza com confirmação e recuperação de erro |

Definir as três páginas em [settings-pages.tsx](../../../src/mainview/settings/settings-pages.tsx) com entradas de busca e renderização próprias. `plugin:devin` abre Preferências por padrão. A lateral lembra a última aba durante a visita. Preservar histórico de Voltar e Avançar, abertura direta, ⌘F e o menu recolhível. Não emitir destinos de Skills ou Extensões enquanto não houver suporte validado. Preservar as cinco abas dos outros agentes.

### Preferências

Reutilizar `PanelGroup` e `PanelRow`. Cada linha pesquisável expõe `data-setting` para receber foco. Em ⌘F, “devin login” leva à conexão (`auth`), “devin modelo” ao seletor (`model`), “permissões” a `permission`, “pasta devin” a `folder`, “devin mcp” à aba MCP e “limpar devin” a Sessões (`sessions`). Manter busca sem acentos, setas, Enter e Esc.

- **Conexão** mostra versão, perfil e “Verificar”. Exigir login confirmado e inicialização ACP válida antes de mostrar “Conectado”. Distinguir verificação em curso, CLI ausente, login necessário e falha com nova tentativa. Abrir instruções se faltar o CLI. Para login, iniciar `devin auth login` no Terminal e revalidar em série, descartando respostas atrasadas após trocar de página. Se o perfil atual exigir configuração executável global, explicar o motivo e oferecer “Entrar em perfil isolado”. O perfil privado do CLI é persistente, protegido e separado dos projetos. Não copiar segredos nem abrir outro login automaticamente. Manter a leitura do histórico se a pessoa recusar.
- **Novas conversas** traz o modelo padrão da conta. Se a lista estiver vazia, oferecer “Padrão do Devin”. A escolha no compositor vale para uma conversa e não altera preferências. Apresentar a pasta por conversa e a confirmação por ação como informações. O modo seguro é obrigatório. Não oferecer opções de sandbox ou esforço específicas do Codex.
- **Servidores MCP** explica a seleção por conversa e abre a aba MCP. Evitar o atalho genérico de recursos que hoje leva a Skills.

### MCP e Sessões

Usar o espaço de recursos do painel (`workspace: true`) e o editor compartilhado de servidores com as operações de cadastro e autenticação. Não carregar inventários de Skills ou extensões de outros agentes. Conectar um servidor não concede acesso a ele. Não alterar padrões de Claude ou Codex. A [seleção de servidores](../mockups/devin-mcp.png) para o Devin ocorre no compositor. Cada novo rascunho começa com uma seleção vazia. O chat exibe a seleção congelada, inclusive após retomar.

Reutilizar `SessionHistory` com filtro explícito para Devin. Limpar somente os IDs apresentados na confirmação, explicando a remoção de arquivos de projetos sem conversas. Esc cancela. Recontar após erro parcial e oferecer nova tentativa. Não apagar conversas externas do CLI.

## Paleta e conversa

- Abrir pelo atalho configurado no Aleph (⌘⇧Espaço por padrão). Alternar com Tab. A [paleta](../mockups/devin-paleta.png) usa 630 × 540 px. Mostrar Busca local, GitHub, Claude Code, Codex, Devin e Configurações quando todos estiverem ativos. A dica de Tab já fica oculta nessa largura. Manter todos os nomes visíveis.
- A faixa “Devin local” mostra a conexão e “Uma pasta por conversa” antes da criação. Cada sessão recente mostra título, pasta relativa e tempo. Truncar visualmente identificadores longos. Com o campo vazio, setas navegam e Enter retoma a seleção. Com texto, Enter inicia a conversa e Shift+Enter quebra a linha. Evitar envio duplicado.
- Na Busca local, `sess frete` inclui títulos do Devin somente se ele e o prefixo estiverem ativos. Reutilizar `agentForProviderId` na detecção em `use-local-routes.ts` e na dica de `local-section.tsx`, inclusive quando Devin for o único agente habilitado.
- O [chat](../mockups/devin-chat.png) de 800 × 600 mantém histórico, streaming, cartões expansíveis de ferramentas, imagens quando disponíveis e interrupção. Exibir `projects/<projectId>` e conexão em faixa persistente. Separar o estado da conexão do turno. Em cada pedido de autorização, mostrar ação, argumentos relevantes e pasta antes de permitir uma vez ou recusar.
- Sem conexão, manter rascunho, histórico e acesso direto a Preferências. Em falha transitória, tentar reconectar sem repetir o prompt. Se o CLI perdeu a sessão, oferecer “Nova conversa”, com outra pasta e sem reenviar mensagens antigas.

## Persistência e compatibilidade

Manter a versão 1 de `settings.json`. No Bun, registrar `devin` em `KNOWN_PLUGIN_IDS` e validar `settings.devin.model` com fallback `default`. No renderer, registrar o plugin em `PLUGIN_REGISTRY` e `PLUGIN_META`. Instalações novas e existentes começam sem o Devin na ordem ativa, salvo se a pessoa já o habilitou. Não adicionar o quinto ID por efeito colateral de um filtro que só exclui Codex.

O limite atual de quatro aparece em `settings-context.tsx` e `plugins-section.tsx`. Derivar o máximo do catálogo, como no Bun, mantendo ao menos um plugin ativo. Verificar que salvar e recarregar preserva a quinta entrada, a ordem, as preferências dos demais plugins, o tema e o atalho global. Passar as alterações pelo `SettingsContext` com gravação após o intervalo de 150 ms, erro visível e nova tentativa. Não salvar credenciais, estado transitório de conexão ou seleções MCP da conversa no arquivo de preferências.

## Alternativas

A opção A usa a apresentação compacta de Claude e Codex e mostra a pasta no pedido de permissão. A opção híbrida mantém só a faixa do chat. A opção B escolhida ocupa uma linha adicional e permite conferir o destino e a conexão antes de retomar e durante o trabalho.

Para o backend, a proposta é um adaptador ACP dedicado no Bun, mantendo o protocolo interno e as duas webviews. O modo de impressão avulsa perde o diálogo de permissões do ACP. Um catálogo genérico de servidores ACP arbitrários aumentaria o escopo de configuração e confiança sem ajudar a integrar o CLI escolhido.

## Contrato e limites da primeira entrega

1. Acrescentar `devin` a AgentKind, registro de plugins e configurações validadas. Usar `createAgentSessionProvider`. Preservar ausência de agent como Claude, sessões existentes e preferências desconhecidas conforme o carregador atual. Auditar ramificações binárias no gerenciador, seletores, configurações, histórico e recursos. Impedir que Devin use credenciais, SDKs, modelos e padrões de outro agente. Manter os três esquemas RPC alinhados.
2. Descobrir o binário `devin` pelo PATH do shell de login e por `ALEPH_DEVIN_PATH`. Comandos de inspeção com timeout e saída limitada. Usar `devin auth status` e `devin models list --format json` conforme contrato verificado na versão instalada. Um código de saída zero não basta para confirmar login. Interpretar o conteúdo e tratar respostas desconhecidas como estado não verificado. Nunca transmitir saída bruta com dados de conta. Preservar proxy e usar ambiente mínimo.
3. No gerenciador de sessões atual, manter apenas um agente ativo. Criar pasta pelo ProjectStore em `~/.ptolomeu/projects/`, persistir metadados no índice v2 e adiar a execução até a webview estar pronta. No Bun executar `devin --sandbox acp --process-model in-process` por stdio, sem shell nem daemon compartilhado. Negociar [ACP v1](https://agentclientprotocol.com/protocol/v1/initialization), limitar quadros JSON-RPC, separar stderr e correlacionar respostas por id, processo e sessão. Negar solicitações desconhecidas. Não anunciar APIs de arquivos ou terminal do cliente.
4. Criar via `session/new` com cwd canônico validado, solicitar `_meta["cognition.ai/persistOnCreate"] = true` quando anunciado e persistir o id em sdkSessionId. Em outro processo usar [session/load](https://agentclientprotocol.com/protocol/v1/session-setup) se anunciado. Não duplicar eventos históricos reproduzidos pelo servidor. Tornar o histórico local a fonte visual. Manter a ordem das mensagens e impedir que callbacks tardios atinjam outra conversa.
5. Configurar e confirmar `mode=ask` via [opções da sessão](https://agentclientprotocol.com/protocol/v1/session-config-options) ao criar ou retomar, antes de qualquer prompt. Se falhar, bloquear envio e informar o motivo. Nunca ativar bypass. Tratar [pedidos de permissão](https://agentclientprotocol.com/protocol/v1/tool-calls) pela confirmação compartilhada e auditar decisões. Usar apenas opções temporárias oferecidas pelo servidor, recusar ou cancelar se incompatíveis. Recusar por tempo esgotado e cancelar solicitações pendentes em parada ou troca.
6. Mapear `session/prompt`, `session/update`, resposta final e erros para AgentEvent e blocos persistentes. Garantir persistência antes de finish, uma conclusão por turno e descarte de duplicatas. Preservar o buffer de eventos e reconciliação por quadro. Parar com `session/cancel`, encerrar processo e filhos depois de prazo limitado se necessário. Cancelar preparação antes da fila de troca, exclusão e encerramento.
7. Isolamento é pré-requisito. O diretório de trabalho e o modo ask sozinhos não garantem confinamento. Aplicar restrição de escrita do macOS também ao processo e descendentes, com exceções mínimas para estado privado por sessão fora da pasta editável. Validar caminhos canônicos e symlinks. Não expor tokens, arquivos de autenticação ou snapshots privados ao chat. Bloquear execução quando não for possível separar autenticação de configuração executável global, desativar hooks e integrações herdadas ou garantir isolamento. Provar o comportamento no macOS antes de liberar.
8. **MCP obrigatório para a primeira versão.** “Configurar” no compositor oferece os servidores independentes do registro do Aleph com seleção explícita antes do primeiro envio, indicação de autenticação pendente e contagem. Iniciar sem seleção. Preservar os quatro arrays explícitos, rejeitar IDs inválidos, indisponíveis ou de plugins e congelar as definições privadas ao criar a conversa. No chat mostrar a seleção em modo de consulta. Para uma seleção diferente, iniciar outra conversa. Usar a tela compartilhada de MCP nas preferências para cadastro e autenticação, sem expor padrões de outros agentes.
9. Reutilizar o gateway local com rotas HTTP de loopback autenticadas e temporárias para os servidores selecionados, inclusive os stdio encapsulados. Enviar ao ACP as rotas e o token efêmero do gateway em headers privados no new e load. Impedir acesso às credenciais externas e à configuração global. Recriar rotas na retomada a partir do snapshot e invalidar na troca, exclusão, falha ou encerramento. Não registrar tokens em logs, histórico ou RPC. Bloquear o envio com seleção incompatível em vez de descartar servidores silenciosamente. Validar que o CLI respeita a seleção, não carrega MCP herdado e não deixa autorização reutilizável em arquivos. Falha de isolamento ou de integração MCP bloqueia a entrega. Não redirecionar inventários de Claude/Codex. Skills, plugins, hooks, slash commands e alteração de recursos em sessões existentes dependem de prova própria antes de serem habilitados. Não há Devin Cloud, importação de sessões do terminal ou acesso a pastas externas nesta proposta.

## Evidência e validação

### Protótipo

Abrir o [protótipo](../../design/devin/index.html) a partir do checkout. Os exemplos simulam um perfil preparado com os cinco plugins ativos. O foco é a navegação do Devin. Os demais itens da lateral servem como referência visual. A demonstração de gerenciamento MCP usa dois servidores fictícios e não executa o editor real. O controle “Simular CLI” e a troca de tema ficam fora do painel do produto. Recarregar reinicia os dados. Executar `node docs/design/devin/verify.cjs` para testar com Chromium e WebKit e acrescentar `--capture` para regenerar as seis prévias.

### CLI e validação da integração

No Devin CLI 3000.17.16, com HOME e XDG temporários, sem prompt nem uso da conta, initialize anunciou carregamento, imagens e MCP HTTP/SSE. session/new retornou mode e model. Mesmo com `--permission-mode normal`, o modo inicial era accept-edits. session/set_config_option aceitou ask. Uma sessão vazia não foi listada e session/load após fechar devolveu session_not_found. Repetindo com `cognition.ai/persistOnCreate` habilitado, session/load em um processo novo recuperou a sessão vazia com modo ask, mesmo com session/list vazio. Com HOME isolado, `devin auth status` devolveu saída 0 mesmo sem login. Isso não comprova retomada de uma sessão com mensagens, permissões reais, isolamento, login ou MCP. Os exemplos de modelo e respostas dos mockups são fictícios.

- Cobrir com Vitest os estados do plugin, ordem e navegação por teclado, RPC, isolamento, carregamento de sessões antigas e renderização de permissões. Usar um agente ACP falso via subprocesso com HOME e ALEPH_HOME temporários para streaming, erros, interrupção, rejeição, retomada, repetição de eventos, troca entre três agentes e falhas de processo. Rodar lint, typecheck, testes e builds das duas views.
- Conferir no macOS claro e escuro, com as cinco abas, pasta longa, login e perda da sessão. Validar MCP com servidores falsos A e B, selecionando apenas A. Testar seleção vazia, servidor herdado, expiração de rota, falha de autenticação e retomada após mudança do cadastro. Verificar que o perfil isolado não altera a configuração original. No CLI real verificar uma conversa com arquivo, permissão, tentativa de gravação fora da pasta rejeitada, parada e retomada após reiniciar. Exigir autorização antes de chamadas reais faturáveis. Só considerar equivalente o fluxo concluído com o agente real e com as fronteiras de isolamento comprovadas.
