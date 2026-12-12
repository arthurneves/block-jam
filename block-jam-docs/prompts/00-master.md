# Prompt 00 — Mestre (cole primeiro)

Você vai construir um jogo de quebra-cabeça chamado "Block Jam" (título provisório) como **PWA 100% offline para iPad**. Leia os documentos anexados (`docs/01-PRD.md`, `docs/02-GDD-design-de-jogo.md`, `docs/03-spec-tecnica.md`) antes de escrever código.

## Regras inegociáveis
1. Aplicativo **estático e só de cliente**: React + TypeScript + Vite. **Sem servidor** (remova `server.ts`/Express se existir). **Não importe `@google/genai`**, não use variáveis de ambiente, não chame nenhuma API externa.
2. **Sem anúncios, sem compras com dinheiro real, sem IA, sem contas, sem analytics, sem rede.** Nenhuma fonte, imagem ou script remoto: tudo embarcado.
3. O jogo roda em **Canvas 2D** (3 camadas: fundo, tabuleiro, FX). React apenas para menus e diálogos. O laço do jogo fica fora do React.
4. O motor de regras é TypeScript puro (sem DOM): use e porte `reference/engine.ts`. **Não reescreva as regras nem o `verify`.**
5. Alvo: **iPad**, usando **a tela toda** (`viewport-fit=cover`, áreas seguras só para o HUD), retrato e paisagem, Split View. Dimensionar por ResizeObserver, nunca por modelo de aparelho.
6. Idioma da interface: português do Brasil, textos em `src/i18n/pt-BR.ts`.
7. Performance: 60 fps (120 em ProMotion), sem alocação por quadro no laço quente, DPR ≤ 2.
8. Todos os números de economia ficam em `src/config/balance.json`.

## Entregue agora (somente a fundação)
- Estrutura de pastas do doc 03 §2.
- `index.html` com as metas do doc 07 §1 e a CSP do doc 03 §12.
- Tela inicial mínima (botão "Jogar") em React, tema escuro, fonte do sistema.
- `scripts/check-offline.mjs`: falha se `dist/` ou `src/` contiver `@google/genai`, `GEMINI_API_KEY` ou URLs `http(s)://` externas (exceto namespaces XML/SVG conhecidos).
- `package.json` com scripts `dev`, `build`, `test`, `check-offline`.

## Lista de verificação (execute e relate)
- [ ] Sem servidor e sem `@google/genai`
- [ ] `npm run build` funciona
- [ ] `check-offline` passa
- [ ] Página ocupa a viewport inteira, sem rolagem
Relate o que não conseguiu cumprir.
