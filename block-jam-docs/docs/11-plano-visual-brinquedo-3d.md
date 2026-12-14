# 11 — Plano visual: estilo "brinquedo 3D"

Status: decisões fechadas em 14/12/2026 (seção 9). Fase 0: galeria de debug entregue (`?gallery=1`) e linha de base do retrato registrada (seção 3.1); falta a paisagem.

## 1. Objetivo

Deixar o visual do jogo no nível da imagem de referência: peças 3D que lembram blocos de montar, tabuleiro com moldura e encaixes, gelo que esconde a cor da peça, obstáculos fixos bem definidos e padrões de obstáculos na geração das fases. Sem perder o que o projeto já garante:

- Canvas 2D, PWA 100% offline, sem fontes nem imagens externas (doc 05 §6).
- Desempenho: orçamento de 12 ms por quadro (guarda do `GameLoop`) e `dpr` no máximo 2.
- Movimento reduzido (sem tremor nem flashes).
- Solubilidade das fases (RC-11).

Originalidade: a referência é de outro jogo. Ela serve de direção de estilo (materiais, proporções, hierarquia). Arte, ícones, fontes, textos e nomes continuam originais, como já diz o README (premissas) e o doc 00.

### 1.1 Fora de escopo desta rodada

- Banner de título, HUD (nível, cronômetro, moedas) e botão de engrenagem: tratar junto com "Timer por fase" do To-do.
- Barra de poderes e seus ícones: é outro item do To-do (Poderes).
- Acessibilidade visual, como daltonismo: revisar depois do novo visual. O modo daltônico que existe hoje continua funcionando, sem trabalho novo (a única mudança é vir desligado por padrão).
- Celular: o alvo é o iPad.

## 2. Requisitos (da referência)

| ID | Requisito | Origem |
|---|---|---|
| R-01 | Estilo 3D cartoon brilhante: peças que lembram blocos de montar, com pinos redondos, cantos arredondados, sombras suaves e cores saturadas | imagem.estilo_visual |
| R-02 | Fundo em degradê roxo-azulado, mais claro no centro e nas laterais; pode ter outros tons conforme o Mundo | fundo |
| R-03 | Moldura do tabuleiro cinza-escura e arredondada, com cantos reforçados e encaixes nos lados | tabuleiro.moldura |
| R-04 | Piso cinza médio em quadrados com linhas finas; pode ter outros tons conforme o Mundo | tabuleiro.piso |
| R-05 | Obstáculos fixos: quadrados de pedra cinza-escuros com sombra interna, imóveis | tabuleiro.obstaculos_fixos |
| R-06 | A construção da fase deve considerar padrões de obstáculos fixos (por exemplo, duas colunas simétricas com 4 quadrados no alto e 3 mais abaixo) e outros | tabuleiro.obstaculos_fixos.distribuicao |
| R-07 | Portas de saída: faixas coloridas encaixadas na moldura; a cor da porta é a cor das peças que saem por ela | tabuleiro.portoes_de_saida |
| R-08 | Gelo: peça azul-clara translúcida, com rachaduras e número branco. O gelo oculta de propósito a cor real da peça (decisão Q2) | tabuleiro.blocos_de_gelo |
| R-09 | Barra de poderes (botões amarelos, selo vermelho, ícones). Fora de escopo nesta rodada; ver 1.1 | barra_de_poderes |
| R-10 | Paleta: 9 cores de peça (verde, amarelo, rosa, roxo, azul, laranja, verde-água, vermelho e azul-claro do gelo); interface em roxo, branco, verde, dourado, amarelo e cinza-escuro | paleta_de_cores |
| R-11 | Acabamento: pinos em relevo em todas as peças, brilho especular suave nas bordas, sombras leves no piso, gelo fosco com rachaduras finas e número em fonte branca arredondada | texturas_e_acabamento |

## 3. Ponto de partida (estado atual do código)

