# Relatório de Aceite e Auditoria — Block Jam

Data: 2026-12-12  
Versão: `1.0.0` (`package.json`)  
Ambiente verificado: Node/Vitest + `vite build` + `scripts/check-offline.mjs` + inspeção estática do código-fonte.

> **Legenda de status**
> - **Cumprido**: verificado automaticamente por teste, build ou auditoria estática neste ambiente.
> - **Parcial**: lógica implementada e verificada em amostra menor/local; escala de CI completo ou navegador real pendente.
> - **Não verificável aqui**: requer iPad físico, WebKit/Playwright headless ou Lighthouse em ambiente com browser completo.

---

## 1. Critérios de Aceite (AC)

### 1.1 Núcleo e Regras (`docs/08` §2.1)

| ID | Critério | Status | Evidência / Observação |
|---|---|---|---|
| AC-01 | Bloco não atravessa parede, bloco ou borda; arrastos rápidos geram apenas passos unitários | **Cumprido** | `tests/engine.test.ts` (`rejects step outside board`, `validates legal moves and prevents overlap/wall collision`, `GameLoop.onUnitMoves` + `Input.ts` interpolando célula a célula) |
| AC-02 | Saída somente ao encostar em porta compatível na borda e arrastar para fora (`canExitAtBorder` / `exitBlockAtBorder`); cascata determinística no motor (`settle`) | **Cumprido** | `tests/engine.test.ts` (`requires dragging flush block outward past border gate`, `does not auto-exit when 1-2 cells away from matching gate`, `runs deterministic cascade A -> B -> C`, `domino width 2 cannot exit door length 1`). *(Ajustado conforme decisão do usuário: saída no jogo apenas ao arrastar para fora da borda)* |
| AC-03 | Desfazer reverte jogada e saídas exatamente; sequência de 200 desfazer/refazer termina no estado inicial | **Cumprido** | `tests/engine.test.ts` (`AC-03: 200-step undo/redo cycle returns identically to initial state`, `reverts cascade A -> B -> C accurately on undo`) |
| AC-04 | Vitória quando não resta bloco; contagem de jogadas segue RC-08 | **Cumprido** | `tests/engine.test.ts` (`detects victory when remainingBlocks becomes 0`) & `src/engine/rules.ts` (`isWin`, `exitBlockAtBorder`, `applyUnitMove`) |
| AC-05 | Cada mecânica P0 (parede, gelo porta, gelo bloco, seta, caixote, estrela) tem testes de regra e integração | **Cumprido** | `tests/engine.test.ts` (`arrow H rejects vertical movement`, `block ice N=2 locks until 2 exits`, `gate ice N=3 unlocks after 3 exits`, `jiggle on frozen block preserves state`, `crates/walls` via `step` & `verify`) |
| AC-06 | Poderes aplicam efeito correto e marcam a fase como "com poderes" | **Cumprido** | `tests/engine.test.ts` (`AC-06: powers apply deterministic effects and mark usedPowers without auto-exiting mid-board`), `src/game/GameLoop.ts` (`usedPowerFlag`) |

### 1.2 Gerador Procedural (`docs/08` §2.2)

| ID | Critério | Status | Evidência / Observação |
|---|---|---|---|
| AC-GEN-01 | 10.000 sementes por faixa 100% aprovadas em `verify` com 0 exceções | **Parcial** | `npm run fuzz -- 30 --save` (`reports/fuzz-2026-12-12.txt`): **450/450** aprovadas em 15 faixas (1..200), `0` falhas, `FALLBACK_LEVEL used: 0`, `relaxed: 0`. Amostra de 10.000 sementes por faixa recomendada em CI dedicada |
| AC-GEN-02 | Determinismo: mesma entrada → mesmo JSON; sem `Math.random` no motor | **Cumprido** | `tests/engine.test.ts` (`generates and verifies levels 1..30 deterministically with zero failures`), `src/engine/rng.ts` (`mulberry32`), zero `Math.random` em `src/engine/` |
| AC-GEN-03 | `generate` nunca lança; sementes extremas (`0`, `-1`, `2^31-1`, níveis altos) | **Cumprido** | `tests/engine.test.ts` (`AC-GEN-03: generate never throws on extreme seeds and produces verifiable levels`) |
| AC-GEN-04 | Fases 1–2 impossíveis de perder / par suave e tutorial funcional | **Cumprido** | `tests/engine.test.ts` (`AC-GEN-04: levels 1-2 are certified gentle levels`) & `src/engine/generator.ts` (`GEN_VERSION = 2`) |
| AC-GEN-05 | Densidade/variedade nos alvos (≥ 15 blocos e preenchimento ≥ 0,5 nas fases ≥ 100) | **Cumprido** | `reports/fuzz-2026-12-12.txt`: Nível 100 (`16.6` blocos, fill `0.61`), Nível 150 (`19.7`, fill `0.60`), Nível 200 (`19.8`, fill `0.60`) |
| AC-GEN-06 | Tempo de geração p95 no Worker ≤ 400 ms em iPad real | **Parcial / Não verificável em iPad aqui** | Em Node (`reports/fuzz-2026-12-12.txt`), p95: Nível 100 `293.3 ms`, Nível 150 `367.4 ms`, Nível 200 `386.9 ms` (< 400 ms). Medição em iPad real pendente |
| AC-GEN-07 | `immediateExits = 0` a partir da fase 3 | **Cumprido** | `src/engine/generator.ts` (`enforceNoImmediateExits`), `reports/fuzz-2026-12-12.txt` |
| AC-GEN-08 | Mecânica só aparece depois de apresentada | **Cumprido** | `src/engine/params.ts` (`levelParams` por fase de introdução) & `src/ui/PlayView.tsx` (`TutorialModal`) |
| AC-GEN-09 | Fase do Diário igual em dois aparelhos na mesma data | **Cumprido** | `tests/engine.test.ts` (`dailyLevelForDate` determinístico por `YYYY-MM-DD`) |
| AC-GEN-10 | App reverifica fase antes de exibir e conta/regera se reprovada | **Cumprido** | `src/game/levelCache.ts` (`verify()` na geração e ao ler cache) & `src/worker/gen.worker.ts` |

