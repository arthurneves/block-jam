# 11 — Plano visual: estilo "brinquedo 3D"

Status: rascunho para decisão. As perguntas da seção 9 precisam de resposta antes de começar a Fase 1.

## 1. Objetivo

Deixar o visual do jogo no nível da imagem de referência: peças 3D que lembram blocos de montar, tabuleiro com moldura e encaixes, gelo legível, obstáculos fixos bem definidos e uma barra de poderes mais atraente. Sem perder o que o projeto já garante:

- Canvas 2D, PWA 100% offline, sem fontes nem imagens externas (doc 05 §6).
- Desempenho: orçamento de 12 ms por quadro (guarda do `GameLoop`) e `dpr` no máximo 2.
- Acessibilidade: símbolo por cor (modo daltônico) e movimento reduzido.
- Solubilidade das fases (RC-11).

Originalidade: a referência é de outro jogo. Ela serve de direção de estilo (materiais, proporções, hierarquia). Arte, ícones, fontes, textos e nomes continuam originais, como já diz o README (premissas) e o doc 00.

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
| R-08 | Gelo: peça azul-clara translúcida, com rachaduras e número branco. Problema: com a cor sempre igual, o jogador não sabe a cor da peça quando ela descongelar | tabuleiro.blocos_de_gelo |
| R-09 | Barra de poderes: botões amarelos arredondados com brilho, selo vermelho com a quantidade no canto inferior direito, ícones de floco de neve, martelo e ímã | barra_de_poderes |
| R-10 | Paleta: 9 cores de peça (verde, amarelo, rosa, roxo, azul, laranja, verde-água, vermelho e azul-claro do gelo); interface em roxo, branco, verde, dourado, amarelo e cinza-escuro | paleta_de_cores |
| R-11 | Acabamento: pinos em relevo em todas as peças, brilho especular suave nas bordas, sombras leves no piso, gelo fosco com rachaduras finas e número em fonte branca arredondada | texturas_e_acabamento |

Fora desta lista (a referência tem, o JSON não pediu): banner de título, HUD de nível, cronômetro verde, contador de moedas e botão de engrenagem. Ver pergunta Q5.

## 3. Ponto de partida (estado atual do código)

| Área | Hoje | Onde |
|---|---|---|
| Renderização | Canvas 2D em 3 camadas (fundo, tabuleiro, FX). O fundo só é redesenhado quando fica sujo; o tabuleiro, quando algo muda | `src/game/Renderer.ts` |
| Peças | Atlas pré-renderizado por (estilo, célula, dpr) com 9 cores e curinga. 6 estilos: wood, jelly, neon, crystal, pixel, gold. Padrão: wood. Sombra por peça com `shadowBlur` | `Renderer.ts`, `palette.ts` |
| Cores | `BLOCK_COLORS`: fill, light, dark, glow e símbolo por cor. Paleta chapada, estilo de interface | `palette.ts` |
| Mundos | 10 mundos de 25 fases com bgTop, bgBottom, boardBg, boardFrame, gridLine, wallColor e accent. Todos escuros | `palette.ts` (`WORLDS`) |
| Paredes | `Level.walls` (boolean por célula), desenhadas como quadrado arredondado com um X | `Renderer.renderBackground` |
| Padrões de parede | `open`, `corners`, `l-shape`, `u-shape`, `pillar`; em `open`, paredes aleatórias. Escolha por `index % pool` | `src/engine/layouts.ts` |
| Portas | Retângulo arredondado com brilho; símbolo só no modo daltônico; porta com gelo mostra o texto de gelo com o número | `Renderer.drawGate` |
| Gelo de peça | `BlockDef.ice`; o contador restante é `ice − saídas` e vai para `drawPolyomino` | `Renderer.drawBlock`, `types.ts` |
| HUD e poderes | Componentes React; ainda não revisados para este plano | `src/ui/PlayView.tsx` |

Limites desta leitura: o trecho final de `drawPolyomino` (como o gelo é desenhado hoje), `PlayView.tsx` e o uso de `buildLayoutWalls` pelo gerador denso (`dense.ts`) serão lidos na Fase 0.

## 4. Direção de arte

### 4.1 Peça "tijolinho" (R-01, R-11)

Novo estilo de peça, `brick`, com estas camadas, de baixo para cima:

1. Sombra projetada no piso: cópia da forma da peça em preto com ~28% de opacidade, deslocada cerca de 0,06 célula para baixo. Sem `shadowBlur` por peça (custa caro no iPad).
2. Corpo: gradiente vertical claro → cor → escuro, com cantos arredondados.
3. Bisel: linha clara de ~1,5 px em cima e à esquerda, linha escura embaixo e à direita, dentro da forma.
4. Pinos: um por célula. Elipse de sombra, lateral do cilindro e topo com gradiente radial e brilho especular.
5. Símbolo do modo daltônico: ver pergunta Q1 (no topo do pino ou entre pinos).

Implementação: corpo e pino pré-renderizados no atlas por cor e por tamanho de célula; a forma conectada usa `traceConnectedPath` e `fillConnectedCells`, que já existem; o bisel usa `strokeConnectedCells`; os pinos são um `drawImage` por célula. Os estilos antigos continuam disponíveis como opções.

### 4.2 Paleta 3D (R-10)

Cada cor passa a ter quatro tons (light, fill, dark e rim), com mais saturação que a paleta atual. Regras:

- Revalidar com simulador de daltonismo (AC-UX-07).
- O gelo nunca é uma cor cheia de ciano: é uma camada translúcida sobre a cor real, para não confundir com turquesa nem azul.
- A paleta de interface (roxo, branco, verde, dourado, amarelo, cinza-escuro) vira tokens reutilizáveis.

### 4.3 Mundos como temas (R-02, R-04)

`WorldDef` ganha novos campos: centro e borda do degradê de fundo, decoração de fundo (blocos desfocados), tom e linha do piso, tom da moldura, cor e profundidade das paredes, encaixe das portas e `accent`. O Mundo 1 usa o roxo-azulado da referência. Os outros 9 mantêm o nome e a identidade, numa versão mais clara e saturada. A proposta de paleta de cada mundo sai na Fase 1, para aprovação (pergunta Q7).

### 4.4 Cenário (R-02 a R-05, R-07)

- Fundo: degradê radial, mais claro no centro e nas laterais, com blocos desfocados pré-renderizados no `resize` e estáticos (sem animação por padrão, para poupar bateria).
- Moldura: cinza-escura arredondada, com placas nos cantos e rasgos de encaixe onde ficam as portas.
- Piso: quadrados com linha fina, cor por mundo, sombra interna junto da moldura.
- Obstáculo fixo: pedra encaixada, ou seja, quadrado rebaixado com sombra interna (bisel invertido), no lugar do quadrado com X de hoje.
- Portas: faixa colorida brilhante dentro do encaixe, com seta (chevron) apontando para fora. O símbolo continua opcional no modo daltônico.

### 4.5 Gelo legível (R-08)

Proposta: a peça mantém a cor real e recebe por cima uma camada de gelo translúcida (branco-azulada, ~35–45%), com cristais e rachaduras.

- Contorno e pinos na cor da peça continuam visíveis através do gelo.
- Selo branco arredondado com o número restante no centro.
- A cada saída, as rachaduras crescem; no último passo a peça libera estilhaços. Com movimento reduzido, troca por fade.
- Porta de gelo: tampa de gelo sobre a faixa, com número; a cor da porta aparece por baixo.
- O símbolo do modo daltônico continua visível sob o gelo.
- O Caixote (ME-05), cuja cor é oculta de propósito, continua como mecânica separada (ver Q2).

### 4.6 Barra de poderes (R-09)

Componente React com botões de 72 a 88 pt, amarelo arredondado com brilho, selo vermelho de quantidade no canto inferior direito e ícones SVG inline originais (sem arquivos externos).

Estados: normal, ativo (aguardando alvo), sem estoque (selo com preço ou "+"), bloqueado (cadeado e fase de liberação). Máximo de 6 botões visíveis (doc 05 §6). Mapeamento proposto: Congelar tempo (floco; só nos modos com tempo), Martelo, Aspirador de cor (ímã), mais Desfazer, Dica, Foguete e Chave-mestra conforme a pergunta Q4.

### 4.7 Tipografia numérica (R-11)

Números do gelo, selos e HUD em fonte arredondada de licença OFL (por exemplo, Fredoka ou Baloo 2), embarcada localmente em woff2 com subconjunto de caracteres. Nenhuma requisição externa.

## 5. Padrões de obstáculos fixos na geração (R-06)