| Área | Hoje | Onde |
|---|---|---|
| Renderização | Canvas 2D em 3 camadas (fundo, tabuleiro, FX). O fundo só é redesenhado quando fica sujo; o tabuleiro, quando algo muda | `src/game/Renderer.ts` |
| Peças | Atlas pré-renderizado por (estilo, célula, dpr) com 9 cores e curinga. 6 estilos: wood, jelly, neon, crystal, pixel, gold; padrão wood. Sombra por peça com `shadowBlur`. Os estilos são cosméticos vendidos na loja | `Renderer.ts`, `palette.ts`, `ShopView.tsx` |
| Estilo no perfil | `settings.blockStyle` e `unlockedCosmetics.blockStyle`; preço em `balance.cosmeticPrices.blockStyle`; o tipo `BlockStyleId` vem de `palette.ts`; os baús também podem entregar estilos (`App.tsx`, `meta/chests.ts`). As Configurações não têm seletor de estilo | `save.ts`, `App.tsx`, `ShopView.tsx` |
| Salvamento | `CURRENT_SCHEMA_VERSION = 2`; `migrateProfile` preserva o progresso | `src/store/save.ts` |
| Daltonismo | `colorblind: true` por padrão: hoje todas as peças e portas mostram símbolo | `save.ts`, `Renderer.ts` |
| Cores | `BLOCK_COLORS`: fill, light, dark, glow e símbolo por cor. Paleta chapada, estilo de interface | `palette.ts` |
| Mundos | 10 mundos de 25 fases com bgTop, bgBottom, boardBg, boardFrame, gridLine, wallColor e accent. Todos escuros | `palette.ts` (`WORLDS`) |
| Paredes | `Level.walls` (boolean por célula), desenhadas como quadrado arredondado com um X | `Renderer.renderBackground` |
| Padrões de parede | `open`, `corners`, `l-shape`, `u-shape`, `pillar`; em `open`, paredes aleatórias. Escolha por `index % pool` | `src/engine/layouts.ts` |
| Portas | Retângulo arredondado com brilho; símbolo só no modo daltônico; porta com gelo mostra o número com o floco | `Renderer.drawGate` |
| Gelo de peça | `BlockDef.ice`; contador restante = `ice − saídas`. Hoje o gelo é uma camada azul translúcida (55%) sobre a cor real da peça, mais um contorno claro e um selo escuro com o floco e o número: a cor aparece por baixo | `Renderer.drawPolyomino` |
| Gerador | O gerador denso (nível ≥ 3) chama `buildLayoutWalls` antes de colocar as peças; `placeGates` não usa bocas sobre paredes. Níveis 1–2 e o plano B usam `generator.ts` | `dense.ts`, `generate.ts` |
| Telemetria | `?debug=1` mostra FPS e CPU por quadro no jogo; `?gallery=1` abre a galeria de debug (F0) | `PlayView.tsx`, `GalleryView.tsx` |
| HUD e poderes | Componentes React; fora de escopo desta rodada | `src/ui/PlayView.tsx` |

Ainda não lidos: `generator.ts` (gerador antigo), `meta/chests.ts` (baús que sorteiam estilos de peça) e `balance.json`.

### 3.1 Linha de base (iPad, Chrome, 14/12/2026)

Galeria (`?gallery=1`), mundo 1, retrato, movimento reduzido ligado e símbolos desligados:

| Cenário | FPS | CPU por quadro |
|---|---|---|
| Parada (só redesenha quando algo muda) | 54 | 0,07 ms |
| Estresse (fundo e tabuleiro redesenhados a cada quadro) | 32 | 0,75 ms |

Leitura: o custo de JavaScript do pior caso é baixo (0,75 ms, contra o orçamento de 12 ms), mas o FPS cai para 32, cerca de 31 ms por quadro. O limite do pior caso é rasterizar e compor as 3 canvases de tela cheia (dpr 2), não o JavaScript. Consequência para o novo visual: o fundo continua estático (redesenhado só no `resize` ou quando muda), com gradientes e blocos desfocados pré-renderizados, e o tabuleiro redesenha só o que muda. A meta passa a ser não piorar o FPS do estresse (32) e manter a CPU em até 12 ms.

Observações do visual atual (capturas da galeria):

- O gelo vaza a cor: a peça turquesa com gelo 15 aparece turquesa; a âmbar com gelo 5 e a dourada com gelo 3 aparecem bege. Confirma R-08.
- Paredes com X; portas sem seta; porta de gelo como tira azul-clara com o floco e o número.
- Peças com seta mostram um ícone de seta em um círculo escuro.

Paisagem (captura de uma fase com `IMG_0063`): o tabuleiro aparece centrado numa área de cerca de 1080 px dentro de uma janela de 1440 px, com uma faixa mais escura à direita, e sem HUD visível. Pode ser relayout incompleto depois de girar o iPad ou uma captura de outra tela; a verificar.

## 4. Direção de arte

### 4.1 Peça "tijolinho" (R-01, R-11)

