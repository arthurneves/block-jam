# 00 — Pesquisa: o gênero "Block Jam"

> Data da pesquisa: 11/12/2026. Objetivo: entender etapas, evolução de jogabilidade, obstáculos, poderes e meta-jogo do gênero para fundamentar o PRD e o GDD do nosso jogo.

## 1. Resumo executivo

- "Block Jam" é hoje um nome guarda-chuva para **dois subgêneros diferentes**. O link enviado (Block Jam: Puzzle de Cores 3D, de The Igniter Studio Games) pertence ao subgênero **deslizar blocos até a porta da mesma cor**, popularizado por Color Block Jam (Rollic). O outro subgênero é o **match-3 com bancada** (Block Jam 3D, da Voodoo). Nosso jogo segue o primeiro.
- A fórmula vencedora é: regra entendida em 2 segundos, fases de 15–60 s, um **obstáculo novo a cada poucas fases**, ritmo de dificuldade em "dente de serra" (fase difícil periódica) e meta-jogo de baús, coleções e eventos.
- Para o nosso caso (uso pessoal, sem anúncios, sem IA, offline), o que vale copiar é o **design** (regras, ritmo, obstáculos, poderes, recompensas). O que **não** copiamos: anúncios, vidas com espera, compras, eventos online e arte/sons de terceiros.
- Descoberta técnica importante: jogos do gênero se apoiam em **fases determinísticas e verificáveis por solver**. Um fabricante afirma que cada fase foi resolvida por um solver e calibrada na solução real ([Skwizzo Block Jam, Google Play](https://play.google.com/store/apps/details?id=com.quaradurinds.skwizzo.blockjam)). Isso valida a abordagem do nosso gerador com garantia de solubilidade.

## 2. O jogo do link e o mercado

O jogo enviado é descrito como puzzle de blocos coloridos 3D, sem limite de tempo, offline, com anúncios; seu desenvolvedor é The Igniter Studio Games (Paquistão) e a ficha de segurança informa coleta de localização, identificadores do dispositivo e dados de desempenho, sem criptografia ([Google Play, pt-BR](https://play.google.com/store/apps/details?id=com.color.block.jam.color.wood.jam.block.fever&hl=pt_BR)). O texto da loja é genérico e não detalha fases nem poderes; por isso a análise abaixo usa os líderes do gênero como referência.

| Jogo | Subgênero | Observações relevantes |
|---|---|---|
| Color Block Jam (Rollic) | Deslizar até a porta | Lançado em 2024; segundo [Kavindu Priyanath no LinkedIn](https://www.linkedin.com/posts/kavindu-priyanath_gamedesign-mobilegames-puzzles-activity-7290045278903013376-bOUi), passou de US$ 100 mil/dia só em compras no app; blocos com visual de peças de Lego; anúncios só a partir do nível 15 |
| Block Jam 3D (Voodoo/Partyup) | Match-3 com 7 vagas | Mais de US$ 1 milhão em março de 2023, com 400 mil instalações ([Fierce Guppy](https://fierceguppy.com/blog/block-jam-3d-case-study)) |
| Skwizzo Block Jam | Deslizar até a porta | 3.000 fases, 32 mecânicas nas primeiras mil fases, 4 poderes, modos Perfect Move, Chaos e Daily ([Google Play](https://play.google.com/store/apps/details?id=com.quaradurinds.skwizzo.blockjam)) |
| Block Jam (GrandGames) | Deslizar até a porta | Sem timer, vidas ou poderes; fases garantidas como solucionáveis, sem becos sem saída e com desfazer ilimitado ([GrandGames](https://en.grandgames.net/blockjam/howto)) |
| Block Jam (QubicGames/Voodoo) | Match-3 com bancada | Lançado em 04/12/2026 em consoles e PC, grátis; fases com caixas e obstáculos travados ([Games Press](https://www.gamespress.com/pt/Block-Jam-Launches-for-Free-on-Consoles-and-PC-Colorful-Puzzles-Where-)) |

## 3. Regras do subgênero "deslizar até a porta"

**Objetivo.** Levar cada bloco colorido até a porta da mesma cor e fazê-lo sair do tabuleiro; vence quem esvazia o tabuleiro ([Rollic Help Center](https://rollic.helpshift.com/hc/en/24-color-block-jam/faq/1222-how-do-i-play-color-block-jam/)).

**Movimento.** Os blocos têm formas variadas, não se atravessam e não ultrapassam obstáculos; o quebra-cabeça real é a **ordem das jogadas** ([Tips and Tricks For](https://tipsandtricksfor.com/color-block-jam-tips-and-tricks-guide/)). Na versão da GrandGames, o bloco desliza célula a célula pelo espaço vazio, não pula nem faz curva, e sai quando **toda a sua largura cabe na abertura da porta** e o caminho reto até ela está livre; um bloco que já pode sair vai embora com um toque ([GrandGames](https://en.grandgames.net/blockjam/howto)).

**Derrota (versões comerciais).** Acabar o tempo, ou sobrar um bloco sem porta válida, custa uma vida; as vidas voltam com o tempo ou por anúncio/moedas ([Rollic](https://rollic.helpshift.com/hc/en/24-color-block-jam/faq/1222-how-do-i-play-color-block-jam/)). No Color Block Jam, o limite é de 5 vidas, com 1 devolvida a cada 30 minutos ([Game Kitchen](https://game-kitchen.com/color-block-jam/)).

**Fases determinísticas.** As fases repetem igual a cada tentativa; o jogador falha, aprende e tenta de novo, o que sustenta o ciclo "quase consegui" ([LinkedIn, Kavindu Priyanath](https://www.linkedin.com/posts/kavindu-priyanath_gamedesign-mobilegames-puzzles-activity-7290045278903013376-bOUi)).

## 4. Etapas e evolução de jogabilidade

Dados do [Game Kitchen](https://game-kitchen.com/color-block-jam/) sobre as 1.850 fases do Color Block Jam (v14.1.3, nov/2026):

| Faixa de fases | O que acontece | Números |
|---|---|---|
| 1–100 | Tutorial implícito: 9 mecânicas chegam até a fase 100 (porta de gelo na 6, bloco de gelo na 10, camada na 15, caixote na 20, elevador na 35, seta na 50, bloco combinado na 57, corda na 80, estrela na 100) | Tempo médio de 155 s nas primeiras 200 fases |
| 1–600 | **Ritmo fixo**: toda fase terminada em 4 é Difícil (a partir da 14) e toda terminada em 9 é Muito Difícil (a partir da 19) | Uma fase difícil por dezena |
| 601–1.200 | Trecho mais duro: 7 mecânicas novas entre as fases 601 e 641; tabuleiros **menores** (cerca de 15–17 blocos em vez de 28–32) e **mais cores** (8–9 em vez de 6–7) | 260 das 600 fases são Difícil ou Muito Difícil (43%, contra 20% antes) |
| 1.201–1.850 | Ritmo muda (Difíceis terminam em 5 e 8, Muito Difíceis em 1); mecânicas raras e especiais (laser, bloco sujo na 1.702) | Fim do jogo vira um *loop* de 838 fases já jogadas |

Conclusões de design extraídas dos números:

1. **A dificuldade migra de "lotação" para "truques"**: o tabuleiro encolhe e as mecânicas multiplicam. Para um jogo procedural, isso significa trocar "mais blocos" por "mais regras" depois de um ponto.
2. **O ritmo em dente de serra é deliberado**: fases difíceis periódicas ensinam o jogador a guardar poderes para elas.
3. **Fases difíceis recebem mais tempo, não menos** (média de 126 s no Difícil e 135 s no Muito Difícil, contra 117 s no normal) — o desafio é raciocínio, não reflexo.
4. A tela inicial do jogo comercial **trava recursos por nível** (cadeados com número), o que cria promessa de novidade por pelo menos 30 fases ([LinkedIn, Michael Khripin](https://www.linkedin.com/pulse/whats-wrong-color-block-jam-puzzle-michael-khripin-gkk6f)).
5. Jogos de abertura curta ensinam a regra com fases impossíveis de falhar: no Block Jam 3D, as duas primeiras fases não podem ser perdidas e o jogador ganha duas recompensas no primeiro minuto ([Fierce Guppy](https://fierceguppy.com/blog/block-jam-3d-case-study)).

## 5. Catálogo de obstáculos e mecânicas

Fonte principal: [Rollic Help Center — Obstacles](https://rollic.helpshift.com/hc/en/24-color-block-jam/faq/570-what-are-the-obstacles-1737731206/) e [Game Kitchen](https://game-kitchen.com/color-block-jam/). A coluna "Fase de estreia" vem do Game Kitchen; "Contrato de solubilidade" é a nossa classificação para o gerador (ver `04-spec-gerador-procedural.md`).

| Mecânica | Como funciona | Estreia (Color Block Jam) | Contrato de solubilidade (nosso) |
|---|---|---|---|
| Porta de gelo | O número é a quantidade de blocos que precisam sair antes de a porta abrir | 6 | Limiar derivado da linha do tempo da solução |
| Bloco de gelo | Congelado até sair N outros blocos | 10 | Idem |
| Bloco em camadas | Remove-se uma camada de cor por vez, a externa primeiro | 15 | Camadas = sequência de saídas na solução |
| Caixote | Esconde um bloco (às vezes bomba) até sair N blocos | 20 | Equivale a gelo + cor oculta |
| Elevador | Blocos em cima impedem revelar os de baixo | 35 | Dependência de ordem |
| Bloco com seta | Só se move na direção indicada | 50 | Eixo perpendicular à faixa da porta |
| Bloco combinado | Dois blocos grudados; um deve sair antes | 57 | Junta rígida até a primeira saída |
| Corda e tesoura | Bloco preso até sair a tesoura da mesma cor | 80 | Trava por bloco específico |
| Bloco estrela / porta estrela | Só sai por porta estrela; blocos comuns também usam | 100 | Curinga em portas selecionadas |
| Bomba | Explode se não for removida a tempo | 120 | Pavio limitado por contagem de saídas |
| Portão | Abre e fecha a cada bloco removido | 150 | Paridade conferida na linha do tempo |
| Caminho colorido | Só blocos da cor passam | 200 | Obstáculo estático por cor |
| Hera | Encolhe a cada saída, bloqueando caminhos | 250 | Dinâmica por contagem |
| Gerador/Dispensador de blocos | Produz novos blocos | 300 / 450 | Eventos de aparição na linha do tempo |
| Cápsula do tempo | Dá segundos extras ao sair | 350 | Só em modos com tempo |
| Bloco oculto | Invisível até outro bloco sair | 550 | Trava por bloco específico |
| Corrente e porta trancada | Chaves (blocos) abrem correntes/portas | 602 | Trava por contagem de chaves |
| Mudança de tamanho/cor da porta | A porta muda a cada saída | 602 / 607 | Estado por contagem, checado na linha do tempo |
| Dinamite | Deve sair em N jogadas antes de outras saídas | 752 | Janela de jogadas na solução |
| Cortina | Só passa quando a cortina está aberta | 812 | Paridade |
| Laser | Porta só abre enquanto o raio alcança o receptor | 1.652 | Linha de visão livre na solução |
| Bloco sujo | Precisa atravessar áreas limpas para sair | 1.702 | Contador de travessias |

O Skwizzo Block Jam amplia o repertório com **placas de pressão, saídas com contagem regressiva, tinta, vórtices, blocos camaleão, semáforos, pedregulhos, neblina, esteiras, portais, saídas por forma, pistões, alavancas e mesas giratórias** ([Google Play](https://play.google.com/store/apps/details?id=com.quaradurinds.skwizzo.blockjam)). A GrandGames usa **chaves e cadeados nas portas, botões que abrem portas, bloco cinza (move mas nunca sai) e pedra imóvel** ([GrandGames](https://en.grandgames.net/blockjam/howto)).

## 6. Poderes (boosters)

| Poder | Efeito | Fonte |
|---|---|---|
| Martelo | Destrói um bloco ou reduz em 1 o requisito de qualquer obstáculo | [Rollic](https://rollic.helpshift.com/hc/en/24-color-block-jam/faq/568-what-are-the-power-ups-boosters-1737731185/) |
| Aspirador de cor | Remove todos os blocos da cor escolhida | idem |
| Congelar tempo | Para o relógio e dá 10 s (também congela bombas) | idem; [Game Kitchen](https://game-kitchen.com/color-block-jam/) |
| Foguete | Destrói uma unidade (célula) de um bloco | [Game Kitchen](https://game-kitchen.com/color-block-jam/) |
| Bloco arco-íris | Escolhe um bloco aleatório que passa por qualquer porta, a partir da fase 200 | [Tips and Tricks For](https://tipsandtricksfor.com/color-block-jam-tips-and-tricks-guide/) |
| Pré-fase | Foguete inicial ou +5 s antes de começar | [Game Kitchen](https://game-kitchen.com/color-block-jam/) |
| Gema, Ímã (Skwizzo) | Libera um bloco dando a cor de uma saída; limpa todos de uma cor | [Google Play](https://play.google.com/store/apps/details?id=com.quaradurinds.skwizzo.blockjam) |
| Desfazer, Mais Espaços, Embaralhar, Ímã (Block Jam 3D) | Desbloqueados nos níveis 5, 10, 15 e 20 | [Fierce Guppy](https://fierceguppy.com/blog/block-jam-3d-case-study) |

A própria Rollic afirma que toda fase pode ser vencida sem pagar ou usar poder algum ([Tips and Tricks For](https://tipsandtricksfor.com/color-block-jam-tips-and-tricks-guide/)); esse é o princípio que o nosso gerador precisa **provar** a cada fase, e não apenas prometer.

## 7. Meta-jogo, baús e retenção

- **Moedas**: uma vitória rende cerca de 40 moedas (80 com anúncio); +20 s custa 900 moedas ([togame.io](https://togame.io/b/color-block-jam/)). Nós ficamos com a ideia de moeda-e-poder, sem anúncio.
- **Coleção de blocos**: desbloqueia no nível 63; caixas dão peças de 1 a 5 estrelas que completam álbuns e rendem moedas, poderes e um grande prêmio final ([Rollic](https://rollic.helpshift.com/hc/en/24-color-block-jam/faq/1258-what-is-block-collection/)).
- **Eventos**: Pilot's Drop (vencer de primeira dá bônus na fase seguinte), Canyon Chase, Cloud Rise, Block Heist, Captain Stu, Block League, Block Pass, Daily Puzzle e Block Arcade com bônus de sequência nos dias 3, 5 e 7 ([Game Kitchen](https://game-kitchen.com/color-block-jam/)).
- **Block Jam 3D**: as fases 1–3 introduzem o núcleo e uma meta de longo prazo (construir áreas com os blocos ganhos); ligas começam na fase 5 e o "Bus Schedule" é o minijogo diário com bônus por sequência ([Fierce Guppy](https://fierceguppy.com/blog/block-jam-3d-case-study)).
- **Skwizzo**: modos Aventura, Perfect Move (sem timer, mas dentro das jogadas da solução do computador), Aleatório, Caos (corrida de 10 a 30 etapas com cartas que mudam as regras) e Tabuleiro Diário; banners e baús como recompensa ([Google Play](https://play.google.com/store/apps/details?id=com.quaradurinds.skwizzo.blockjam)).

**O que adaptamos para uso pessoal**: baús de tesouro por vitória e por marcos; álbuns de coleção; sequência diária; modos Diário, Perfeito e Caos; tudo calculado **localmente**, sem ranking online.

## 8. Lições de UX e do que evitar

Do artigo do [Michael Khripin](https://www.linkedin.com/pulse/whats-wrong-color-block-jam-puzzle-michael-khripin-gkk6f) sobre a primeira hora do Color Block Jam:

- Pedido de notificação como primeira tela cria atrito sem motivo. **Nosso jogo não pede permissões.**
- Botões de recompensa que parecem botões de compra (preço + vermelho = "pare") confundem. **Recompensa sempre em verde/dourado, com ícone de presente.**
- Formatos inconsistentes de quantidade ("01", "X5") passam sensação de baixa qualidade. **Padronizar em "×5".**
- Recursos travados por nível devem mostrar o número do nível em todos os cadeados.

Do lado técnico, o artigo de [DEV Community sobre um template Unity](https://dev.to/unitysourcecode/building-a-color-block-jam-style-3d-puzzle-game-in-unity-a-developers-deep-dive-4id9) lista armadilhas relevantes para nós:

- Movimento em grade com *tween* em vez de física (menos *bugs* de alinhamento).
- Validar o **caminho inteiro** do bloco, e não só a célula de destino.
- Um solver de busca em largura confirma solubilidade; "pular essa etapa é a causa mais comum de clones lançados com fases impossíveis".
- Cuidado com sobreposição de partículas (confete) em aparelhos medianos e com alocações de memória a cada arrasto.

## 9. Restrições da plataforma-alvo (iPad, PWA offline)

| Tema | Fato | Fonte |
|---|---|---|
| Modo de exibição | No Safari do iPhone/iPad só `display: standalone` é suportado | [web.dev](https://web.dev/learn/pwa/enhancements) |
| Instalação | Sem prompt automático; o usuário usa Compartilhar → Adicionar à Tela de Início; no iOS/iPadOS 26 todo site adicionado abre como app por padrão, mas o usuário pode desligar "Abrir como app web" | [OpenPWA](https://openpwa.net/reference/platforms/ios-safari/) |
| Tela cheia | Sem `viewport-fit=cover`, todos os `env(safe-area-inset-*)` valem 0 e o Safari deixa faixas em branco; guias de jogos recomendam desenhar em *full-bleed* e manter só a HUD dentro da área segura | [Guia iOS Game UI (gist)](https://gist.github.com/fozzedout/5e77925381991a9570151550992baf14) |
| Armazenamento | Começa em modo *best-effort*; é possível pedir `navigator.storage.persist()`, sem garantia. A partir do iOS 17, um app da Tela de Início pode usar até 60% do disco por origem | [OpenPWA](https://openpwa.net/reference/platforms/ios-safari/) |
| Limite de 7 dias | O Safari apaga o armazenamento de script (IndexedDB, Cache do service worker etc.) após 7 dias de uso do Safari sem interação; apps da Tela de Início têm contador próprio | [OpenPWA — 7-day cap](https://openpwa.net/reference/storage/safari-seven-day-cap/) |
| Áudio | O `AudioContext` precisa ser criado/retomado **dentro de um gesto do usuário**; o interruptor de silêncio do iPad muda o canal do Web Audio, e a correção moderna é `navigator.audioSession.type = 'playback'` (iOS 17+) dentro do gesto | [GoodTurn](https://goodturn.ai/p/gtp_01m1dts6fmf9w8c5rwm3te7stp), [js2devlog](https://js2devlog.com/en/devlog/ios-safari-audio-unlock) |
| Estado do áudio | Ao voltar para a Tela de Início o `AudioContext` pode ficar `interrupted`; chamar `suspend()`/`resume()` nesse estado pode lançar erro | [Fórum Babylon.js](https://forum.babylonjs.com/t/audio-engine-tanking-fps-in-ios-safari/63232) |
| Vibração | `navigator.vibrate` nunca foi lançada no Safari; o único truque de vibração é o *tick* de um switch HTML nativo, e o iOS 26.5 bloqueou cliques programáticos nele | [DEV](https://dev.to/wingo-ui/web-vibration-api-haptic-feedback-on-android-and-iphone-32bk), [Can I use](https://caniuse.com/mdn-api_navigator_vibrate) |
| Altura | Um guia relata que `100dvh` e `100%` podem calcular errado na partida a frio de PWA com `viewport-fit=cover`, e que `100vh` é o valor correto em modo standalone. **Tratar como hipótese a testar em iPad real**, não como regra | [Guia iOS Game UI (gist)](https://gist.github.com/fozzedout/5e77925381991a9570151550992baf14) |

## 10. Geração procedural de quebra-cabeças deslizantes

A família Rush Hour (veículos deslizantes numa grade) é o parente acadêmico mais próximo: gera-se um tabuleiro, **um solver por busca em largura classifica solúvel/insolúvel e mede a dificuldade pelo menor número de jogadas**, e há bancos de dados exaustivos de posições ([Carleton College](https://www.cs.carleton.edu/cs_comps/1617/sgoings2/final-results/summary.html), [Lamsade/Dauphine](https://www.lamsade.dauphine.fr/~cazenave/papers/RushHour.pdf), [Fogleman via guia de geração procedural](https://github.com/depuschm/procedural-generation-guidelines/blob/main/specific/puzzles/README.md)). Nossa variação evita o custo do solver completo: **gera-se "de trás para frente"** (a partir do tabuleiro vazio, inserindo blocos pela porta e embaralhando de modo reversível), de modo que a solução é conhecida por construção e depois **reexecutada** pelo motor de regras como prova. O método e os resultados medidos estão em `04-spec-gerador-procedural.md`.

## 11. Ferramenta de construção: Google AI Studio (Build)

- O modo Build cria um app **web com front-end React por padrão e um servidor Node**, com agente que gerencia vários arquivos; o código pode ser visto na aba Code, **baixado em ZIP** ou **sincronizado com GitHub** (duas vias), e importado do GitHub ([Google AI for Developers](https://ai.google.dev/gemini-api/docs/aistudio-build-mode)).
- Apps que usam a API Gemini guardam a chave no servidor; se baixar o ZIP, é preciso configurar `GEMINI_API_KEY` no hospedagem ([mesma página](https://ai.google.dev/gemini-api/docs/aistudio-build-mode)). **Como o nosso jogo não usa IA, o projeto não deve importar a API Gemini nem depender do servidor.**
- A publicação oficial do Build é no Cloud Run; para um PWA offline, o resultado final deve ser um **site estático** (pasta `dist`) servido por HTTPS, o que é compatível com qualquer hospedagem estática.

## 12. Lacunas e incertezas

- A página da Play Store do jogo do link não lista fases, poderes ou obstáculos; a análise usa os líderes do gênero.
- Os números de receita (US$ 100 mil/dia; US$ 1 milhão/mês) vêm de postagens e estudos de terceiros, não de relatórios oficiais; servem só como indício de tamanho de mercado.
- Detalhes de mecânicas raras (por exemplo, "camada") têm descrições curtas e ambíguas nas fontes; o GDD define a regra exata do nosso jogo.
- Comportamento de `100vh`/`100dvh`, `audioSession` e persistência de armazenamento deve ser **validado em um iPad real** antes de se fechar a versão 1.
