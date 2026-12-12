# 02 — GDD: Design de Jogo

Esta é a fonte da verdade das **regras**. O motor (`03-spec-tecnica.md`) e o gerador (`04-spec-gerador-procedural.md`) implementam exatamente o que está aqui. Onde a pesquisa (`00`) deixou uma regra ambígua, esta página decide.

## 1. Fantasia e tom

Uma marcenaria encantada de blocos de madeira laqueada: peças com brilho suave e bordas arredondadas, portas coloridas nas bordas da mesa e uma "trituradora" de faíscas na saída. O tom é acolhedor e sem pressão: não há vidas, não há anúncios, não há relógio obrigatório. A emoção vem do encaixe, da reação em cadeia e do baú no fim.

Pilares:
1. **Entendeu em 2 segundos, dominou em 200 fases.**
2. **Cada fase é justa**: tem solução sem poderes (provada).
3. **Cada vitória é uma festa.**
4. **Sempre há "mais uma"**: variedade, ritmo e recompensa.

## 2. Regras centrais (RC)

| ID | Regra |
|---|---|
| RC-01 | O tabuleiro é uma grade `W × H` (até 10 × 11 na v1). Células podem ser livres ou **paredes** (imóveis). |
| RC-02 | **Portas** ficam na borda. Cada porta tem lado (N/L/S/O), posição inicial, comprimento (1 a 3 células) e cor. Uma cor pode ter 1 ou 2 portas. |
| RC-03 | Um **bloco** é um poliminó (1 a 4 células) de uma cor. O conjunto de formas é: monômino, dominó, tromino reto e em L, quadrado, T, e as peças I, L, J, S e Z de 4 células, com todas as rotações. |
| RC-04 | O jogador **arrasta** um bloco. O bloco move em passos de 1 célula nas 4 direções, **somente para células livres** (sem parede, sem outro bloco, dentro do tabuleiro). Não há salto nem rotação. |
| RC-05 | **Saída**: um bloco sai se existe uma porta da **mesma cor** (ou curinga) tal que (a) a projeção do bloco ao longo da borda cabe inteira no comprimento da porta e (b) a varredura reta de **todas** as suas células em direção à porta não encontra parede nem bloco até a borda. |
| RC-06 | A saída é **automática** e acontece assim que as condições valem (inclusive no meio de um arrasto). Saídas encadeiam: se uma saída libera outro bloco, ele também sai. |
| RC-07 | **Vitória** = tabuleiro sem blocos. |
| RC-08 | **Jogada** = um arrasto que mudou a posição de ao menos um bloco (soltar o dedo encerra). Arrastar e voltar ao mesmo lugar não conta. |
| RC-09 | **Desfazer** reverte a última jogada (inclusive saídas) e é ilimitado e gratuito; **Reiniciar** volta ao estado inicial. |
| RC-10 | Em modos sem relógio não existe derrota. Em modos com relógio, derrota = tempo esgotado; nunca há perda de vida. |
| RC-11 | **Garantia de justiça**: todo estado inicial gerado tem uma solução em jogadas válidas, sem poderes. Qualquer estado alcançável por jogadas válidas pode ser desfeito até o início; portanto o jogador **sempre** pode recomeçar de um estado solúvel. |

### 2.1 Sentido de "arrastar" (entrada)

- O toque pega o bloco pela célula tocada e guarda o deslocamento do dedo dentro do bloco.
- A cada `pointermove`, o motor calcula a célula-alvo e dá **até K passos unitários** por quadro rumo ao alvo (K = 3 na v1), tentando primeiro o eixo de maior distância e depois o outro; se ambos estão bloqueados, o bloco para (desliza ao longo de paredes e outros blocos).
- Nunca há "teletransporte": o caminho é contínuo célula a célula, o que evita atravessar blocos em arrastos rápidos.
- Ao soltar, o bloco encaixa na célula com uma mola curta (90–140 ms).
- Um toque simples em um bloco que já pode sair não é necessário (saída automática); porém um toque em bloco travado dá uma "sacudida" curta como retorno visual.