Novo estilo de peça, `brick`, que é o único estilo do jogo (decisão Q1). Saem `wood`, `jelly`, `neon`, `crystal`, `pixel` e `gold`, junto com a venda de estilos de peça na loja, os campos `blockStyle` do perfil e do balanceamento, o tipo `BlockStyleId` e os estilos de peça que os baús podem sortear.

Camadas, de baixo para cima:

1. Sombra projetada no piso: cópia da forma da peça em preto com ~28% de opacidade, deslocada cerca de 0,06 célula para baixo. Sem `shadowBlur` por peça (custa caro no iPad).
2. Corpo: gradiente vertical claro → cor → escuro, com cantos arredondados.
3. Bisel: linha clara de ~1,5 px em cima e à esquerda, linha escura embaixo e à direita, dentro da forma.
4. Pinos: um por célula. Elipse de sombra, lateral do cilindro e topo com gradiente radial e brilho especular.

O símbolo do modo daltônico continua sendo desenhado como hoje quando a opção está ligada (agora desligada por padrão); a posição final no pino fica para a revisão de acessibilidade.

Implementação: corpo e pino pré-renderizados no atlas por cor e por tamanho de célula; a forma conectada usa `traceConnectedPath` e `fillConnectedCells`, que já existem; o bisel usa `strokeConnectedCells`; os pinos são um `drawImage` por célula.

### 4.2 Paleta 3D (R-10)

Cada cor passa a ter quatro tons (light, fill, dark e rim), com mais saturação que a paleta atual. A paleta de interface (roxo, branco, verde, dourado, amarelo, cinza-escuro) vira tokens reutilizáveis. As cores de peça evitam o azul-claro do gelo, para que uma peça comum nunca se pareça com uma peça congelada.

### 4.3 Mundos como temas (R-02, R-04)

`WorldDef` ganha novos campos: centro e borda do degradê de fundo, decoração de fundo (blocos desfocados), tom e linha do piso, tom da moldura, cor e profundidade das paredes, encaixe das portas e `accent`. O Mundo 1 usa o roxo-azulado da referência. Os outros 9 mantêm o nome e a identidade, numa versão mais clara e saturada. A proposta de paleta de cada mundo sai na Fase 1, para aprovação (decisão Q7).

### 4.4 Cenário (R-02 a R-05, R-07)

- Fundo: degradê radial, mais claro no centro e nas laterais, com blocos desfocados pré-renderizados no `resize` e estáticos (sem animação por padrão, para poupar bateria).
- Moldura: cinza-escura arredondada, com placas nos cantos e rasgos de encaixe onde ficam as portas.
- Piso: quadrados com linha fina, cor por mundo, sombra interna junto da moldura.
- Obstáculo fixo: pedra encaixada, ou seja, quadrado rebaixado com sombra interna (bisel invertido), no lugar do quadrado com X de hoje.
- Portas: faixa colorida brilhante dentro do encaixe, com seta (chevron) apontando para fora.

### 4.5 Gelo que oculta a cor (R-08)

Decisão Q2: o gelo esconde a cor real da peça de propósito. Hoje a cor aparece por baixo da camada azul; no novo visual a peça congelada tem sempre a mesma aparência, qualquer que seja a cor:

- Corpo azul-claro translúcido e fosco, com cristais e rachaduras finas e pinos foscos.
- Selo branco arredondado com o número restante no centro.
- A cada saída, as rachaduras crescem; quando o número chega a zero o gelo estilhaça e revela a cor, em uma animação curta. Com movimento reduzido, troca por fade.
- A cor não pode vazar por contorno, pino, brilho ou símbolo. Com o modo daltônico ligado, o símbolo não aparece em peças congeladas (detalhe a rever na acessibilidade).
- Porta de gelo: tampa de gelo sobre a faixa, com número, escondendo a cor da porta até abrir (como hoje).

### 4.6 Tipografia numérica (R-11)

Números do gelo e selos em fonte arredondada de licença OFL (por exemplo, Fredoka ou Baloo 2), embarcada localmente em woff2 com subconjunto de caracteres (decisão Q8). Nenhuma requisição externa.

## 5. Padrões de obstáculos fixos na geração (R-06)

Hoje `layouts.ts` tem 5 tipos (silhuetas de cantos, L, U e pilar, mais paredes aleatórias em `open`), escolhidos por `index % pool`. Meta: um catálogo de padrões simétricos que o gerador considera ao montar a fase.

