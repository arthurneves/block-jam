# 03 — Spec Técnica

Stack-alvo para o Google AI Studio (modo Build): **React + TypeScript + Vite**, aplicativo **estático e só de cliente**, com o jogo em **Canvas 2D** puro. Sem servidor, sem chaves, sem `@google/genai`. O AI Studio gera apps React/Angular/Vue/Next e permite importar do GitHub e baixar ZIP ([documentação do modo Build](https://ai.google.dev/gemini-api/docs/aistudio-build-mode)); aqui fixamos React + Vite por ser o caminho mais comum e compatível com `vite-plugin-pwa`.

## 1. Princípios

1. **O motor de regras é TypeScript puro**, sem DOM, sem React, sem `Date`/`Math.random`. Roda igual no Worker, na thread principal e no Node (testes).
2. **O laço do jogo fica fora do React.** React só desenha menus, lojas e diálogos; o tabuleiro é Canvas.
3. **Zero alocação por quadro** no laço quente (pools de partículas, arrays reutilizados).
4. **Zero rede.** Nenhum `fetch` para fora do origin; CSP restritiva.
5. **Uma fonte da verdade** para regras: o mesmo `canMove/applyMove/settle` é usado no jogo, no gerador, no solver e no `verify`.

## 2. Estrutura de pastas

```
/
├─ index.html
├─ vite.config.ts            # vite-plugin-pwa (generateSW)
├─ public/
│  ├─ icons/ (192, 512, maskable-512, apple-touch-icon 180)
│  └─ splash/ (opcional: apple-touch-startup-image)
├─ src/
│  ├─ main.tsx               # monta o React, registra o SW
│  ├─ engine/                # PURO (testável em Node)
│  │  ├─ types.ts  rng.ts  shapes.ts  rules.ts  verify.ts
│  │  ├─ solver.ts  generator.ts  director.ts  mechanics/*.ts
│  ├─ worker/gen.worker.ts   # módulo Worker: generate + solve
│  ├─ game/                  # laço, entrada, render
│  │  ├─ GameLoop.ts  Input.ts  Renderer.ts  Atlas.ts
│  │  ├─ fx/ (Confetti.ts, Fireworks.ts, Shake.ts, Tween.ts, Pool.ts)
│  │  └─ audio/ (AudioEngine.ts, sfx.ts, music.ts)
│  ├─ meta/                  # economia, baús, coleção, diário
│  │  ├─ rewards.ts  chests.ts  economy.ts  collection.ts  daily.ts
│  ├─ store/                 # estado persistente
│  │  ├─ db.ts (IndexedDB)  save.ts  migrate.ts  backup.ts
│  ├─ ui/                    # React: Home, Mundos, Fase (HUD), Baú, Loja, Config
│  ├─ i18n/pt-BR.ts
│  └─ config/balance.json    # moedas, preços, chances
└─ tests/ (vitest + playwright)
```

## 3. Modelo de dados (TypeScript)

O arquivo `reference/engine.ts` é a implementação-base; os tipos abaixo são o contrato.

```ts
type Side = 0 | 1 | 2 | 3;            // N, L, S, O
interface Gate { side: Side; start: number; len: number; color: number;
                 ice: number; star?: boolean; lock?: number; flip?: number }
interface BlockDef { color: number; cells: [number, number][];
                     arrow: '' | 'H' | 'V'; ice: number;
                     hidden?: boolean; layers?: number[]; rope?: number;
                     fuse?: number; pair?: number }
interface Move { b: number; dx: number; dy: number }   // 1 passo unitário
interface Level {
  version: number; seed: number; index: number;
  w: number; h: number; walls: boolean[];
  gates: Gate[]; blocks: BlockDef[]; start: {x:number;y:number}[];
  witness: Move[];                       // certificado, sem poderes
  meta: { colors: number; scrambleSteps: number; immediateExits: number;
          attempts: number; fill: number; mechanics: string[]; par?: number;
          parIsEstimate?: boolean };
}
interface State { lv: Level; x: Int16Array; y: Int16Array; alive: Uint8Array;
                  occ: Int16Array; exits: number; nAlive: number }
```

Funções públicas do motor:

| Função | Contrato |
|---|---|
| `initState(lv)` | Cria o estado inicial |
| `canMove(s,b,dx,dy)` | Passo unitário legal (células livres, dentro do tabuleiro, respeitando seta e gelo) |
| `exitGateAt(...)`, `canExit(s,b)` | Índice da porta pela qual o bloco poderia sair agora, ou −1 |
| `applyMove(s,b,dx,dy)` | Aplica passo (assume `canMove`) |
| `settle(s)` | Executa saídas em cascata; devolve a lista de blocos que saíram, **na ordem** |
| `verify(lv)` | Reexecuta `lv.witness` do início e confirma tabuleiro vazio |
| `reachFrom(s,b)` | Células alcançáveis do bloco b mantendo os outros parados (BFS) |
| `solve(lv, budget)` | Macro-solver limitado (par e dica) |
| `generate(index, seed)` | Nunca lança; sempre verificado |

Regras de implementação do motor:
- **Ordem de `settle`**: determinística (índice do bloco crescente), repetida até não haver mudança; cada saída incrementa `exits` e pode liberar gelo/cadeados.
- **Passo unitário**: o motor só reconhece passos de 1 célula; a entrada do usuário se traduz em sequências de passos (§6).
- **Saída por varredura**: todas as células do bloco, na direção da porta, até a borda, precisam estar livres e dentro da faixa da porta.
- **Desfazer** guarda uma pilha de "jogadas": lista de passos do arrasto mais as saídas ocorridas, para reversão exata.

## 4. Estado do jogo e fluxo de telas

```
Boot → (primeira vez? tutorial) → Home
Home → Mundos → Fase → [Vitória → Baú → Próxima fase | Mundos]
Home → Diário | Modos | Coleção | Loja | Config
```

Máquina de estados da fase: `LOADING → READY → PLAYING ⇄ PAUSED → WON → REWARD → (NEXT)` com `LOST` apenas nos modos com relógio. Transições disparam eventos no *event bus* (§8) que o áudio, o FX e as estatísticas assinam.

## 5. Laço do jogo e renderização

- `requestAnimationFrame` com **delta time** (limitado a 50 ms por quadro), lógica em passo variável para animação e passo fixo de 1/120 s para física de partículas, para ficar igual em 60 e 120 Hz.
- **Três camadas de canvas** empilhadas:
  1. Fundo estático (tema do mundo, tabuleiro, portas) redesenhado só quando muda tamanho/tema.
  2. Tabuleiro dinâmico (blocos, animações de saída, seleção).
  3. FX em tela cheia (confete, fogos, brilho), com `pointer-events: none`.
- **Atlas de sprites**: cada cor × estilo de peça é pré-renderizada em um `OffscreenCanvas` (ou canvas oculto) com sombra/brilho; os blocos são `drawImage` de recortes.
- **DPR limitado a 2** (iPads têm até 2×; limitar economiza fill-rate); tamanho do canvas = `getBoundingClientRect() × DPR`.
- **Redesenho sujo**: só redesenha a camada 2 quando há movimento/animação ativa; fica ociosa (0 trabalho) com a fase parada.
- **Pools**: partículas (`Float32Array` com SoA), tweens e *sprites* de moedas reutilizados.
- Orçamento de quadro: ≤ 6 ms de CPU por quadro em jogo normal; ≤ 10 ms durante o confete. Se `dt > 20 ms` por 10 quadros, reduzir partículas em 25% (adaptativo) e remover sombras caras.

## 6. Entrada

- **Pointer Events** (`pointerdown/move/up/cancel`) com `setPointerCapture`; cobre dedo, mouse e Apple Pencil.
- CSS: `touch-action: none; user-select: none; -webkit-touch-callout: none; -webkit-tap-highlight-color: transparent; overscroll-behavior: none;`
- `gesturestart/gesturechange` e `dblclick` com `preventDefault()` para impedir zoom por pinça e duplo toque.
- Multi-toque: apenas o primeiro ponteiro ativo move blocos; um segundo toque é ignorado (evita arrastos fantasmas).
- Algoritmo de arrasto: ver GDD §2.1 (segue o alvo com até 3 passos por quadro, desliza por eixo livre, encaixa ao soltar). Cada passo vira um `Move` unitário no `canMove`.
- Zonas de toque: células e botões ≥ 44 pt; botões do HUD ficam a ≥ 16 pt da borda e dentro das áreas seguras.
- Preferência "mão dominante": mover a barra de poderes e os botões de vitória para o lado escolhido.

## 7. Layout e dimensionamento

Detalhes em `05-spec-ux-ui-ipad.md`. Fórmula central:

```
safe = áreas seguras (env(safe-area-inset-*))
hudTop = 56..72 pt;  hudBottom = 88..104 pt (poderes)
availW = vw - safe.left - safe.right - 2*margem
availH = vh - hudTop - hudBottom - safe.top - safe.bottom - 2*margem
cell   = clamp(floor(min(availW / W, availH / H)), 44, 96)  // em pontos CSS
```

O tabuleiro é centralizado; o plano de fundo e o FX ocupam a **viewport inteira**. Redimensionamento via `ResizeObserver` no contêiner raiz (cobre rotação, Split View e Stage Manager). Nunca dimensionar por modelo de aparelho.

## 8. Barramento de eventos

Eventos tipados (`BlockMoved`, `BlockExited{chain}`, `Combo{n}`, `LevelWon{stars,moves,par}`, `ChestEarned{tier}`, `PowerUsed`, `GateOpened`…) conectam motor → áudio, FX, HUD e economia sem acoplar módulos. Sem *listeners* anônimos que vazem; cada tela cancela as assinaturas ao sair.

## 9. Geração em Worker e cache

- `gen.worker.ts` (módulo Worker; `new Worker(new URL('./worker/gen.worker.ts', import.meta.url), { type: 'module' })`) recebe `{index, seed, mode, params}` e devolve `Level` + `par` quando disponível.
- Fila de pré-geração: ao entrar na fase N, gerar N+1, N+2, N+3 em segundo plano e gravar no IndexedDB (`levels` com chave `(seed, index, genVersion)`); limpar entradas antigas após um limite de 200.
- Se o Worker falhar ou a geração demorar > 3 s, usar uma fase do **banco de sementes** embarcado e, em último caso, `FALLBACK_LEVEL`. Mensagem ao jogador: nenhuma; o app só continua.
- `verify()` é executado de novo na thread que recebe a fase, antes de exibi-la.

## 10. Persistência

- **IndexedDB** (via biblioteca leve tipo `idb`, ou API nativa) com versionamento (`onupgradeneeded`) e função `migrate(vN → vN+1)`.
- Stores: `profile` (semente, configurações, moedas, estoques), `progress` (por fase: estrelas, melhor jogada, medalhas), `chests` (fila de baús, contadores de pity), `collection`, `daily` (resultados e sequência), `levels` (cache), `stats`.
- Escrita: gravar ao fim de cada fase, na abertura de baú, na compra e em `visibilitychange → hidden` (iOS pode encerrar o app sem aviso).
- `navigator.storage.persist()` solicitado após a 3ª fase concluída.
- **Backup**: exportar um `.json` (com `schemaVersion` e soma de verificação) pelo compartilhamento do iPadOS (`navigator.share` com arquivo quando suportado, ou download). Importar valida o esquema, mostra um resumo e pede confirmação antes de sobrescrever.
- Lembrete de backup a cada 7 dias de jogo; justificativa e riscos em `07-spec-pwa-offline.md`.

## 11. Economia e baús (código)

- `balance.json` guarda tabelas de recompensa e preços; o código não tem números mágicos.
- Sorteio de baús: PRNG do perfil `mulberry32(profileSeed ^ chestsOpened)`; contadores de pity persistidos; função pura `rollChest(tier, counters, rng) → {items, newCounters}` com testes unitários (distribuições e garantias).
- Fila de baús: ao vencer, `ChestEarned` entra na fila; o baú **abre na tela de vitória** (ritual em `06-spec-celebracao-audio-vfx.md`), e baús não abertos permanecem disponíveis na Home.

## 12. Segurança e privacidade

- CSP via `<meta http-equiv>`: `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'`.
- Sem `eval`, sem scripts remotos, sem fontes remotas, sem *analytics*.
- Nenhuma permissão do navegador é pedida (nem notificações, nem localização).
- O build deve falhar se encontrar `@google/genai`, `generativelanguage.googleapis.com`, `GEMINI_API_KEY` ou qualquer URL `http(s)://` externa em `dist/` (script `scripts/check-offline.mjs`).

## 13. Desempenho: orçamentos

| Métrica | Orçamento |
|---|---|
| JS inicial (gzip) | ≤ 400 KB (meta); falha de build se > 600 KB |
| Partida a frio offline | < 1,5 s |
| Quadro em jogo | ≤ 6 ms CPU; 60 fps mínimos; 120 fps quando disponível |
| Quadro no confete | ≤ 10 ms CPU |
| Memória | < 200 MB |
| Geração (Worker) | meta p95 ≤ 400 ms (ver doc 04) |

Técnicas: *code splitting* por tela (React `lazy`), sem bibliotecas grandes (nada de motores de jogo), fontes subconjuntadas, áudio sintetizado, ícones SVG/atlas, `will-change: transform` só onde necessário, nada de `box-shadow` animado no DOM.

## 14. Qualidade e ferramentas

- TypeScript `strict`; ESLint; Vitest para o motor, gerador, economia e migrações.
- Playwright com WebKit (viewports iPad 820 × 1180, 1024 × 1366 e paisagem) para fumaça de UI e modo offline (`context.setOffline(true)`).
- Lighthouse para a auditoria PWA.
- Perfilagem em iPad real: Web Inspector do Safari via Mac, ou medição própria com um painel de depuração (`?debug=1`) que mostra FPS, tempo de quadro, partículas e tempo de geração.

## 15. Decisões em aberto da arquitetura

1. Usar `OffscreenCanvas` em Worker para o FX? (não na v1; pode ajudar em iPads antigos, com suporte variável)
2. Biblioteca de IndexedDB: `idb` (pequena) versus API nativa. Padrão: `idb`.
3. Banco de sementes: gerar offline com o fuzz e embarcar como JSON (≈ 30 KB para 500 fases) após T5 do doc 04.
