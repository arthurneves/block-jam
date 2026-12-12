# 04 — Spec: Gerador Procedural de Fases e Garantia de Solubilidade

Código de referência validado: `reference/engine.ts` (motor + verificador + solver + gerador) e `reference/fuzz.ts` (teste em massa). **O agente do AI Studio deve portar esse código para o projeto**, não reinventá-lo (ver `10-guia-ai-studio.md`). Regras do jogo: `02-GDD`. Tipos e arquitetura: `03-spec-tecnica.md`.

## 1. Contrato

> Para qualquer `(índice, semente, versão do gerador)`, `generate()` devolve **sempre** uma fase que (1) é determinística, (2) tem uma **solução-testemunha** que, reexecutada pelo motor de regras de produção, esvazia o tabuleiro **sem poderes**, e (3) nunca lança exceção.

O contrato é garantido por construção e por verificação, não por "fé":

| Camada | O que faz | Onde |
|---|---|---|
| G1 — Construção por jogo reverso | A fase nasce de um estado resolvido e recua por movimentos reversíveis; logo existe um caminho de volta | `tryGenerate` |
| G2 — Testemunha armazenada | A sequência de movimentos unitários que resolve fica na fase (`level.witness`) | `Level.witness` |
| G3 — Verificação por reexecução | `verify()` reaplica a testemunha com as **mesmas funções** (`canMove`, `applyMove`, `settle`) usadas no jogo; fase reprovada é descartada | `verify` |
| G4 — Escada de contingência | Se não sai fase boa, relaxa parâmetros, depois reduz blocos, depois gera fase mínima e, por último, usa uma fase fixa conferida à mão; nunca lança erro | `generate`, `FALLBACK_LEVEL` |
| G5 — Fuzz em CI | Rodar milhares de sementes por faixa de dificuldade com 0 falhas aceitas | `fuzz.ts` |

Propriedade adicional (RC-11 do GDD): como todo movimento é reversível e o jogo tem Desfazer ilimitado, o jogador **nunca fica preso**: pode voltar ao início, que é solúvel.

## 2. Por que jogo reverso