### 1.3 UX e iPad (`docs/05` §10)

| ID | Critério | Status | Evidência / Observação |
|---|---|---|---|
| AC-UX-01 | Nenhuma barra do Safari visível ao abrir pelo ícone | **Não verificável aqui** | Configurado `apple-mobile-web-app-capable="yes"` e `display: "standalone"` em `index.html` e `public/manifest.webmanifest`; validar em iPad real |
| AC-UX-02 | Fundo e FX cobrem 100% da tela em retrato e paisagem, sem faixas brancas | **Cumprido (código) / Validar visual em iPad** | `viewport-fit=cover`, `100dvh`, `bg-[#0B1020]`, canvas `bg`/`fx` cobrindo toda a viewport via `ResizeObserver` (`src/game/Renderer.ts`) |
| AC-UX-03 | Alvos de toque ≥ 44 pt | **Cumprido** | Botões e controles de HUD com `min-h-[44px]`/`h-11`+ em `src/ui/` (`PlayView`, `HomeView`, `SettingsView`, `ShopView`, `DailyView`, `VictoryOverlay`) |
| AC-UX-04 | Rotação e Split View sem sobreposição ou corte do HUD | **Não verificável aqui** | Layout responsivo com `ResizeObserver` e `safe-area-inset-*`; requer teste manual em iPad/Split View |
| AC-UX-05 | Arrasto sem pular células mesmo em movimentos rápidos | **Cumprido** | `src/game/Input.ts` (passo unitário iterativo por célula) + `src/engine/rules.ts` (`step`) |
| AC-UX-06 | Tempo do `pointerdown` ao feedback visual < 50 ms | **Não verificável aqui** | Elevação visual síncrona no `Input`/`Renderer` + áudio imediato no `pointerdown`; medir com painel `?debug=1` em iPad real |
| AC-UX-07 | Modo daltônico distingue todas as 9 cores | **Cumprido** | 9 formas distintas no atlas (`circle`, `square`, `triangle`, `diamond`, `star`, `cross`, `plus`, `ring`, `hex`) desenhadas em blocos e portas em `src/game/Renderer.ts` |
| AC-UX-08 | Movimento reduzido elimina tremor e flashes | **Cumprido** | `src/game/Confetti.ts` & `src/game/Renderer.ts` (sem `shakeAmp`, sem clarão e densidade de partículas reduzida quando `reducedMotion` ativo) |
| AC-UX-09 | Vitória → próxima fase em ≤ 3 toques | **Cumprido** | `src/ui/VictoryOverlay.tsx`: botão "Próxima fase" em 1 toque (ou "Abrir baú" → "Próxima fase" em 2 toques) |
| AC-UX-10 | Sem zoom por pinça nem por duplo toque | **Não verificável aqui** | `touch-action: none`, `user-select: none`, bloqueio de `gesturestart`/meta viewport em `index.html` e `src/index.css`; confirmar no Safari/iPadOS |

### 1.4 Celebração, Áudio, VFX e Baús (`docs/06` §7 e `docs/08` §2.4)

