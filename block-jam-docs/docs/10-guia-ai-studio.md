# 10 — Guia de Uso no Google AI Studio (Build)

Como transformar estes documentos em um jogo funcionando. O modo Build do AI Studio gera apps web com um agente que gerencia vários arquivos; permite ver o código, baixar ZIP, sincronizar com GitHub (duas vias) e importar do GitHub ([documentação](https://ai.google.dev/gemini-api/docs/aistudio-build-mode)). Por padrão, o front-end é React e há um servidor Node; **precisamos de um app apenas de cliente, sem servidor e sem API Gemini**.

## 1. Fluxo recomendado

1. **Criar um repositório no GitHub** (privado, se quiser) com esta estrutura: `docs/`, `reference/` (apenas `engine.ts`, `fuzz.ts`, `package.json`; sem `node_modules`) e `prompts/`.
2. No AI Studio → Build → **importar do GitHub** esse repositório (ou, sem GitHub, anexar/colar os arquivos `.md` e o `engine.ts` na conversa).
3. Rodar os **prompts em ordem** (`prompts/00-master.md` primeiro, depois `01`…`07`). Um por vez; testar o resultado antes do próximo.
4. Quando algo estiver bom, **sincronizar com o GitHub** (ou baixar o ZIP) para ter versão e histórico.
5. Em uma máquina local: `npm install`, `npm run test`, `npm run fuzz`, `npm run build`; publicar `dist/` em hospedagem HTTPS estática.
6. No iPad: instalar pela Tela de Início e rodar o checklist de `08-plano-de-testes-e-aceite.md`.

## 2. Regras que você deve repetir ao agente

- App **estático e só de cliente**: remover `server.ts`/Express e qualquer chamada a API; **não importar `@google/genai`**; sem variáveis de ambiente.
- Sem anúncios, sem IA, sem rede, sem analytics.
- O motor de regras é **o código de `reference/engine.ts`** portado; não reescrever as regras nem o `verify`.
- Cada prompt termina com uma lista de verificação; peça ao agente para **executar a lista e relatar** o que não conseguiu fazer.
- Mudanças grandes, uma por vez; se o agente "reescreveu tudo", reverter e repetir com escopo menor.

## 3. Limites e suposições (a confirmar na prática)

| Assunto | Suposição |
|---|---|
| Service worker na pré-visualização | Provavelmente não funciona no iframe do AI Studio; testar PWA só no build hospedado (suposição, não confirmei em documentação) |
| Áudio | Pode exigir toque para liberar na pré-visualização; mesma lógica do iPad |
| Tamanho de contexto | O agente pode perder detalhes de documentos grandes; por isso há prompts faseados e `README` curto no topo |
| Dependências | Preferir poucas: `react`, `react-dom`, `vite`, `vite-plugin-pwa`, `idb`, `vitest`; nada de motor de jogo |
| Execução de testes | Vitest/Playwright rodam melhor localmente; o agente pode escrever os testes, você os executa |

## 4. Diagnóstico de problemas comuns

| Sintoma | Causa provável | Ação |
|---|---|---|
| App pede chave de API | Agente adicionou Gemini | Pedir remoção e rodar `check-offline` |
| Fases impossíveis | Regras reescritas fora do motor de referência | Restaurar `engine.ts` e `verify`; rodar o fuzz |
| Janelas com faixas brancas no iPad | `viewport-fit=cover` ausente ou altura errada | Doc 05 §2; testar `100vh`/`100dvh` |
| Sem som no iPad | `AudioContext` criado fora de gesto | Doc 06 §3.1 |
| Perda de progresso | Dados do Safari apagados | Instalar pela Tela de Início, exportar backup |
| Quadros lentos no confete | Partículas demais/alocação por quadro | Doc 06 §2 e doc 03 §5 |
| Geração lenta | Gerador na thread principal | Doc 03 §9 e doc 04 §8 |

## 5. O que entregar ao agente em cada etapa

| Etapa | Arquivos a anexar |
|---|---|
| 00 mestre | `01-PRD.md`, `03-spec-tecnica.md` (lista de regras gerais) |
| 01 motor | `02-GDD`, `reference/engine.ts` |
| 02 gerador | `04-spec-gerador-procedural.md`, `reference/engine.ts`, `reference/fuzz.ts` |
| 03 jogo/UI | `05-spec-ux-ui-ipad.md`, `03-spec-tecnica.md` |
| 04 emoção | `06-spec-celebracao-audio-vfx.md` |
| 05 meta | `02-GDD` §4, §7, §8 |
| 06 PWA | `07-spec-pwa-offline.md` |
| 07 revisão | `08-plano-de-testes-e-aceite.md` |