Gerar um tabuleiro aleatório e depois tentar resolver (gerar-e-testar) é caro e deixa fases impossíveis passarem se o solver for limitado. O método padrão para quebra-cabeças de deslizar do tipo Rush Hour é construir a partir de uma solução e embaralhar de volta, ou procurar fases difíceis dentro do espaço de estados ([Carleton College, projeto de geração de Rush Hour](https://www.cs.carleton.edu/cs_comps/1617/sgoings2/final-results/summary.html); [artigo de busca de fases difíceis para Rush Hour](https://www.lamsade.dauphine.fr/~cazenave/papers/RushHour.pdf); [diretrizes de geração procedural de puzzles](https://github.com/depuschm/procedural-generation-guidelines/blob/main/specific/puzzles/README.md)). Nosso gerador usa a primeira família, com inserções intercaladas para produzir **dependências reais** entre blocos.

## 3. Algoritmo (visão passo a passo)

Entrada: `index`, `seed`, `Params = paramsForLevel(index)`.

1. **PRNG determinístico**: `mulberry32` com semente `seed ^ hash(index) ^ hash(tentativa)`; só aritmética inteira, para dar o mesmo resultado em qualquer dispositivo. Nunca usar `Math.random()`.
2. **Portas** (`mkGates`): para cada cor, 1 ou 2 portas (comprimento 1–3) em lados aleatórios, sem sobreposição, com **teto de ~42% do perímetro** coberto por portas (sem esse teto, os blocos saíam rápido demais e a fase ficava trivial).
3. **Paredes**: sorteadas conforme a fase; as bocas das portas ficam sempre livres.
4. **Definição dos blocos**: cores balanceadas por "saco" embaralhado; formas sorteadas dentro do nível de complexidade; cada forma **deve caber** em ao menos uma porta da sua cor. Blocos com seta recebem eixo **perpendicular à faixa** da porta que usam (defeito encontrado e corrigido no protótipo: seta no eixo errado impedia o bloco de se alinhar à porta).
5. **Jogo reverso com inserções intercaladas**:
   - Para cada bloco, procura uma posição de **boca de saída** (onde ele sairia agora) que tenha um passo legal para uma célula **da qual ele não sairia**; é a "entrada" do bloco no tabuleiro.
   - Coloca o bloco ali, dá o passo para fora da boca e faz **embaralhos reversíveis** (movimentos unitários aleatórios, aceitando só os que **não** deixam nenhum bloco capaz de sair).
   - Invariante: logo após cada etapa, nenhum bloco do tabuleiro consegue sair. Assim, no jogo direto, cada saída exige movimentos prévios.
   - Se o tabuleiro satura, para com menos blocos (aceito se ≥ 3).
6. **Testemunha**: é a linha do tempo invertida (movimentos opostos, em ordem reversa). As inserções viram saídas automáticas pelo próprio motor.
7. **Decoração guiada pela testemunha**: reexecuta a testemunha e anota, para cada bloco/porta, **quantas saídas já ocorreram na primeira vez que ele foi usado**. Contadores de gelo são sorteados entre 1 e esse valor; assim a restrição nunca contradiz a ordem da testemunha.
8. **Reverificação**: roda `verify()` de novo na fase decorada. Falhou, descarta.
9. **Portão de qualidade**: roda o solver limitado; se o par achado for menor que `blocos × (1 + minExtra)`, a fase é "fácil demais" e é descartada (até a escada relaxar).
10. **Escada** (`generate`): tentativas 0–29 com parâmetros plenos; 30–49 com `minExtra = 0`; 50–69 com 70% dos blocos; 70–89 com fase mínima; por fim `FALLBACK_LEVEL`. **Toda fase devolvida em qualquer degrau passou por `verify()`.**

### 3.1 Contrato das mecânicas (decoração)

O quadro geral: cada trava é um **predicado sobre a linha do tempo de saídas** da testemunha.

| Tipo de trava | Mecânicas | Como o gerador deriva o parâmetro |
|---|---|---|
| Contador | Gelo (porta/bloco), caixote, cadeado | `N ≤` saídas já ocorridas no primeiro uso do alvo |
| Dependência de um bloco | Corda/tesoura, chave, oculto | Dependência é escolhida entre blocos que a testemunha já tira em ordem |
| Paridade | Porta que alterna, cortina | Paridade conferida na testemunha; se conflitar, a mecânica é descartada |
| Pavio | Bomba | A testemunha retira a bomba antes de esgotar o pavio |
| Só visual/estado | Neblina, camadas, combinado | Reserva de células e eventos entram na linha do tempo |

Mecânicas **monotônicas** (sair nunca prejudica) permitem ao solver sair "gulosamente"; as **não monotônicas** exigem busca completa e ficam para depois (P2).

Regra de ouro para qualquer mecânica nova: **a verificação (`verify`) deve continuar sendo a única autoridade**. Se uma decoração quebra a testemunha, descarta a fase e tenta de novo; nunca "conserta" no escuro.

## 4. Diretor de dificuldade (`paramsForLevel`)

Rampa global `t = min(1, (n-1)/120)` e sinal "batida": `beat = 1` para chefe (n % 10), `0,6` para difícil (n % 5), `0` nas demais. O arquivo de referência usa estas fórmulas:

| Parâmetro | Fórmula |
|---|---|
| Lado do tabuleiro | `round(5 + 4t + beat)`, no máx. 10 × 12 (altura +1 após a fase 20) |
| Blocos-alvo | `round(3 + 17t + 3·beat)` |
| Cores | `min(9, round(2 + 6t + beat))` |
| Complexidade de forma | 1 (fases 1–2), 2 (3–7), 3 (8–19), 4 (20+) |
| Embaralhos entre inserções | `round(6 + 26t + 8·beat)` |
| Folga mínima (par ≥ blocos × (1+x)) | 0 nas fases 1–3; depois `min(0,6, 0,1 + 0,4t + 0,15·beat)` |
| Paredes | 0 até a fase 11; depois `round(1 + 4t)` |
| Setas / gelo em bloco / gelo em porta | probabilidades que começam nas fases 15 / 25 / 6 |

A curva em dente de serra e a troca de "mais blocos" por "mais regras" a partir da fase 100 estão no GDD (§6).

## 5. Solver e dica

`solve()` é um solver de **macro-jogadas** (arrastar um bloco até uma posição alcançável), com saída gulosa quando é seguro e busca melhor-primeiro com orçamento de nós. Ele é **correto, mas incompleto**: se devolve uma solução, ela é válida; se estoura o orçamento, não prova nada.

Usos:
- **Par** (estrelas): menor solução achada. É limite superior do ótimo.
- **Dica**: próxima macro-jogada do melhor caminho a partir do estado atual.
- **Portão de qualidade** da geração.

Regras de segurança:
- A garantia de solubilidade **nunca depende do solver**; depende só da testemunha verificada (G1–G3).
- Quando o solver falha, o par cai para um valor estimado (ver §7.3) e a dica usa a testemunha, se o jogador ainda estiver sobre ela, ou mostra "desfaça até aqui" apontando o estado mais próximo da testemunha.

## 6. Determinismo e versão

- Chave de fase: `(profileSeed, índice, GEN_VERSION)`. Mudar o algoritmo exige **incrementar `GEN_VERSION`**; fases já concluídas guardam só estrelas/melhor resultado, nunca o layout, então não quebram.
- A fase do Diário usa `seed = hash("daily-" + AAAA-MM-DD)` e a **versão do gerador congelada** na data para ficar igual em qualquer aparelho.
- Aritmética: apenas inteiros (`Math.imul`, `>>> 0`); sem `Math.sin`, `Math.random` ou ordem de iteração de `Set`/`Map` dependente de inserção não determinística.
- Teste de determinismo: gerar o mesmo `(índice, semente)` duas vezes e comparar *hash* do JSON da fase.

## 7. Resultados medidos do protótipo (fuzz real)

Execução em 11/12/2026: `npx tsx fuzz.ts 30` em Node, 30 sementes por fase, 15 fases amostradas (1, 3, 5, 8, 10, 15, 20, 30, 40, 50, 60, 80, 100, 150, 200) = **450 fases**. Relatório bruto em `reference/fuzz-report.txt`.

**Resultado de solubilidade: 450 de 450 fases passaram em `verify()` (reexecução da testemunha). Mensagem final: `ALL LEVELS CERTIFIED`.** Uma execução anterior, com versão mais antiga do gerador, também certificou 720 de 720 fases; ela é citada só como histórico.

| Fase | Blocos (média) | Cores | Tabuleiro | Preenchimento | Tempo médio de geração | Tentativas | Resolvidas pelo solver | Par − blocos |
|---|---|---|---|---|---|---|---|---|
| 1 | 3 | 2 | 5×5 | 0,17 | 1,4 ms | 1 | 30/30 | −0,1 |
| 5 | 5 | 3 | 6×6 | 0,26 | 17 ms | 31 | 30/30 | −0,3 |
| 10 | 6,8 | 3 | 6×6 | 0,57 | 60 ms | 15 | 30/30 | 1,8 |
| 20 | 6,9 | 4 | 7×7 | 0,53 | 148 ms | 13 | 30/30 | 3,3 |
| 40 | 8,3 | 5 | 7×8 | 0,54 | 155 ms | 9 | 29/30 | 4,6 |
| 60 | 9,5 | 6 | 8×9 | 0,49 | 490 ms | 21 | 27/30 | 4,0 |
| 100 | 10,6 | 8 | 9×10 | 0,44 | 1.028 ms | 24 | 19/30 | 0,1 |
| 150 | 12,5 | 9 | 10×11 | 0,42 | 1.532 ms | 25 | 22/30 | 1,5 |
| 200 | 11,7 | 9 | 10×11 | 0,39 | 1.432 ms | 24 | 23/30 | 1,1 |

(Tabela completa, com contagem de gelo e setas, em `reference/fuzz-report.txt`. "Par − blocos" mede as jogadas extras de estacionamento que a fase exige além de uma por bloco; é o sinal de que a fase tem planejamento real.)

### 7.1 O que isso prova
- A **garantia de solubilidade vale** no protótipo, nas 15 faixas amostradas, inclusive com gelo e setas.
- A escada nunca precisou do `FALLBACK_LEVEL` no fuzz.

### 7.2 O que isso não prova (limites honestos)
1. **Densidade abaixo do alvo.** O diretor pede até 20+ blocos nas fases altas, mas a média real em fases 100–200 é de 11–12 blocos e o preenchimento cai a 0,39–0,44. O alvo de produção é **preenchimento ≥ 0,5 e ≥ 15 blocos** nas fases ≥ 100. Hoje o protótipo satura o tabuleiro antes disso.
2. **Velocidade.** A geração de fases altas leva ~1 a 1,5 s por fase em Node, sem otimização e com a máquina de testes carregada. Isso é inaceitável na thread principal. Mitigação obrigatória: *Web Worker*, pré-geração das próximas 3 fases, cache em IndexedDB e otimização (ver §8). Não há medição em iPad real; o iPad deve ser medido.
3. **Solver incompleto nas fases altas** (19/30 na fase 100). Sem par, estrelas e dica precisam de plano B (§7.3).
4. **Testemunha longa e não ótima.** A testemunha é o inverso do embaralhamento: segundo o fuzz, ~800 movimentos unitários na fase 10, ~2.500 na fase 40 e ~4.200–5.000 nas fases ≥ 100. Numa amostra extra de 8 sementes, a fase 10 tinha ~1.040 unitários (~710 trocas de bloco consecutivas) e a fase 60 ~2.650 (~2.070). Ela serve como **certificado**, não como solução humana nem como dica direta.
5. **Mecânicas medidas só até as P0** (parede, gelo em porta, gelo em bloco, seta). Mecânicas P1/P2 não foram prototipadas.
6. **Dificuldade percebida não foi medida com pessoas.** "Par − blocos" é um proxy, não uma garantia de diversão.

### 7.3 Plano B para par e dica quando o solver falha
1. Tentar o solver com orçamento maior em segundo plano (Worker), enquanto o jogador já joga.
2. Compactar a testemunha: remover pares de movimentos que se anulam e fundir movimentos consecutivos do mesmo bloco em uma "macro"; usar esse comprimento como par provisório (conservador, maior que o par real) e marcar a fase como "par estimado".
3. Estrelas com par estimado usam margens mais folgadas (★★ ≤ 2 × par, ★★★ ≤ 1,4 × par) e só valem para a medalha dessa fase; o melhor resultado do jogador (mínimo histórico) substitui o par se for menor.
4. Dica: se o estado atual é um estado da testemunha, mostrar o próximo trecho da testemunha compactado; caso contrário, rodar o solver a partir do estado atual; por último, sugerir "desfazer" até o último estado conhecido da testemunha.

## 8. Backlog de ajuste do gerador (antes de considerar pronto)

| # | Ajuste | Motivo | Critério de pronto |
|---|---|---|---|
| T1 | Portas mais largas e com mais folga na boca | Saturação do tabuleiro | ≥ 15 blocos e preenchimento ≥ 0,5 nas fases ≥ 100 |
| T2 | Limpar a faixa de entrada com movimentos dirigidos, em vez de apenas rejeitar embaralhos | Menos tentativas, mais blocos | Tentativas médias ≤ 8 |
| T3 | Detecção incremental de "bloco capaz de sair" em vez de varredura total a cada passo | Velocidade | p95 ≤ 400 ms no Worker em iPad; ≤ 150 ms em PC |
| T4 | Portão de qualidade mais barato (heurística antes do solver) | Velocidade | Menos de 30% do tempo de geração no portão |
| T5 | Banco de sementes pré-aprovadas (fase de índice N → semente boa) embarcado no app | Caminho rápido e qualidade estável | Fases 1–60 saem do banco em < 5 ms |
| T6 | Minimizar a testemunha com o solver quando possível | Dica melhor e par melhor | Testemunha compactada ≤ 3 × blocos |
| T7 | Solver mais forte (A* com poda por bloqueios) | 19/30 → ≥ 28/30 | Resolvidas pelo solver ≥ 93% nas fases altas |
| T8 | Protótipo das mecânicas P1 (caixote, estrela, camadas, chave, corda) com o mesmo `verify` | Variedade | Fuzz de 10.000 por mecânica, 0 falhas |

T1–T3 são **bloqueantes** da v1.0; T4–T8 são desejáveis.

## 9. Fuzz de produção (G5)

- Por **faixa de dificuldade** (1–10, 11–30, 31–60, 61–100, 101–200, 201+): **10.000 sementes cada**, rodando em Node na CI/máquina local.
- Critérios: 100% `verify` ok; 0 exceções; 0 uso do `FALLBACK_LEVEL` (alerta se > 0,1%); determinismo (duas execuções com *hash* igual); distribuição de blocos, preenchimento e par registrada e comparada com o alvo.
- Reproduzir qualquer falha: o relatório imprime `(índice, semente)`; o teste de regressão guarda esses casos.
- Teste adicional de **conformidade cruzada**: gerar a fase no Worker de produção e verificar com o mesmo código no thread principal.
- Em tempo de execução, antes de entregar a fase ao jogador, o app roda `verify()` de novo (custo desprezível perto da geração); se falhar, regera com a próxima tentativa e registra um contador local de erro.

## 10. Variações e rejogabilidade pelo gerador

- **Semente de perfil** (sorteada na instalação): cada instalação tem sua própria sequência de fases.
- **Código de semente** (modo Zen/Personalizado): texto curto no formato `BJ1-<versão>-<parâmetros em base32>-<semente>` que reproduz a mesma fase em outro aparelho.
- **Pacotes de regras** (GDD §9) mudam as probabilidades de cada mecânica sem alterar o algoritmo.
- **Cartas do modo Caos** são modificadores de `Params` aplicados antes de gerar.

## 11. Critérios de aceite do gerador

| ID | Critério | Medida |
|---|---|---|
| AC-GEN-01 | 100% das fases passam em `verify` | Fuzz 10.000 por faixa |
| AC-GEN-02 | Determinismo | Hash idêntico em 2 execuções e em Node versus Safari |
| AC-GEN-03 | `generate` nunca lança | Fuzz + sementes extremas (0, 2³²−1, negativas) |
| AC-GEN-04 | Fases 1–2 impossíveis de perder e com par = nº de blocos | Teste dedicado |
| AC-GEN-05 | Densidade e variedade nos alvos de produção (T1) | Relatório do fuzz |
| AC-GEN-06 | Tempo p95 no Worker (T3) | Medição no iPad real |
| AC-GEN-07 | Nenhum bloco inicialmente pronto para sair (`immediateExits = 0` a partir da fase 3) | Fuzz |
| AC-GEN-08 | Toda mecânica ativa em uma fase aparece no `level.meta.mechanics` e já foi apresentada ao jogador | Teste de integração |
