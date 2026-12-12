# 01 — PRD: Block Jam (título provisório)

Versão 1.0 · 11/12/2026 · Plataforma-alvo: iPad (PWA instalada) · Construção: Google AI Studio (Build)

## 1. Visão

Um quebra-cabeça de blocos deslizantes no estilo "Block Jam": o jogador arrasta blocos coloridos até a porta da mesma cor e eles saem do tabuleiro. É um jogo **pessoal, 100% offline, sem anúncios, sem IA, sem contas e sem compras**, desenhado para o iPad em tela cheia, com **fases infinitas geradas por um motor procedural que prova que cada fase tem solução sem usar poderes**, e com muita "emoção" na vitória: som, confete por toda a tela e baús de tesouro.

Pesquisa de base: `00-pesquisa-block-jam.md`.

## 2. Problema e oportunidade

- Os jogos do gênero são ótimos, mas vêm com anúncios, vidas com espera, compras, rastreamento e dependência de conexão. O jogo do link, por exemplo, "contém anúncios" e declara coleta de localização e identificadores ([Google Play](https://play.google.com/store/apps/details?id=com.color.block.jam.color.wood.jam.block.fever&hl=pt_BR)).
- Fases fixas acabam; o jogador termina o conteúdo e a rejogabilidade morre. Geração procedural com verificação resolve isso, desde que nunca produza fase impossível.
- Nenhum título comercial do gênero é feito para ocupar uma tela de iPad inteira e ser instalado como app local sem loja.

## 3. Usuário e contexto de uso

| Item | Descrição |
|---|---|
| Usuário | Uma pessoa (uso pessoal), perfil técnico, joga em sessões curtas (1–15 min) |
| Dispositivo | iPad (qualquer tamanho moderno, de 8,3" a 13"), retrato e paisagem, toque e Apple Pencil |
| Conectividade | Instala uma vez com internet; depois usa sempre offline (modo avião incluído) |
| Idioma | Português do Brasil (padrão) com textos centralizados para tradução futura |

## 4. Objetivos e não objetivos

### Objetivos
1. **Fidelidade ao gênero**: regra de 2 segundos, fases curtas, obstáculos novos em ritmo constante, poderes e baús.
2. **Rejogabilidade alta**: fases infinitas e determinísticas por semente, vários modos, variações de regra, coleções e desafios diários.
3. **Garantia de solubilidade sem poderes**, certificada por reexecução da solução no motor de regras.
4. **Tela cheia no iPad** com layout adaptativo (retrato, paisagem, Split View, Stage Manager).
5. **UX e performance de nível comercial**: 60 fps garantidos e 120 fps em iPad com ProMotion, resposta ao toque imediata.
6. **Emoção na vitória**: som, confete em tela cheia, contagem de estrelas e abertura de baú.
7. **Zero rede**: nenhum pedido de rede em uso normal; todo o conteúdo e áudio embarcados.

### Não objetivos (v1)
- Anúncios, compras, moeda paga, vidas com espera, energia, notificações.
- IA generativa ou modelos de linguagem. (O solver e o gerador são algoritmos clássicos determinísticos; **não** são IA.)
- Contas, nuvem, ranking online, multijogador, eventos em tempo real.
- Publicação em loja de apps. (PWA instalada via Safari.)
- Reuso de arte, sons, nomes ou marcas de terceiros (Color Block Jam, Block Jam 3D etc.).

## 5. Requisitos funcionais

Prioridade: **P0** = necessário para a v1.0; **P1** = v1.1; **P2** = depois.

### 5.1 Núcleo de jogo
| ID | Requisito | Prio |
|---|---|---|
| FR-01 | Tabuleiro em grade com blocos poliminós coloridos, paredes e portas na borda | P0 |
| FR-02 | Arrastar um bloco com o dedo ou a Apple Pencil; o bloco segue o toque, desliza pelas células livres, não atravessa outros blocos nem paredes e não "pula" células | P0 |
| FR-03 | Saída automática: o bloco sai quando sua largura cabe inteira na porta da mesma cor e o caminho reto até ela está livre; a saída pode encadear outras | P0 |
| FR-04 | Desfazer ilimitado e Reiniciar sempre disponíveis e gratuitos | P0 |
| FR-05 | Vitória ao esvaziar o tabuleiro; contagem de jogadas (um arrasto = uma jogada) e estrelas | P0 |
| FR-06 | Detecção de beco sem saída (por exemplo, bloco sem porta possível) com aviso e sugestão de desfazer | P1 |
| FR-07 | Dica: mostra a próxima jogada correta a partir do estado atual | P0 |

### 5.2 Fases e geração procedural
| ID | Requisito | Prio |
|---|---|---|
| FR-10 | Fases infinitas; cada fase é função determinística de (semente do perfil, índice, versão do gerador) | P0 |
| FR-11 | **Toda fase gerada passa por verificação: a solução-testemunha é reexecutada pelo motor de regras de produção e deve esvaziar o tabuleiro sem poderes**; fase reprovada é descartada e regerada | P0 |
| FR-12 | Diretor de dificuldade com curva em dente de serra (fase difícil a cada 5, chefe a cada 10) | P0 |
| FR-13 | Geração em *Web Worker* com pré-geração das próximas 3 fases e cache local | P0 |
| FR-14 | Cálculo de *par* (jogadas de referência) por solver limitado para estrelas e dica | P0 |
| FR-15 | Tutorial implícito: as fases 1–2 não podem ser perdidas; cada mecânica nova é apresentada numa fase dedicada e simples | P0 |
| FR-16 | Gerador personalizado (tamanho, cores, mecânicas) com código de semente copiável | P1 |
| FR-17 | Formas de tabuleiro irregulares (buracos e máscaras) | P1 |

### 5.3 Mecânicas (detalhe no GDD)
| ID | Requisito | Prio |
|---|---|---|
| FR-20 | Parede/pedra imóvel | P0 |
| FR-21 | Porta de gelo (abre após N saídas) e bloco de gelo (descongela após N saídas) | P0 |
| FR-22 | Bloco com seta (move em um eixo) | P0 |
| FR-23 | Caixote (bloco oculto revelado após N saídas) | P0 |
| FR-24 | Porta/bloco estrela (curinga) | P0 |
| FR-25 | Bloco em camadas, bloco combinado, chave e cadeado, corda e tesoura | P1 |
| FR-26 | Bomba/dinamite com pavio (nunca fatal fora do modo Desafio) | P1 |
| FR-27 | Porta que muda de cor/tamanho, cortina, portal, esteira, neblina | P2 |

### 5.4 Poderes
| ID | Requisito | Prio |
|---|---|---|
| FR-30 | Martelo, Aspirador de cor, Foguete, Chave-mestra, Congelar tempo (só modos com tempo), Dica | P0 |
| FR-31 | Estoque local por poder; obtido por baús, vitórias e loja interna com moedas do jogo | P0 |
| FR-32 | Poderes nunca são necessários: toda fase é completável sem eles | P0 |
| FR-33 | Medalha "sem poderes" por fase | P1 |

### 5.5 Modos
| ID | Requisito | Prio |
|---|---|---|
| FR-40 | Aventura (infinita, por mundos de 25 fases, rejogável) | P0 |
| FR-41 | Diário (semente por data, arquivo dos últimos 30 dias) | P0 |
| FR-42 | Tempo (relógio calculado a partir da solução, sem vidas) | P1 |
| FR-43 | Perfeito (sem relógio, limite de jogadas igual ao par) | P1 |
| FR-44 | Caos (corrida de 10 etapas com cartas que alteram regras) | P1 |
| FR-45 | Zen (sem pontuação, gerador personalizado) | P1 |

### 5.6 Recompensas, baús e coleções
| ID | Requisito | Prio |
|---|---|---|
| FR-50 | Baús de tesouro de 4 níveis (Madeira, Prata, Ouro, Diário) com animação de abertura e confete | P0 |
| FR-51 | Conteúdo: moedas, poderes, peças de coleção, temas, estilos de confete; garantias determinísticas de raridade (*pity*) | P0 |
| FR-52 | Álbuns de coleção com recompensas por álbum | P1 |
| FR-53 | Sequência diária de 7 dias com baú semanal | P1 |
| FR-54 | Conquistas e estatísticas | P1 |
| FR-55 | Loja interna (cosméticos e poderes) paga apenas com moedas do jogo | P1 |

### 5.7 Celebração, áudio e animação
| ID | Requisito | Prio |
|---|---|---|
| FR-60 | Celebração de fase concluída: câmera lenta curta, faixa de vitória, **confete em toda a tela**, fanfarra, estrelas e moedas voando | P0 |
| FR-61 | Celebração ampliada para chefe, mundo concluído e recorde (fogos radiais e confete dourado) | P1 |
| FR-62 | Sons de arrastar, encaixe, saída, combo, derrota e interface sintetizados via Web Audio (sem arquivos obrigatórios) | P0 |
| FR-63 | Música ambiente leve e opcional, com camada de tensão perto do fim | P2 |
| FR-64 | Opção de **movimento reduzido** que substitui flashes e tremor por animações suaves | P0 |

### 5.8 PWA e dados
| ID | Requisito | Prio |
|---|---|---|
| FR-70 | Instalável pela Tela de Início, abre em tela cheia sem barras do navegador | P0 |
| FR-71 | 100% offline após o primeiro carregamento: todo o código, fontes, imagens e sons pré-armazenados em cache | P0 |
| FR-72 | Progresso salvo localmente (IndexedDB), com `storage.persist()` solicitado | P0 |
| FR-73 | Exportar e importar o progresso em arquivo JSON, com lembrete de *backup* | P0 |
| FR-74 | Atualização controlada do app, aplicada apenas entre fases | P0 |
| FR-75 | Configurações: som, música, movimento reduzido, tema, mão dominante, canhoto/destro dos botões | P0 |

## 6. Requisitos não funcionais

| ID | Requisito | Meta mensurável |
|---|---|---|
| NFR-01 | Fluidez | 60 fps estáveis; 120 fps quando o iPad oferece ProMotion; nenhum quadro > 25 ms durante o confete |
| NFR-02 | Latência de toque | Do `pointerdown` ao feedback visual < 50 ms |
| NFR-03 | Partida a frio offline | Do toque no ícone à tela inicial jogável < 1,5 s em iPad de 2021 ou mais novo |
| NFR-04 | Tamanho | Pacote inicial ≤ 600 KB comprimido sem áudio externo; ≤ 2 MB total em cache |
| NFR-05 | Geração de fase | Nunca bloqueia a thread principal; fase seguinte sempre pré-gerada; meta de p95 ≤ 400 ms no *worker* após o ajuste do gerador (protótipo medido: ver doc 04) |
| NFR-06 | Rede | 0 requisições externas; CSP com `connect-src 'self'` e sem `unsafe-eval` |
| NFR-07 | Confiabilidade | 0 fases não verificadas no jogo; 0 perda de progresso após fechar o app à força |
| NFR-08 | Acessibilidade | Alvos de toque ≥ 44 pt; contraste AA; cores com **marcação por formas/símbolos** (modo daltônico); movimento reduzido |
| NFR-09 | Memória | < 200 MB em uso; sem vazamento após 100 fases seguidas |
| NFR-10 | Privacidade | Nenhum dado sai do aparelho; sem permissões; sem *analytics* |

## 7. Métricas de sucesso (pessoais)

- Jogar 30 fases seguidas sem nenhuma fase impossível, sem tela travada e sem queda perceptível de fluidez.
- Modo avião: abrir o app, jogar e fechar sem nenhuma mensagem de erro.
- Meta de "emoção": a vitória deve provocar vontade de "só mais uma fase"; checar em teste de uso se a transição vitória → próxima fase leva ≤ 3 toques e ≤ 4 s.
- Relatório de *fuzz* do gerador: 100% das fases verificadas em 10.000 sementes por faixa de dificuldade (ver plano de testes).

## 8. Escopo da v1.0

**Dentro**: núcleo, 5 mecânicas P0, 6 poderes, modos Aventura e Diário, baús de 4 níveis, celebração completa, PWA offline, exportação de progresso, 5 mundos temáticos.
**Fora (v1.1+)**: modos Tempo/Perfeito/Caos/Zen, álbuns, mecânicas P1/P2, tabuleiros irregulares.

## 9. Riscos e mitigação

| Risco | Impacto | Mitigação |
|---|---|---|
| iOS apaga dados do site após 7 dias de inatividade no Safari | Perda de progresso e cache | Instalar na Tela de Início (contador próprio), `storage.persist()`, exportação com lembrete |
| Áudio mudo no iPad (interruptor de silêncio, contexto suspenso) | Perde a emoção da vitória | Desbloqueio no primeiro toque, `audioSession.type='playback'`, retomada ao voltar do segundo plano |
| Gerador lento ou fase "fácil demais" em níveis altos | Jogo sem desafio | Protótipo de referência medido (ver doc 04); worker + pré-geração + escada de qualidade |
| Agente do AI Studio criar servidor/API de IA por padrão | Viola "sem IA" e "offline" | Prompt mestre proíbe; teste de aceite varre dependências e rede |
| `100vh/dvh` e safe-area se comportarem diferente no iPad | Barras em branco na tela cheia | Medição por sonda DOM, teste em iPad real, fallback documentado |
| Semelhança excessiva com jogos comerciais | Risco de IP em eventual publicação | Arte, sons e nomes próprios; mecânicas de regra não são protegidas, assets são |

## 10. Premissas

- O projeto será servido por HTTPS em hospedagem estática (por exemplo, GitHub Pages, Netlify ou Cloudflare Pages) para o service worker funcionar; a pré-visualização do AI Studio serve só para iterar o visual e a jogabilidade.
- O iPad terá iPadOS 17 ou mais novo. Recursos mais novos (`audioSession`) têm *fallback*.
- Um único perfil por instalação.

## 11. Perguntas em aberto

1. Nome final do jogo e identidade visual (paleta e mascote).
2. Preferência de orientação principal (retrato ou paisagem) — a v1 suporta ambas.
3. Música ambiente entra na v1 ou fica para depois? (padrão: P2)
4. Idioma adicional (inglês) na v1?

## 12. Rastreabilidade

Cada requisito acima tem critérios de aceite em `08-plano-de-testes-e-aceite.md` e tarefas em `09-roadmap-e-backlog.md`.
