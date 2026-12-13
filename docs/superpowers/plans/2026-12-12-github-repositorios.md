# GitHub no Aleph — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Buscar, inspecionar e clonar repositórios da conta ativa e abrir projetos locais no VS Code.

**Architecture:** O Bun resolve credenciais, consulta o GitHub e valida referências opacas a projetos e pastas. A paleta monta uma superfície de repositórios com escopos e prévia lateral, mantendo os tipos antigos separados.

**Tech Stack:** Bun, Electrobun 2, React 19, Git, gh, Vitest.

**Spec:** [Prévia lateral](../specs/2026-12-12-github-repositorios-design.md)

## Global Constraints

- github.com e Visual Studio Code estável no macOS. Rótulos em pt-BR.
- Não expor credenciais, executar comandos livres ou sobrescrever destinos.
- Usar o proxy do Aleph e manter os filtros e atalhos existentes.

## Review Focus

- Troca de conta descarta respostas anteriores e cancela o clone autenticado.
- Coleção sem resultados na primeira página ainda admite busca nas próximas.
- Pasta com espaços ou link simbólico não pode desviar o clone.
- Teclas rápidas não podem abrir o resultado anterior.
- A volta do seletor nativo deve preservar o foco, a consulta e o destino selecionado.

---

### 1. Conta

- [x] Testar em `src/bun/github/connection.test.ts` com CLI, Chaves e rede simulados. Verificar troca de conta e token, expiração, desconexão e modo público.
- [x] Implementar `connection.ts` com `connectionStatus`, `getConnection` e `changeConnection`, retomada segura e invalidação por geração.
- [x] Rodar `bun run test src/bun/github/connection.test.ts` e revisar o resultado.

### 2. Coleções

- [x] Escrever `src/bun/github/catalog.test.ts` cobrindo paginação, primeira página vazia, isolamento e falhas de prévia.
- [x] Implementar `src/bun/github/catalog.ts` com `searchCatalog`, `catalogChoices` e `catalogPreview` para REST e GraphQL paginados.
- [x] Rodar `bun run test src/bun/github/catalog.test.ts` e conferir os campos.

### 3. Projetos locais

- [x] Escrever `src/bun/github/projects.test.ts` com Git descartável para origem, pasta ocupada, espaços, links, cancelamento e troca de conexão.
- [x] Implementar `src/bun/github/projects.ts` com vínculos, seleção de destino, confirmação e operação cancelável, registro privado e abertura validada.
- [x] Rodar `bun run test src/bun/github/projects.test.ts` e verificar que não há alterações fora dos diretórios temporários.

### 4. Integração e paleta

- [x] Definir tipos e assinaturas em `src/shared/github-rpc.ts` e `src/bun/github/contracts.ts` antes de dividir os módulos. Usar o contrato nas três declarações de RPC.
- [x] Testar em `src/mainview/components/github-repositories.test.tsx` o uso do teclado, respostas obsoletas e confirmação do seletor.
- [x] Integrar em `src/bun/github/service.ts`, `src/bun/rpc.ts` e `src/bun/index.ts` com identificadores opacos, invalidação e encerramento.
- [x] Montar `src/mainview/components/github-repositories.tsx` em `src/mainview/App.tsx`, isolando os demais tipos. Renderizar duas colunas em 760 × 500 px, ações e progresso.
- [x] Atualizar os dois READMEs. Executar `bun run typecheck`, Biome, `bun run test` e `bun run build:vite`. Revisar alterações e verificar a interface antes da entrega.
