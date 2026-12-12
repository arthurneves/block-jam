# 09 — Roadmap e Backlog

Ordem pensada para ter um jogo **jogável e bonito cedo** e só depois ampliar. Cada marco termina com algo que roda no iPad. Estimativas em "sessões" de trabalho com o AI Studio (uma sessão ≈ um prompt faseado com revisão).

## Marcos

| Marco | Nome | Entrega | Sessões |
|---|---|---|---|
| M0 | Fundação | Projeto Vite+React+TS, estrutura de pastas, motor portado de `reference/engine.ts`, testes do motor | 2 |
| M1 | Jogável | Canvas, arrasto, saída, desfazer/reiniciar, 20 fases geradas, HUD básico, layout tela cheia no iPad | 3 |
| M2 | Gerador de produção | Worker, pré-geração, cache, `verify` em runtime, tarefas T1–T3, fuzz de 10.000/faixa | 3 |
| M3 | Emoção | Celebração completa, confete em tela cheia, áudio sintetizado, estrelas, moedas | 2 |
| M4 | Recompensas | Baús (4 níveis), economia, poderes, loja, pity, Diário | 3 |
| M5 | PWA | Manifesto, SW, offline, persistência, backup, atualização controlada, hospedagem estática | 2 |
| M6 | Conteúdo | Mundos/temas, mecânicas P0 completas, tutorial, ajustes de equilíbrio | 3 |
| M7 | Modos e variações | Tempo, Perfeito, Caos, Zen (código de semente) | 3 |
| M8 | Coleção e polimento | Álbuns, cosméticos, conquistas, acessibilidade, otimização | 3 |
| M9 | Mecânicas P1/P2 | Camadas, combinado, chave, corda, bomba, portal... com fuzz próprio | contínuo |

Marcos mínimos para uso pessoal: **M0 → M5** (jogo completo com baús e PWA).

## Backlog priorizado

### P0 (v1.0)
- Portar motor, `verify`, solver e gerador de `reference/engine.ts`
- Arrasto passo a passo, saída automática, desfazer, reiniciar
- Canvas em 3 camadas, atlas, DPR ≤ 2, laço com delta time
- Tela cheia iPad (safe areas, rotação, Split View)
- Gerador em Worker + pré-geração + cache (T1–T3 do doc 04)
- Estrelas, par, dica (com plano B)
- Celebração, confete, áudio, baú, economia
- Poderes (martelo, aspirador, foguete, chave-mestra, dica)
- Aventura (mundos 1–5) e Diário
- PWA offline, persistência, backup JSON
- Acessibilidade básica (símbolos nas cores, movimento reduzido)

### P1 (v1.1)
- Tempo, Perfeito, Caos, Zen
- Mecânicas caixote/estrela/camadas/combinado/chave/corda/bomba
- Álbuns de coleção, conquistas, estatísticas
- Banco de sementes embarcado (T5), testemunha minimizada (T6), solver mais forte (T7)
- Mundos 6–10

### P2
- Música gerativa; conjuntos de som; estilos de confete extras
- Mecânicas de estado (alterna, cortina, cor mutável, portal, esteira, neblina)
- Formas de tabuleiro irregulares
- Tradução para inglês
- Modo "hard" (limite de jogadas) para quem quer desafio extra

## Riscos de cronograma
| Risco | Mitigação |
|---|---|
| Agente do AI Studio perde contexto em projetos longos | Prompts faseados; docs e `reference/` no repositório; revisar a cada marco |
| Geração lenta/baixa densidade | T1–T3 antes de M3; fuzz como portão |
| Diferenças do iPad real | Testar no iPad a cada marco (M1, M3, M5) |
| Escopo crescer | Congelar P0; novas ideias vão para o backlog |

## Definição de pronto por marco
Código compila; testes do marco passam; `check-offline` passa; instalado e testado no iPad; relatório curto no `CHANGELOG.md`.