## 3. Mecânicas (catálogo e contratos)

Cada mecânica tem um **contrato de solubilidade**: a regra que o gerador respeita para que a solução-testemunha continue válida. Mecânicas monotônicas (a saída de um bloco nunca prejudica) permitem uma "saída gulosa" no solver; as não monotônicas exigem o modo conservador.

Legenda de classe: **M** = monotônica; **N** = não monotônica (usa a linha do tempo da testemunha).

| ID | Mecânica | Regra exata no nosso jogo | Classe | Contrato (gerador) | Estreia | Prio |
|---|---|---|---|---|---|---|
| ME-01 | Parede | Célula bloqueada, imóvel. Nunca fica na boca de uma porta | M | Obstáculo estático durante a geração | Fase 12 | P0 |
| ME-02 | Porta de gelo | Número N sobre a porta; só pode ser usada após N saídas (de qualquer bloco) | M | N ≤ saídas já ocorridas na primeira vez que a testemunha usa a porta | Fase 6 | P0 |
| ME-03 | Bloco de gelo | Não move nem sai até N saídas | M | N ≤ saídas no primeiro uso do bloco na testemunha | Fase 25 | P0 |
| ME-04 | Seta | O bloco só move no eixo da seta (H ou V) | M | Eixo **perpendicular** à faixa da porta que ele usa | Fase 15 | P0 |
| ME-05 | Caixote | Esconde um bloco (cor desconhecida) e é imóvel; vira o bloco ao completar N saídas | M | Igual a gelo de bloco; a cor é revelada ao abrir | Fase 35 | P0 |
| ME-06 | Estrela | Porta estrela aceita blocos estrela e também comuns de qualquer cor | M | Conta como porta de qualquer cor | Fase 45 | P0 |
| ME-07 | Camadas | Bloco com 2–3 cores empilhadas; ao sair pela porta da cor externa, **reaparece na boca da porta** com a cor seguinte | M | A cena de reaparecer é um evento da linha do tempo; reserva a célula | Fase 55 | P1 |
| ME-08 | Combinado | Dois blocos unidos movem como uma peça rígida; a primeira saída de qualquer parte separa o par | M | Par tratado como poliminó até a primeira saída da testemunha | Fase 65 | P1 |
| ME-09 | Chave e cadeado | Porta com cadeado de N; cada bloco-chave que sai pela própria porta tira 1 | M | N ≤ chaves já saídas no primeiro uso da porta | Fase 75 | P1 |
| ME-10 | Corda e tesoura | Bloco preso até sair o bloco-tesoura da mesma cor da corda | M | Dependência de ordem tirada da linha do tempo | Fase 85 | P1 |
| ME-11 | Bomba | Mostra um pavio de N saídas; se N saídas ocorrerem sem ela sair, a fase **reinicia** (modo Aventura: oferece Desfazer) | N | A testemunha tira a bomba antes do pavio | Fase 95 | P1 |
| ME-12 | Porta que alterna | Aberta/fechada a cada saída (paridade) | N | Paridade conferida na testemunha; descarta a mecânica se conflitar | Fase 110 | P2 |
| ME-13 | Cortina | Bloco "cortina" só sai com a cortina aberta (alterna a cada saída) | N | Idem | Fase 125 | P2 |
| ME-14 | Porta mudando de cor | A porta troca de cor a cada saída | N | Cor por contagem conferida na testemunha | Fase 140 | P2 |
| ME-15 | Portal | Par de células: entrar por uma sai na outra | N | Estado do grafo incluído no BFS do gerador | Fase 160 | P2 |
| ME-16 | Esteira | Célula que empurra o bloco 1 passo a cada saída | N | Idem | Fase 180 | P2 |
| ME-17 | Neblina | Cor dos blocos fora do toque fica oculta (só visual) | M | Sem impacto na solução | Mundo 8 | P2 |

