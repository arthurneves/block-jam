# Block Jam - To-do

Ideias para depois, a serem planejadas junto com as mudancas de visual.

## Dica

- [ ] Mostrar um fantasma da peca na posicao de destino da Dica, alem da linha/seta atual.
- [ ] Dica sugere a mesma peca em duas Dicas seguidas (fase 77). Detalhes abaixo.
- [ ] Dica da fase 77 precisa de muitas jogadas (98 contra par 28). Detalhes abaixo.

### Dica: mesma peca em duas Dicas seguidas

Regra desejada: cada Dica mostra um unico movimento de uma peca (o app pode calcular varios passos por dentro, mas o jogador ve um destino so). Se o jogador fez o movimento como a Dica mostrou, a Dica seguinte tem de ser de outra peca.

O que foi observado (jogo real, modo de teste, fase 77, seed 20261211, sessao mxmqeoai-gn531 do log block-jam-testlog-2026-12-14-Usando-Dica-5-testes-85-e-77.json): terminou com 98 jogadas e 96 Dicas, e a regra foi quebrada duas vezes.

- Jogadas 62 e 63, peca 4: primeiro dx -1, dy +2 (3 passos); depois, com uma Dica entre as duas, dx 0, dy -1 (1 passo).
- Jogadas 68 e 69, peca 11: primeiro dx -3, dy -1 (4 passos); depois, com uma Dica entre as duas, dx +1, dy 0 (1 passo).

Tambem na fase 85 (sessao mxmqkn4d-5qocz): as jogadas 7, 23 e 33 nao tiveram Dica propria (o jogador refez o arrasto da mesma peca, provavelmente por nao ter parado exatamente no destino mostrado). Isso nao e erro da Dica, mas vale ver se o destino aceita uma tolerancia.

Por que e estranho: o teste tests/hint-consolidated.test.ts passa nas fases 6, 13, 27, 56, 77 e 85 com zero repeticoes de peca (77 em 93 arrastos, 85 em 37). Ou seja, a simulacao nao reproduz o problema; algo do jogo real difere.

Hipoteses:

- O jogador nao chegou exatamente ao destino mostrado, entao o estado real difere do estado simulado e a Dica seguinte parte de outro tabuleiro.
- O consolidate (src/engine/hint.ts) para de somar passos por causa do limite MAX_MERGE = 6 ou porque o proximo passo voltaria a uma casa ja passada; nesse caso a Dica seguinte volta a ser da mesma peca.
- O conjunto avoid do jogo (posicoes de antes de cada arrasto, lidas da pilha de desfazer em GameLoop.requestHint) difere do conjunto usado no teste.

Como investigar:

- Gravar no log de teste cada Dica (peca, destino, se saiu da busca normal, da solucao do gerador ou da busca guiada) para comparar com a jogada feita logo depois.
- Reproduzir no teste as jogadas 1 a 62 da sessao acima (piece, dx, dy) e conferir qual Dica sai na jogada 63.
- Testar MAX_MERGE maior e ver se as duas repeticoes somem.

Pronto quando: a fase 77 for jogada so com Dicas, seguindo o destino mostrado, sem nenhuma peca repetida em Dicas seguidas; o teste deve cobrir o caso reproduzido.

### Dica: eficiencia na fase 77

O que foi observado: fase 77 (tabuleiro 9x7, 20 blocos, ocupacao 0,82) terminou so com Dicas em 98 jogadas, 96 Dicas e cerca de 226 s, contra par 28. A fase 85 terminou em 43 jogadas (par 28) e cerca de 99 s. No teste simulado, a 77 usou 93 arrastos.

Por que importa: muitas jogadas da 77 sao ajustes de 1 passo de pecas que so abrem espaco; parte vem da busca guiada pela solucao do gerador (src/engine/hint.ts, guidedHint), que prioriza ficar parecido com a solucao do gerador, nao o menor numero de jogadas.

Ideias:

- Usar um orcamento de busca maior ou escalonado quando a busca normal falha (hoje GUIDED_BUDGET = 400) e medir quantas jogadas a fase passa a ter.
- Melhorar a nota da busca guiada (hoje diferenca para a posicao mais proxima da solucao, peso 5, mais o numero de jogadas) para tambem premiar pecas mais perto do portao correspondente.
- Medir no teste a razao jogadas/par por fase e passar a exigir um limite (por exemplo, ate 2,5 vezes o par).
- Conferir o tempo de resposta da Dica no celular; no teste, as 93 Dicas da fase 77 levaram cerca de 15 s no total, e quando a busca guiada roda a Dica pode demorar a aparecer. Se for perceptivel, mover o calculo para o worker (src/worker) ou limitar o orcamento.

Pronto quando: a fase 77 jogada so com Dicas fica perto do que a 85 faz hoje (menos de 2,5 vezes o par) e a Dica responde sem pausa perceptivel no celular.

## Visual

- [ ] Rodada de melhorias visuais para deixar o jogo mais bonito (definir escopo junto com a Dica fantasma).

## Timer

- [ ] Timer por fase.
- [ ] Novo poder: congelar o timer por algum tempo.

## Mecanicas

- [ ] Pensar em novas mecanicas.
