# Block Jam (título provisório): pacote de documentação

Jogo de quebra-cabeça de blocos deslizantes, PWA 100% offline para iPad, sem anúncios, sem IA, com baús de tesouro, celebração com som e confete em tela cheia e fases infinitas geradas com solubilidade verificada.

## Ordem de leitura
| # | Arquivo | Conteúdo |
|---|---|---|
| 00 | `docs/00-pesquisa-block-jam.md` | Pesquisa: etapas, evolução, obstáculos, poderes, meta-jogo, restrições de iPad/PWA |
| 01 | `docs/01-PRD.md` | Requisitos de produto (FR/NFR), metas, riscos |
| 02 | `docs/02-GDD-design-de-jogo.md` | Regras, mecânicas, poderes, modos, economia, baús, mundos |
| 03 | `docs/03-spec-tecnica.md` | Arquitetura, tipos, laço, entrada, persistência |
| 04 | `docs/04-spec-gerador-procedural.md` | Gerador, garantia de solubilidade, resultados do fuzz, backlog |
| 05 | `docs/05-spec-ux-ui-ipad.md` | Tela cheia, layouts, gestos, acessibilidade |
| 06 | `docs/06-spec-celebracao-audio-vfx.md` | Vitória, confete, áudio, baú |
| 07 | `docs/07-spec-pwa-offline.md` | Manifesto, service worker, offline, armazenamento |
| 08 | `docs/08-plano-de-testes-e-aceite.md` | Critérios de aceite e testes |
| 09 | `docs/09-roadmap-backlog.md` | Marcos e backlog |
| 10 | `docs/10-guia-ai-studio.md` | Como usar tudo isso no AI Studio |
| - | `prompts/00..07` | Prompts faseados para colar no AI Studio |
| - | `reference/` | Motor + gerador + fuzz validados (TypeScript) |

## Como usar
1. Suba esta pasta para um repositório GitHub (ou anexe os arquivos no AI Studio).
2. Cole `prompts/00-master.md` e depois os demais, um por vez, testando entre eles.
3. Publique `dist/` em HTTPS estático e instale no iPad pela Tela de Início.

## Premissas assumidas
- Nome "Block Jam" é provisório (termo genérico usado por vários jogos); arte, sons e nomes devem ser originais.
- A página da Play Store do link não lista fases nem poderes; a análise usa os líderes do gênero (Color Block Jam e similares).
- Stack: React + TypeScript + Vite + Canvas 2D, app só de cliente.
- A pré-visualização do AI Studio provavelmente não testa service worker; testar PWA no build hospedado.
- Fidelidade ao gênero: regras de saída, obstáculos e poderes foram adaptados e simplificados para garantir solubilidade; o catálogo completo está no doc 00.

## Estado do protótipo
Solubilidade: 450 de 450 fases amostradas passaram na reexecução da solução. Pendências abertas e honestas (densidade, velocidade, solver) estão em `docs/04` §7.2 e §8.