**Regra de reaparecimento da camada (ME-07)**, escolhida por ser a mais simples e testável: ao sair, o bloco é consumido visualmente, perde a camada externa e é recolocado na célula de borda adjacente à porta que ele usou, na mesma orientação. Se a célula estiver ocupada, a saída não ocorre (o bloco não está livre). O gerador reserva essa célula nos planos de saída.

## 4. Poderes

Poderes são **opcionais**. A fase é sempre solúvel sem eles; poderes só poupam jogadas ou tempo.

| ID | Poder | Efeito | Libera na fase | Preço (moedas) | Observações |
|---|---|---|---|---|---|
| PW-01 | Desfazer | Reverte a última jogada | 1 | grátis, ilimitado | Não é consumível |
| PW-02 | Dica | Mostra o próximo movimento (seta animada do bloco ao destino) | 5 | grátis com recarga de 20 s; ou 30 moedas para pular a recarga | Usa testemunha/solver; ver `03` §9 |
| PW-03 | Martelo | Destrói 1 bloco ou reduz em 1 o contador de um obstáculo (gelo, caixote, cadeado, pavio) | 8 | 60 | A saída por martelo conta como saída para contadores |
| PW-04 | Aspirador de cor | Remove todos os blocos de uma cor escolhida (animação de sucção) | 15 | 90 | Portas dessa cor permanecem |
| PW-05 | Foguete | Destrói **1 célula** de um bloco (poliminó encolhe; se for 1 célula, o bloco some) | 25 | 70 | Útil para blocos largos que não cabem na porta |
| PW-06 | Chave-mestra | Um bloco escolhido passa por qualquer porta nesta fase | 35 | 120 | Equivale ao "arco-íris" do gênero |
| PW-07 | Congelar tempo | Para o relógio por 10 s | 10 (só modos com tempo) | 50 | Invisível em Aventura |
| PW-08 | Impulso inicial (pré-fase) | Começa a fase com +1 Martelo ou +10 s | 20 | 40 | Cobrado antes de iniciar |

Um poder usado marca a fase como "com poderes"; a **medalha "Sem poderes"** só é dada sem nenhum uso.

## 5. Estrelas, par e pontuação

- **Par** = menor número de jogadas encontrado pelo solver limitado (sempre um *limite superior* do ótimo).
- ★ vencer; ★★ vencer em até `⌈1,5 × par⌉` jogadas; ★★★ vencer em até `⌈1,15 × par⌉` jogadas.
- Estrelas guardam o melhor resultado por fase. Rejogar é permitido e incentivado.
- Pontos: sem placar global; a "pontuação" é o total de estrelas coletadas, usado para liberar mundos e álbuns.

## 6. Dificuldade, ritmo e progressão

### 6.1 Curva em dente de serra

| Posição na dezena | Tipo | Efeito |
|---|---|---|
| Fases comuns | Normal | Tabuleiro e mecânicas do estágio atual |
| Toda fase múltipla de 5 | **Difícil** | +20% de embaralhamento, +1 cor, tabuleiro 1 acima |
| Toda fase múltipla de 10 | **Chefe** | Maior embaralhamento, mais blocos, baú de Ouro, celebração ampliada |
| Fase seguinte a uma difícil/chefe | **Alívio** | Fase mais fácil que a anterior para recuperar o ritmo |

