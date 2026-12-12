# 08 — Plano de Testes e Critérios de Aceite

Cada critério de aceite (AC) liga-se a um requisito do PRD (FR/NFR). "Auto" = teste automatizado; "Manual" = no iPad real.

## 1. Estratégia

| Camada | Ferramenta | O que cobre |
|---|---|---|
| Unidade | Vitest | Regras do motor, saída em cascata, gelo, setas, desfazer, economia, baús, migrações |
| Propriedade/fuzz | Vitest ou script Node (`fuzz.ts`) | Solubilidade e determinismo do gerador |
| Integração | Vitest + jsdom | Estado do jogo, eventos, persistência (IndexedDB falso) |
| UI/fumaça | Playwright (WebKit; 820×1180, 1024×1366, paisagem) | Fluxos, layout, offline |
| PWA | Lighthouse + Playwright | Instalável, SW, offline |
| Manual | iPad real | Toque, áudio, ProMotion, safe areas, persistência |

## 2. Critérios de aceite

### 2.1 Núcleo e regras
| ID | Critério | Req. | Tipo |
|---|---|---|---|
| AC-01 | Bloco não atravessa parede, bloco ou borda; arrastos rápidos geram apenas passos unitários | FR-02 | Auto |
| AC-02 | Saída automática quando a largura cabe na porta da cor e a faixa está livre; cascata correta | FR-03 | Auto |
| AC-03 | Desfazer reverte jogada e saídas exatamente; sequência de 200 desfazer/refazer termina no estado inicial | FR-04 | Auto |
| AC-04 | Vitória quando não resta bloco; contagem de jogadas segue RC-08 | FR-05 | Auto |
| AC-05 | Cada mecânica P0 (parede, gelo porta, gelo bloco, seta, caixote, estrela) tem testes de regra e de integração | FR-20..24 | Auto |
| AC-06 | Poderes aplicam efeito correto e marcam a fase "com poderes" | FR-30..33 | Auto |

### 2.2 Gerador
| ID | Critério | Req. | Tipo |
|---|---|---|---|
| AC-GEN-01 | 10.000 sementes por faixa (1–10, 11–30, 31–60, 61–100, 101–200, 201+): 100% passam em `verify`; 0 exceções | FR-10, FR-11 | Auto |
| AC-GEN-02 | Determinismo: mesma entrada → mesmo JSON (hash); Node e WebKit batem | FR-10 | Auto |
| AC-GEN-03 | `generate` nunca lança; sementes extremas | FR-11 | Auto |
| AC-GEN-04 | Fases 1–2 impossíveis de perder | FR-15 | Auto |
| AC-GEN-05 | Densidade/variedade nos alvos de produção (≥ 15 blocos e preenchimento ≥ 0,5 nas fases ≥ 100) | FR-12 | Auto |
| AC-GEN-06 | Tempo de geração p95 no Worker: meta 400 ms em iPad real | NFR-05 | Manual |
| AC-GEN-07 | `immediateExits = 0` a partir da fase 3 | FR-12 | Auto |
| AC-GEN-08 | Mecânica só aparece depois de apresentada | FR-15 | Auto |
| AC-GEN-09 | Fase do Diário igual em dois aparelhos na mesma data | FR-41 | Auto |
| AC-GEN-10 | O app reverifica a fase antes de exibir; fase reprovada é regerada e contada | FR-11 | Auto |

Resultados já obtidos pelo protótipo (referência, não aceite final): 450/450 fases certificadas em 15 faixas de fase, com limites de densidade e tempo descritos em `04-spec-gerador-procedural.md` §7.

### 2.3 UX e iPad
Ver AC-UX-01 a AC-UX-10 em `05-spec-ux-ui-ipad.md` §10.

### 2.4 Celebração, áudio e baús
Ver AC-FX-01 a AC-FX-08 em `06-spec-celebracao-audio-vfx.md` §7, mais:

| ID | Critério | Req. | Tipo |
|---|---|---|---|
| AC-CH-01 | `rollChest` com semente fixa gera o mesmo conteúdo | FR-50, FR-51 | Auto |
| AC-CH-02 | Garantias de raridade (1 em 8, 1 em 25, 1 em 80) respeitadas em 100.000 sorteios simulados | FR-51 | Auto |
| AC-CH-03 | Vitória concede o baú correto por regra (Madeira, Prata, Ouro, Diário) | FR-50 | Auto |
| AC-CH-04 | Economia: nenhuma compra com saldo insuficiente; saldo nunca negativo | FR-31, FR-55 | Auto |
| AC-CH-05 | Baú não aberto permanece após fechar o app | FR-50 | Auto |