Catálogo inicial (a refinar na Fase 5):

- Colunas pareadas (a da referência: duas colunas simétricas, 4 quadrados no alto e 3 mais abaixo, com um vão).
- Pilares pareados, xadrez esparso, ilhas 2×2, moldura interna, cruz, diagonais espelhadas, dentes laterais e corredor central.

Cada padrão é uma função `(w, h, rng, variação) → walls` com: modo de simetria (nenhuma, espelho horizontal, espelho vertical, 180°), tamanho mínimo de tabuleiro, densidade máxima e um nome para estatística.

Regras de validade (contrato com o gerador):

- As portas se adaptam às paredes: `placeGates` não usa bocas sobre paredes. O padrão precisa deixar bocas livres suficientes em cada lado (uma porta por cor, de 1 a 4 células).
- As células livres continuam conexas (sem ilhas fechadas).
- Espaço suficiente para as formas escolhidas.
- Densidade dentro do limite do mundo e compatível com o alvo de preenchimento do gerador v4 (calculado sobre as células livres).

Seleção: por mundo (peso por padrão), por faixa de fase e por semente (determinística). Poucos padrões e mais simples nas fases iniciais; mais variedade e complexidade adiante. O padrão usado vai para o log de teste.

Impacto (decisão Q3): vale para todas as fases. Versionar (`genVersion`), regenerar `public/levels/*.json`, ajustar os testes (`prebuilt-levels`, `generator-v4*`, `tactics-report`) e zerar progresso, com migração de armazenamento por versão. O reset zera progresso e estrelas, mundos liberados, diário (dias feitos, sequência e última data) e sequência de vitórias; mantém moedas, poderes, coleção, baús e configurações.

Validação: fuzz de solubilidade (como no doc 04), testes de propriedade (bocas livres suficientes, conectividade, simetria quando declarada), relatório de distribuição de padrões por mundo e uma tela de pré-visualização.

## 6. Fases de implementação

Tamanho: P (pequeno), M (médio), G (grande). Cada fase em uma branch e um PR próprios.

| Fase | Tam. | Entrega | Pronto quando |
|---|---|---|---|
| F0 Descoberta e linha de base | P | Leitura do código (feita). Galeria de debug em `?gallery=1`: tabuleiro de teste com as 9 cores, formas, setas, gelo, colunas de paredes e portas, seletor dos 10 mundos e modo estresse com FPS e CPU por quadro (feita). Linha de base do retrato (feita, seção 3.1). Pendentes, com o Arthur: galeria em paisagem com o modo estresse, uma fase real com gelo, setas e paredes com `?debug=1` (retrato e paisagem) e a conferência do relayout na paisagem | Números e capturas da linha de base registrados neste doc |
| F1 Tokens de tema e paleta | M | `WorldDef` ampliado; nova `BLOCK_COLORS` com 4 tons; paleta clara e saturada dos 10 mundos para aprovação; tokens de interface | Galeria mostra as 9 cores e os 10 mundos; paleta aprovada |
| F2 Peça tijolinho | G | Estilo `brick` (corpo, bisel, pinos, sombra sem `shadowBlur`); atlas novo. Remoções: estilos antigos no `Renderer`, `BLOCK_STYLES` e os cartões de peças na loja, `blockStyle` no perfil e em `balance.json`, tipo `BlockStyleId`, estilos de peça nos baús. Salvamento passa para o esquema 3 (remove `blockStyle`, sem zerar progresso). `colorblind` passa a vir desligado. GDD §1 atualizado | AC-VIS-01 e AC-VIS-05 |
| F3 Cenário | M | Fundo com degradê e blocos desfocados; moldura com cantos e encaixes; piso por mundo; pedra encaixada; portas com seta | AC-VIS-02 e AC-VIS-04 |
| F4 Gelo que oculta a cor | M | Aparência única de gelo, selo numérico, rachaduras que crescem, estilhaços que revelam a cor; tampa de gelo nas portas; aparência distinta do Caixote | AC-VIS-03 |
| F5 Padrões de obstáculos | G | Catálogo, seleção por mundo e faixa, validações, novo `genVersion`, fases regeneradas, salvamento no esquema 4 com o reset descrito na seção 5, testes e fuzz, pré-visualização. Ler `generator.ts` (níveis 1–2) | AC-VIS-07 |
| F6 Polimento e desempenho | P | Ajustes finos, teste no iPad, capturas "depois", atualização dos docs 02 (§1 e §6.3) e 05 (§6) | Todos os AC-VIS aprovados |