Origem: a pesquisa mostra ritmo fixo de uma fase difícil por dezena e fases mais difíceis recebendo **mais** tempo, não menos ([Game Kitchen](https://game-kitchen.com/color-block-jam/)). Nós adotamos 5/10 em vez de 4/9.

### 6.2 Evolução por faixas

| Faixa | Tabuleiro | Cores | Formas | Mecânicas novas | Sensação |
|---|---|---|---|---|---|
| 1–2 | 5×5 | 2 | monômino, dominó | — | Impossível falhar; ensina arrastar e sair |
| 3–5 | 5×5 a 6×6 | 2–3 | + tromino | — | Ordem importa |
| 6–11 | 6×6 | 3 | + L | Porta de gelo (ME-02) | Contagem |
| 12–24 | 6×6 a 7×7 | 3–4 | + quadrado, T | Parede (ME-01), seta (ME-04) | Obstáculos |
| 25–44 | 7×8 | 4–5 | + I4, L, J, S, Z | Gelo no bloco (ME-03), caixote (ME-05) | Planejamento |
| 45–99 | 8×9 | 5–6 | todas | Estrela (ME-06), P1 em sequência (ME-07…ME-11) | Combinações |
| 100–199 | 9×10 | 6–8 | todas | P2 e variações | Truques, tabuleiros menores com **mais** cores |
| 200+ | 10×11 | 7–9 | todas | Remistura de todas as mecânicas | Domínio |

A partir da fase 100 o diretor **troca "mais blocos" por "mais regras"**: a pesquisa mostra que depois do meio do jogo os tabuleiros ficam menores e com mais cores, e a dificuldade vem dos truques ([Game Kitchen](https://game-kitchen.com/color-block-jam/)).

### 6.3 Mundos

Cada mundo tem 25 fases, uma paleta, um fundo, uma textura de peça, uma trilha de ambiente e **uma mecânica-vedete**. O mundo seguinte é aberto ao concluir o anterior com pelo menos 40% das estrelas possíveis (ou pagando com moedas, sempre sem bloqueio rígido).

| # | Mundo | Fases | Tema visual | Vedete |
|---|---|---|---|---|
| 1 | Marcenaria | 1–25 | madeira clara, serragem | Porta de gelo |
| 2 | Doceria | 26–50 | geleia e açúcar | Seta |
| 3 | Gelo | 51–75 | azul, cristais | Gelo no bloco |
| 4 | Selva | 76–100 | folhagem, cipó | Caixote |
| 5 | Oficina | 101–125 | metal, engrenagens | Estrela |
| 6 | Neon | 126–150 | luz néon, escuro | Camadas |
| 7 | Deserto | 151–175 | areia, cobre | Combinado |
| 8 | Oceano | 176–200 | bolhas, corais | Chave e cadeado |
| 9 | Cosmos | 201–225 | estrelas, gravidade zero | Bomba |
| 10 | Ouro | 226–250 | metais nobres | Tudo junto |
| ∞ | Infinito | 251+ | alternância sazonal | Remix sorteado por semente |

## 7. Modos de jogo

| Modo | Regras | Recompensa | Prio |
|---|---|---|---|
| **Aventura** | Fases sequenciais por mundo; rejogável; sem relógio | Baús por vitória e por marco | P0 |
| **Diário** | Uma fase por dia (semente = data local); arquivo de 30 dias; mecânica do dia em destaque | 1 baú Diário por dia; sequência de 7 dias com baú semanal | P0 |
| **Tempo** | Relógio = `par × 6 s` (mín. 25 s); vitória rápida dá combo | Moedas extras; Congelar tempo liberado | P1 |
| **Perfeito** | Sem relógio; limite = par; se estourar, a solução do computador é mostrada | Baú de Prata | P1 |
| **Caos** | 10 etapas seguidas (até 30 se vencer); antes de cada etapa escolher 1 entre 3 cartas de regra (relógio acelerado, neblina, tabuleiro tremendo, portas de gelo em tudo etc.) | Baú de Ouro ao final | P1 |
| **Zen** | Gerador personalizado, sem estrelas; mostra e aceita **códigos de semente** | Nenhuma | P1 |

Inspiração: o Skwizzo oferece Aventura, Perfect Move, Aleatório, Caos (10 a 30 etapas com cartas) e Tabuleiro Diário ([Google Play](https://play.google.com/store/apps/details?id=com.quaradurinds.skwizzo.blockjam)).

## 8. Baús de tesouro e economia

### 8.1 Origem dos baús

| Baú | Quando | Conteúdo típico |
|---|---|---|
| Madeira | Toda vitória (após 3 vitórias seguidas sobe para Prata) | 15–40 moedas; 12% de chance de poder |
| Prata | Toda 5ª fase; vitória com 3 estrelas em sequência de 3; modo Perfeito | 40–90 moedas; 1 poder garantido; 25% de peça de coleção |
| Ouro | Toda 10ª fase (chefe); fim de mundo; fim de Caos | 100–220 moedas; 2 poderes; 1 peça de coleção garantida; 8% de item cosmético |
| Diário | Vitória no desafio do dia | Moedas, poder e chance de cosmético; baú semanal Diamante no 7º dia seguido |

### 8.2 Raridades e garantia (pity)

Raridades: Comum, Rara, Épica, Lendária. O sorteio usa o gerador pseudoaleatório do perfil (semente + contador de baús abertos), de modo que o resultado é **determinístico e auditável** e funciona offline.

| Raridade | Chance base | Garantia (baús sem aparecer) |
|---|---|---|
| Rara | 22% | 1 em 8 |
| Épica | 6% | 1 em 25 |
| Lendária | 1,2% | 1 em 80 |

### 8.3 Moedas (sem dinheiro real)

| Fonte | Moedas |
|---|---|
| Vitória | 20 + 5 por estrela |
| Sem poderes | +10 |
| Chefe | +50 |
| Sequência diária (dias 1…7) | 10, 15, 20, 25, 30, 40, baú semanal |

Preços dos poderes na seção 4. A meta de equilíbrio é que um jogador que joga 20 fases por dia possa **comprar 2 a 3 poderes por dia** sem nunca ser obrigado. Os valores são parâmetros em `balance.json` e devem ser ajustados jogando.

### 8.4 Coleção e cosméticos

- **Álbuns de peças** (v1.1): 12 álbuns de 9 peças; cada álbum completo rende moedas, poderes e um estilo de confete. Raridade 1 a 5 estrelas como no gênero ([Rollic](https://rollic.helpshift.com/hc/en/24-color-block-jam/faq/1258-what-is-block-collection/)).
- **Cosméticos**: estilos de peça (Madeira, Geleia, Neon, Cristal, Pixel, Ouro), temas de tabuleiro, estilos de confete (clássico, estrelas, papel picado, pétalas, fogos), conjuntos de som de vitória.

## 9. Variações e rejogabilidade

| Eixo | Variação |
|---|---|
| Regras | 6 pacotes: Clássico, Gelo, Mecânico (setas e esteiras), Escuro (neblina), Relâmpago (tempo), Mestre das Chaves |
| Estrutura | Modos Aventura, Diário, Tempo, Perfeito, Caos, Zen |
| Conteúdo | Fases infinitas por semente; código de semente compartilhável (texto) |
| Aparência | 10 mundos, 6 estilos de peça, temas, confete |
| Meta | Estrelas, medalhas, conquistas, coleções, sequência diária |
| Desafio | "Sem poderes", "Perfeito", "Contra o relógio", "Caos" |

## 10. Tutorial e onboarding

- Fases 1 e 2 **não podem ser perdidas** e não têm texto: uma mão fantasma demonstra o arrasto.
- Cada mecânica nova tem uma fase de estreia **curta, com um único exemplo da mecânica** e um cartão de 1 linha ("Gelo: abre depois de 3 blocos saírem").
- Cartões podem ser revistos no botão "?" da fase, que mostra as regras ativas na fase atual.
- Nada de pedir permissões nem mostrar tela de termos ao iniciar.

## 11. Acessibilidade

- Cada cor tem **símbolo próprio** (círculo, quadrado, triângulo, estrela, losango, cruz, onda, gota, hexágono) desenhado no bloco e na porta; ligado por padrão na opção "Modo daltônico".
- Contraste AA nos textos; alvos de toque ≥ 44 pt.
- "Movimento reduzido" troca flashes e tremor por fade suave.
- Sem uso exclusivo de som: tudo que toca também aparece na tela.