### 2.5 PWA, offline e dados
| ID | Critério | Req. | Tipo |
|---|---|---|---|
| AC-PWA-01 | Lighthouse PWA: instalável, SW ativo | FR-70 | Auto |
| AC-PWA-02 | Offline (Playwright): Home, fase, vitória e baú funcionam sem rede | FR-71, NFR-06 | Auto |
| AC-PWA-03 | iPad real: modo avião, matar app, reabrir; progresso intacto | FR-71, FR-72 | Manual |
| AC-PWA-04 | `dist/` sem URLs externas, sem `@google/genai`, sem chaves | NFR-06, NFR-10 | Auto |
| AC-PWA-05 | Exportar/importar restaura o estado idêntico | FR-73 | Auto |
| AC-PWA-06 | Atualização só é aplicada entre fases | FR-74 | Auto/Manual |
| AC-PWA-07 | Migração de esquema vN→vN+1 preserva o progresso | NFR-07 | Auto |
| AC-PWA-08 | Fechar o app no meio da fase: progresso de fases concluídas preservado | NFR-07 | Manual |

### 2.6 Desempenho
| ID | Critério | Req. | Tipo |
|---|---|---|---|
| AC-PERF-01 | Partida a frio offline < 1,5 s | NFR-03 | Manual (iPad real) |
| AC-PERF-02 | 60 fps estáveis em jogo; sem quadro > 25 ms durante o confete | NFR-01 | Manual |
| AC-PERF-03 | 100+ fps em iPad com ProMotion durante o jogo | NFR-01 | Manual |
| AC-PERF-04 | JS inicial ≤ 400 KB gzip (falha do build se > 600 KB) | NFR-04 | Auto |
| AC-PERF-05 | 100 fases seguidas sem aumento de memória > 30 MB | NFR-09 | Manual |
| AC-PERF-06 | Latência `pointerdown` → feedback < 50 ms | NFR-02 | Manual |

### 2.7 Privacidade
| ID | Critério | Req. | Tipo |
|---|---|---|---|
| AC-PRIV-01 | Zero requisições de rede em uso normal (inspeção de tráfego) | NFR-06, NFR-10 | Manual |
| AC-PRIV-02 | Nenhuma permissão solicitada | NFR-10 | Manual |
| AC-PRIV-03 | Nenhum anúncio, SDK de anúncios, *analytics* ou chamada a modelo de IA | PRD §4 | Auto (varredura de dependências) |

## 3. Casos de teste do motor (exemplos obrigatórios)

1. Bloco 1×1 vermelho na boca da porta vermelha sai imediatamente após `settle`.
2. Dominó de largura 2 não sai por porta de comprimento 1.
3. Bloco com seta H não se move verticalmente.
4. Gelo no bloco com N = 2: não move/sai até 2 saídas ocorrerem.
5. Cascata: saída A libera B, que libera C; ordem de saída determinística.
6. Desfazer após cascata devolve A, B e C.
7. Passo para fora do tabuleiro é rejeitado.
8. Sacudida: tentar mover bloco gelado não altera o estado.
9. Fase com porta de gelo N = 3: a porta só aceita saída após 3 saídas.
10. `verify` reprova uma testemunha com um passo ilegal e uma testemunha incompleta.

## 4. Lista de verificação manual no iPad (antes de dar como pronto)

- [ ] Instalou pela Tela de Início e abre sem barras do Safari
- [ ] Ocupa a tela toda em retrato e paisagem
- [ ] Funciona em Split View/Stage Manager sem cortes
- [ ] 30 fases seguidas sem fase impossível
- [ ] Todas as mecânicas P0 foram apresentadas pelo tutorial
- [ ] Vitória: som, confete na tela toda, estrelas, baú
- [ ] Som toca com interruptor de silêncio (ou documentado)
- [ ] Modo avião: abrir, jogar e fechar sem erro
- [ ] Exportar e importar progresso
- [ ] Sem zoom acidental e sem rolagem elástica
- [ ] Fluidez aceitável nos chefes (confete + fogos)
- [ ] Nenhum tráfego de rede

## 5. Critério de pronto (Definition of Done) da v1.0

Todos os AC P0 verdes; checklist manual completo; relatório do fuzz anexado ao repositório; backlog T1–T3 do gerador concluído.