Hoje `layouts.ts` tem 5 tipos (silhuetas de cantos, L, U e pilar, mais paredes aleatórias em `open`), escolhidos por `index % pool`. Meta: um catálogo de padrões simétricos que o gerador considera ao montar a fase.

Catálogo inicial (a refinar na Fase 6):

- Colunas pareadas (a da referência: duas colunas simétricas, 4 quadrados no alto e 3 mais abaixo, com um vão).
- Pilares pareados, xadrez esparso, ilhas 2×2, moldura interna, cruz, diagonais espelhadas, dentes laterais e corredor central.

Cada padrão é uma função `(w, h, rng, variação) → walls` com: modo de simetria (nenhuma, espelho horizontal, espelho vertical, 180°), tamanho mínimo de tabuleiro, densidade máxima e um nome para estatística.

Regras de validade (contrato com o gerador):

- Nunca em célula adjacente à boca de uma porta (ME-01).
- As células livres continuam conexas (sem ilhas fechadas).
- Espaço suficiente para as formas escolhidas.
- Densidade dentro do limite do mundo e compatível com o alvo de preenchimento do gerador v4.

Seleção: por mundo (peso por padrão), por faixa de fase e por semente (determinística). Poucos padrões e mais simples nas fases iniciais; mais variedade e complexidade adiante. O padrão usado vai para o log de teste.

Impacto: muda as fases geradas. É preciso versionar (`genVersion`), regenerar `public/levels/*.json` e ajustar os testes (`prebuilt-levels`, `generator-v4*`, `tactics-report`). Progresso e estrelas são guardados por índice de fase; ver Q3.

Validação: fuzz de solubilidade (como no doc 04), testes de propriedade (sem parede na boca da porta, conectividade, simetria quando declarada), relatório de distribuição de padrões por mundo e uma tela de pré-visualização.

## 6. Fases de implementação

Tamanho: P (pequeno), M (médio), G (grande). Cada fase em uma branch e um PR próprios; o estilo atual (`wood`) continua selecionável até a Fase 7.

| Fase | Tam. | Entrega | Pronto quando |
|---|---|---|---|
| F0 Descoberta e linha de base | P | Ler `PlayView.tsx`, o final de `drawPolyomino`, `dense.ts` e `generator.ts` (uso de paredes). Capturas "antes" em iPad (820×1180) e celular (390×844). Medir tempo de quadro. Criar tela de galeria (debug) com todas as peças e estados lado a lado. Fechar as perguntas da seção 9 | Linha de base registrada e decisões tomadas |
| F1 Tokens de tema e paleta | M | `WorldDef` ampliado; nova `BLOCK_COLORS` com 4 tons; paleta clara e saturada dos 10 mundos; tokens de interface | Galeria mostra as 9 cores e os 10 mundos; contraste e daltonismo revisados |
| F2 Peça tijolinho | G | Estilo `brick` (corpo, bisel, pinos, sombra sem `shadowBlur`); atlas novo; preferência de estilo migrada; estilo padrão conforme Q1 | AC-VIS-01 e AC-VIS-06 |
| F3 Cenário | M | Fundo com degradê e blocos desfocados; moldura com cantos e encaixes; piso por mundo; pedra encaixada; portas com seta | AC-VIS-02 e AC-VIS-04 |
| F4 Gelo legível | M | Camada de gelo translúcida sobre a cor real, selo numérico, rachaduras que crescem, estilhaços; tampa de gelo nas portas | AC-VIS-03 |
| F5 Barra de poderes | M | Componente com ícones SVG, selos e estados; integração com estoque e preço | AC-VIS-05 |
| F6 Padrões de obstáculos | G | Catálogo, seleção por mundo e faixa, validações, novo `genVersion`, fases regeneradas, testes e fuzz, pré-visualização | AC-VIS-08 |
| F7 Polimento e desempenho | P | Ajustes finos, teste em aparelho, capturas "depois", atualização dos docs 02 (§1 e §6.3) e 05 (§6) | Todos os AC-VIS aprovados |

Ordem: F0 → F1 → F2 → F3 → F4 → F5 → F7. A F6 depende só da F0 e pode correr em paralelo, mas só entra no jogo quando as fases forem regeneradas.

## 7. Critérios de aceite visuais