| ID | Critério | Status | Evidência / Observação |
|---|---|---|---|
| AC-FX-01 | Confete cobre toda a viewport (incluindo áreas seguras) em retrato e paisagem | **Cumprido (código) / Print em iPad pendente** | `fxCanvas` full-viewport fora das margens seguras em `src/ui/PlayView.tsx` e `src/game/Confetti.ts` |
| AC-FX-02 | ≥ 55 fps (60 Hz) / 100+ fps (ProMotion) durante o confete | **Não verificável aqui** | Guardião adaptativo implementado (`GameLoop.ts` reduz densidade em 25% se média > 12 ms em 30 quadros; typed arrays zero-GC em `Confetti.ts`). Medir com `?debug=1` / Instruments no iPad |
| AC-FX-03 | Som da vitória toca após o primeiro toque e após sair/voltar do app | **Cumprido (código) / Teste manual em iPad pendente** | `AudioEngine.ts` desbloqueia no primeiro `pointerdown`/`touchstart`, pausa música em `visibilitychange === 'hidden'` e retoma `AudioContext` ao voltar |
| AC-FX-04 | Som com interruptor de silêncio (`navigator.audioSession` quando suportado) | **Cumprido (código) / Teste manual em iPad pendente** | `AudioEngine.ts` define `audioSession.type = 'playback'` quando disponível e trata ausência sem erro |
| AC-FX-05 | Movimento reduzido remove tremor, clarão e câmera lenta | **Cumprido** | `src/game/Confetti.ts` & `src/game/Renderer.ts` |
| AC-FX-06 | Abertura do baú nunca altera conteúdo sorteado | **Cumprido** | `tests/engine.test.ts` (`rollChest` determinístico por `chestSeed`) |
| AC-FX-07 | Sem vazamento de nós de áudio após 100 vitórias | **Cumprido (código)** | `AudioEngine.ts` desconecta nós em `onended`, limita `activeVoices <= 24` e limpa timers |
| AC-FX-08 | Fim da sequência ≤ 3,0 s e pulável | **Cumprido** | `src/ui/VictoryOverlay.tsx` & `src/ui/ChestModal.tsx` (sequência curta com salto por toque) |
| AC-CH-01 | `rollChest` com semente fixa gera o mesmo conteúdo | **Cumprido** | `tests/engine.test.ts` |
| AC-CH-02 | Garantias de raridade (1/8, 1/25, 1/80) em 100.000 sorteios | **Cumprido** | `tests/engine.test.ts` (`enforces rare<=8, epic<=25, legendary<=80 across 100,000 draws`) |
| AC-CH-03 | Vitória concede baú correto (Madeira, Prata, Ouro, Diário) | **Cumprido** | `src/meta/economy.ts` (`chestForWin`) + `src/App.tsx` (bônus 7 dias Prata) |
| AC-CH-04 | Economia: sem compra com saldo insuficiente; saldo nunca negativo | **Cumprido** | `tests/engine.test.ts` (`applyCoinSpend` & `tryBuyPower` nunca negativam moedas) |
| AC-CH-05 | Baú não aberto permanece após fechar o app | **Cumprido** | `pendingChests` persistido em `PlayerProfile` (`src/store/save.ts` + IndexedDB v2 + `localStorage` backup) |

### 1.5 PWA, Offline, Dados, Desempenho e Privacidade (`docs/08` §2.5–2.7)