Ordem: F0 → F1 → F2 → F3 → F4 → F6. A F5 depende só da F0 e pode correr em paralelo, mas só entra no jogo quando as fases forem regeneradas.

## 7. Critérios de aceite visuais

| ID | Critério | Como medir |
|---|---|---|
| AC-VIS-01 | Toda célula de peça tem pino, bisel e sombra, legíveis com célula de 44 e de 92 px | Galeria + captura |
| AC-VIS-02 | Os 10 mundos têm fundo, piso, moldura e parede coerentes; o Mundo 1 é roxo-azulado | Galeria + revisão do Arthur |
| AC-VIS-03 | A peça congelada tem a mesma aparência em todas as cores (a cor não vaza); o número é legível; ao derreter a cor é revelada com animação | Galeria + captura |
| AC-VIS-04 | Seta e cor da porta visíveis; porta de gelo esconde a cor até abrir | Captura |
| AC-VIS-05 | No modo estresse da galeria, no iPad, o FPS não fica abaixo da linha de base (32) e a CPU por quadro fica em até 12 ms; sem queda de FPS durante o arrasto (`?debug=1`) | Galeria + painel de depuração |
| AC-VIS-06 | Movimento reduzido elimina tremor, flashes e estilhaços (usa fade) | Inspeção |
| AC-VIS-07 | 100% das fases amostradas solúveis; bocas livres suficientes; simetria conforme declarada | Fuzz + testes de propriedade |
| AC-VIS-08 | Nenhuma requisição externa (fontes, imagens) | Aba de rede |
| AC-VIS-09 | Capturas "antes" e "depois" aprovadas pelo Arthur em cada fase | Revisão manual |

## 8. Riscos

| Risco | Mitigação |
|---|---|
| Desempenho no iPad: o pior caso é limitado por rasterização e composição das canvases (32 FPS no estresse), não por JavaScript | Fundo estático e pré-renderizado, atlas, sombra por cópia deslocada, redesenhar só o que muda; medir na F2 e na F6 com o modo estresse |
| Legibilidade: pino, bisel e gelo na mesma peça | Galeria na F0/F1 e revisão antes de fechar a F4 |
| Peça comum parecida com peça congelada (cores claras de azul e ciano) | Cores de peça longe do azul-claro do gelo; o gelo tem textura, rachaduras e selo numérico |
| Gelo e Caixote (ME-05) passam a esconder a cor; podem parecer a mesma coisa | Aparências bem distintas (gelo translúcido azul-claro; caixote opaco); definir na F4 |
| Regenerar todas as fases zera progresso e estrelas | Aceito (Q3); migração por versão de armazenamento para não quebrar dados antigos |
| Remover os estilos de peça faz perder moedas já gastas neles | Aceito: o reset da F5 já recomeça o progresso |
| Copiar demais da referência | Usar só como direção de estilo; arte, ícones, fonte e textos originais |
| Escopo grande | PRs por fase |

## 9. Decisões (14/12/2026)

| ID | Decisão |
|---|---|
| Q1 | O `brick` é o único estilo de peça; os outros 6 (incluindo o `wood`) saem, com a venda na loja. A fantasia do GDD §1 passa a ser brinquedo de blocos |
| Q2 | O gelo oculta de propósito a cor real da peça |
| Q3 | Os padrões de obstáculos valem para todas as fases; regenerar tudo e zerar progresso e estrelas. O reset mantém moedas, poderes, coleção, baús e configurações |
| Q4 | Poderes ficam fora desta rodada (item Poderes do To-do) |
| Q5 | Título, HUD e engrenagem ficam fora desta rodada |
| Q6 | O iPad é o alvo (retrato e paisagem); o modelo não importa, o aparelho é moderno e o jogo não é pesado |
| Q7 | A paleta de cada Mundo é proposta na F1 para aprovação |
| Q8 | Pode embarcar uma fonte arredondada OFL, local, em woff2 |
| Extra | Acessibilidade (daltonismo e outras formas) fica para depois do novo visual; o modo daltonico passa a vir desligado por padrão |

Pendências:

- Caixote (ME-05) e gelo agora escondem a cor: confirmar que o Caixote continua como mecânica e como ele se distingue visualmente do gelo (F4).
- Paisagem: galeria com o modo estresse, fase real com `?debug=1` e conferência do relayout depois de girar o iPad (F0).