| ID | Critério | Como medir |
|---|---|---|
| AC-VIS-01 | Toda célula de peça tem pino, bisel e sombra, legíveis com célula de 44 e de 92 px | Galeria + captura |
| AC-VIS-02 | Os 10 mundos têm fundo, piso, moldura e parede coerentes; o Mundo 1 é roxo-azulado | Galeria + revisão do Arthur |
| AC-VIS-03 | Com gelo cheio, a cor real da peça é identificável nas 9 cores, também com o simulador de daltonismo (cor ou símbolo) | Galeria + simulador |
| AC-VIS-04 | Seta e cor da porta visíveis; símbolo no modo daltônico | Captura |
| AC-VIS-05 | Botões de poderes com alvo ≥ 44 pt, selos legíveis e estados distintos | Auditoria de layout |
| AC-VIS-06 | Tempo médio de quadro dentro de 12 ms, sem queda de FPS durante o arrasto, no aparelho definido em Q6 | Painel de depuração |
| AC-VIS-07 | Movimento reduzido elimina tremor, flashes e estilhaços (usa fade) | Inspeção |
| AC-VIS-08 | 100% das fases amostradas solúveis; zero paredes na boca de porta; simetria conforme declarada | Fuzz + testes de propriedade |
| AC-VIS-09 | Nenhuma requisição externa (fontes, imagens) | Aba de rede |
| AC-VIS-10 | Capturas "antes" e "depois" aprovadas pelo Arthur em cada fase | Revisão manual |

## 8. Riscos

| Risco | Mitigação |
|---|---|
| Desempenho no iPad (gradientes, sombras e pinos redesenhados a cada quadro) | Atlas pré-renderizado, sombra por cópia deslocada, fundo estático, medir na F0 e na F2 |
| Legibilidade: pino, símbolo, gelo e número empilhados na mesma peça | Galeria na F0/F1 e revisão antes de fechar a F4 |
| Gelo confundido com peças ciano/turquesa | Gelo como camada translúcida branco-azulada, nunca ciano cheio; contorno na cor real |
| Mudar as fases (R-06) invalida estrelas, progresso e testes | Novo `genVersion`, regeneração controlada e decisão em Q3 |
| Copiar demais da referência | Usar só como direção de estilo; arte, ícones, fonte e textos originais |
| Escopo grande | PRs por fase; estilo antigo disponível até a F7 |

## 9. Decisões pendentes

| ID | Pergunta | Padrão proposto |
|---|---|---|
| Q1 | O estilo `brick` substitui o `wood` como padrão ou entra como mais um estilo (cosmético)? Isso muda a fantasia do GDD §1 ("marcenaria de madeira laqueada") para brinquedo de blocos? Onde fica o símbolo do modo daltônico (no pino ou entre pinos)? | `brick` vira o padrão; estilos antigos viram opções; atualizar o GDD §1; símbolo no topo do pino |
| Q2 | No gelo, a cor real fica sempre visível ou só uma dica parcial (borda, pino)? O Caixote (cor oculta de propósito) continua existindo? | Cor sempre visível; Caixote continua com cor oculta |
| Q3 | Os padrões de obstáculos valem para todas as fases ou só a partir de certa fase? Podemos regenerar as 100 fases pré-geradas, mudando as fases e zerando a correspondência com estrelas e progresso atuais? | Novo `genVersion` para todas as fases; regenerar tudo; estrelas atuais são de teste |
| Q4 | Quais botões entram na barra de poderes? O ímã é o Aspirador de cor? O selo mostra o estoque, e com estoque zero mostra preço ou "+"? | Desfazer, Dica, Martelo, Ímã (Aspirador), Foguete e Chave-mestra; Congelar tempo só nos modos com tempo; selo = estoque, com zero mostra o preço |
| Q5 | Banner de título, HUD (nível, cronômetro verde, moedas) e engrenagem ficam de fora desta rodada? | Fora; tratar junto com "Timer por fase" do To-do |
| Q6 | Dispositivo-alvo: só iPad (como nos docs) ou também celular em retrato (como a referência)? Qual aparelho usamos para medir o desempenho? | iPad e celular retrato; aparelho a definir pelo Arthur |
| Q7 | Posso propor a paleta clara e saturada de cada Mundo (Mundo 1 roxo-azulado) para você aprovar na F1, ou há preferências por algum mundo? | Propor e aprovar na F1 |
| Q8 | Pode embarcar uma fonte arredondada OFL (por exemplo, Fredoka ou Baloo 2) para números e títulos? | Sim, com subconjunto de caracteres em woff2 local |