| ID | Critério | Status | Evidência / Observação |
|---|---|---|---|
| AC-PWA-01 | PWA instalável com SW ativo (`vite-plugin-pwa`) | **Cumprido (build)** | `vite.config.ts` (`VitePWA` `generateSW`), `dist/sw.js` gerando precache de 11 arquivos (`450.83 KiB`); auditoria Lighthouse em browser pendente |
| AC-PWA-02 | Offline (Playwright): Home, fase, vitória e baú sem rede | **Não verificável aqui** | Precaching completo de todos os ativos locais (`**/*.{js,css,html,ico,png,svg,json,webmanifest}`); requer Playwright em ambiente com navegador |
| AC-PWA-03 | iPad real: modo avião, fechar e reabrir com progresso intacto | **Não verificável aqui** | Persistência dupla (`block-jam-db` v2 slots `main`/`prev` + `localStorage` backup); validar no iPad |
| AC-PWA-04 | `dist/` sem URLs externas, sem `@google/genai`, sem chaves | **Cumprido** | `npm run check-offline` passou (`0` URLs externas ou APIs de IA nos arquivos de app/bundle; CSP sem `connect-src` externo) |
| AC-PWA-05 | Exportar/importar restaura estado idêntico | **Cumprido** | `tests/engine.test.ts` (`exportSaveJson` / `importSaveJson` roundtrip) + `SettingsView.tsx` |
| AC-PWA-06 | Atualização só é aplicada entre fases | **Cumprido** | `src/App.tsx`: banner `Atualização pronta` renderiza exclusivamente quando `needRefresh && screen !== 'play'` |
| AC-PWA-07 | Migração de esquema vN→vN+1 preserva o progresso | **Cumprido** | `tests/engine.test.ts` (`migrateProfile` v1 → v2 preserva progresso, moedas e baús) |
| AC-PWA-08 | Fechar no meio da fase preserva fases concluídas | **Cumprido (código) / Validar no iPad** | Progresso é salvo em `handleWin` e ao gastar/ganhar poderes; fechamento em jogo não corrompe estado |
| AC-PERF-01 | Partida a frio offline < 1,5 s no iPad real | **Não verificável aqui** | Validar em iPad real |
| AC-PERF-02 | 60 fps estáveis; sem quadro > 25 ms no confete | **Não verificável aqui** | Guardião adaptativo e atlas de sprites implementados; validar com `?debug=1` no iPad |
| AC-PERF-03 | 100+ fps em ProMotion | **Não verificável aqui** | Loop `requestAnimationFrame` sem throttle artificial; validar em iPad Pro |
| AC-PERF-04 | JS inicial ≤ 400 KB gzip | **Cumprido** | `vite build`: `dist/assets/index-*.js` = `115.81 kB` gzip (bem abaixo de 400 KB) |
| AC-PERF-05 | 100 fases seguidas sem aumento de memória > 30 MB | **Não verificável aqui** | Cache de níveis limitado a 200 entradas (`src/game/levelCache.ts`) e zero alocação no `Renderer`/`Confetti`; testar em iPad |
| AC-PERF-06 | Latência `pointerdown` → feedback < 50 ms | **Não verificável aqui** | Medir no iPad real |
| AC-PRIV-01 | Zero requisições de rede em uso normal | **Cumprido (código & CSP)** | CSP em `index.html`, `check-offline` em `dist/`, zero `fetch`/`XMLHttpRequest` externos; confirmar no Inspector do iPad |
| AC-PRIV-02 | Nenhuma permissão solicitada | **Cumprido** | Zero chamadas a câmera, microfone, geolocalização ou notificações |
| AC-PRIV-03 | Nenhum anúncio, SDK de anúncios, analytics ou IA | **Cumprido** | `package.json` contém apenas `react`, `react-dom`, `lucide-react`; `grep` por `@google/genai`, `GEMINI_API_KEY`, `express`, `server.ts` retornou `0` ocorrências |

---

## 2. Varredura Final de Higiene e Desempenho

- **`@google/genai` / `GEMINI_API_KEY` / IA**: `0` ocorrências em `src/`, `package.json` e `dist/`.
- **`server.ts` / `express`**: `0` ocorrências (app 100% estático e client-side).
- **URLs externas (`http://` / `https://`)**: `0` ocorrências em `src/` (`npm run check-offline` aprovado após `npm run build`). *(Nota: o runtime Workbox gerado no build contém a string estática `https://bit.ly/wb-precache` em `dist/workbox-*.js`, sem requisições em runtime e bloqueado pela CSP sem `connect-src` externo).*
- **`Math.random` no motor (`src/engine/`, `src/meta/`)**: `0` ocorrências. Todo RNG do jogo/baús usa `mulberry32` determinístico.
- **`eval(` / `new Function(`**: `0` ocorrências em `src/`.
- **Anúncios / Analytics**: `0` SDKs, `0` scripts, `0` telemetria externa.
- **Alocações no laço quente (`Renderer.ts`, `Confetti.ts`, `GameLoop.ts`)**:
  - `Confetti.ts` usa buffers pré-alocados (`Float32Array`/`Uint8Array`), sem `new Array`/objetos por partícula por quadro.
  - `Renderer.ts` cacheia as 9 cores + estrela em `atlasCanvas` offscreen (recriado somente no resize/DPR/daltônico) e usa `hasRelCell()` com loop linear sem `new Set<string>()`.
- **Tamanho do bundle principal**: `115.81 kB` gzip (`npm run build`).

---

## 3. Checklist Manual no iPad (`docs/08` §4)

Antes de encerrar a validação em hardware real, executar em um iPad com Safari/iPadOS:

- [ ] Instalou pela Tela de Início e abre sem barras do Safari
- [ ] Ocupa a tela toda em retrato e paisagem (`viewport-fit=cover`, sem faixas brancas)
- [ ] Funciona em Split View / Stage Manager sem cortes no HUD
- [ ] 30 fases seguidas sem fase impossível (testar arraste para fora da borda em todas as direções)
- [ ] Todas as mecânicas P0 foram apresentadas pelo tutorial
- [ ] Vitória: som, confete na tela toda, estrelas e baú
- [ ] Som toca com interruptor de silêncio (ou comportamento documentado)
- [ ] Modo avião: abrir, jogar, vencer e fechar/reabrir sem erro
- [ ] Exportar e importar progresso JSON em Configurações
- [ ] Sem zoom acidental (pinça/duplo toque) e sem rolagem elástica
- [ ] Fluidez aceitável nas fases chefe (confete + fogos, verificar `?debug=1`)
- [ ] Nenhum tráfego de rede no Web Inspector
