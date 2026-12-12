# 05 — Spec de UX/UI para iPad

Alvo: iPad em PWA instalada, usando a **tela inteira**. Referências de plataforma estão em `00-pesquisa-block-jam.md` §9 (por exemplo, [OpenPWA sobre iOS Safari](https://openpwa.net/reference/platforms/ios-safari/) e o [guia de iOS PWA de fozzedout](https://gist.github.com/fozzedout/5e77925381991a9570151550992baf14)).

## 1. Princípios de UX

1. **Uma mão, um dedo**: tudo jogável com um dedo; botões frequentes ao alcance do polegar.
2. **Feedback em < 50 ms** a cada toque; nada de toque "morto".
3. **Sem fricção**: nenhum login, termos, anúncio ou pop-up; abrir e jogar em um toque.
4. **Sem punição**: Desfazer e Reiniciar sempre visíveis; sem vidas.
5. **Clareza antes de brilho**: o tabuleiro é o herói; HUD discreto; cores e símbolos legíveis.
6. **Ritmo**: vitória → próxima fase em ≤ 3 toques, mas com um momento de festa que o jogador pode pular.

## 2. Tela cheia e áreas seguras

| Item | Especificação |
|---|---|
| `<meta viewport>` | `width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no` |
| Modo de app | `display: standalone` no manifesto + `<meta name="apple-mobile-web-app-capable" content="yes">` + `apple-mobile-web-app-status-bar-style=black-translucent` |
| Fundo | O canvas de fundo e o FX ocupam **100% da viewport**, incluindo atrás da barra de status e do indicador inicial |
| Conteúdo interativo | Dentro de `env(safe-area-inset-*)`, com margem mínima de 16 pt |
| Altura | Preferir `position: fixed; inset: 0` no contêiner raiz e medir a altura real com `ResizeObserver`. Um guia relata que `100dvh` e `100%` podem calcular errado na partida a frio de PWA com `viewport-fit=cover` e que `100vh` é o valor correto em modo standalone; tratar como **hipótese a testar em iPad real** (testar `100vh`, `100dvh` e `100%` e escolher o que ocupa a tela toda) ([gist](https://gist.github.com/fozzedout/5e77925381991a9570151550992baf14)) |
| Rotação | `orientation: any`; relayout instantâneo por `ResizeObserver`; o tabuleiro **não gira** sozinho (a menos que a opção "girar tabuleiro 90°" esteja ligada) |
| Multitarefa | Funcionar em qualquer retângulo (Split View, Slide Over, Stage Manager). Sem suposições de 4:3; layout por razão da janela |
| Estabilidade | `html, body { height:100%; overflow:hidden; overscroll-behavior:none; position:fixed; inset:0 }` para evitar rolagem elástica e barras |

## 3. Layouts

### 3.1 Retrato (referência 820 × 1180 pt)

```
┌──────────────────────────────┐  safe top
│ ≡  Fase 37 ★★☆   Moedas 240  │  HUD topo (56–72 pt)
│            ‹ par 9 ›  Jogadas 3 │
├──────────────────────────────┤
│                              │
│       TABULEIRO (cells)      │  centralizado, maior possível
│                              │
├──────────────────────────────┤
│ [↶] [Dica] [Martelo] [Cor] [Foguete] [Chave]   │  barra de poderes (88–104 pt)
└──────────────────────────────┘  safe bottom
```

### 3.2 Paisagem (referência 1180 × 820 pt)

HUD vai para uma **coluna lateral** (esquerda ou direita, conforme "mão dominante") com os poderes empilhados, deixando o tabuleiro com a altura máxima. Em janelas muito largas, o tabuleiro fica centrado e o plano de fundo continua a tela toda.

### 3.3 Tamanho de célula

`cell = clamp(floor(min(availW/W, availH/H)), 44, 96)` pt (ver doc 03 §7). Tabuleiros de 10 × 11 em retrato 820 de largura dão ≈ 74 pt; confortável. Se `cell < 44`, não há rolagem: o tabuleiro usa a escala mínima possível e a geração limita o tamanho do tabuleiro para que isso não ocorra em iPads comuns.

## 4. Telas

| Tela | Conteúdo e comportamento |
|---|---|
| Home | Logo animado, botão grande "Jogar" (fase atual), atalhos: Diário (com sequência), Modos, Coleção, Loja, Config. Baús não abertos aparecem como ícones |
| Mundos | Mapa vertical rolável com os 10 mundos; cada mundo mostra estrelas e a vedete; fases como "trilha" com marcos (chefes, baús) |
| Fase | Tabuleiro, HUD, poderes; botão pausa abre menu (Continuar, Reiniciar, Ajuda, Sair) |
| Vitória | Ver doc 06; botões Próxima (grande), Repetir, Mundos; a ordem e o tamanho favorecem o polegar |
| Baú | Ritual de abertura; toque para abrir; itens voam para o HUD |
| Coleção | Álbuns, progresso, recompensas |
| Loja | Poderes e cosméticos por moedas do jogo (sem dinheiro real, sem anúncio) |
| Config | Som, música, movimento reduzido, modo daltônico, mão dominante, girar tabuleiro, backup, restaurar, sobre |

## 5. Interações e gestos

- **Arrastar** bloco: segue o dedo com leve atraso suave (interpolação), sombra elevada, leve aumento (1,04×).
- **Toque em bloco travado**: sacudida de 120 ms e som seco; opcionalmente mostra o motivo (gelo "3", seta de eixo).
- **Toque nos poderes**: ativa modo de alvo (destaque dos alvos válidos); toque fora cancela.
- **Pressão longa na porta**: realça os blocos da mesma cor.
- Sem gestos escondidos; sem swipe das bordas para navegar; **o gesto de voltar do sistema não existe** em iPad PWA, então o app tem botões de voltar próprios.
- Dois dedos: sem efeito (evita zoom acidental).

## 6. Hierarquia visual e estilo

- **Tabuleiro**: base escura-suave com grade sutil; blocos com borda arredondada, brilho superior, sombra inferior; portas coloridas com moldura e seta de direção; símbolos por cor opcionais.
- **Paleta base** (9 cores com bom contraste mútuo): vermelho, laranja, amarelo, verde, azul-ciano, azul, roxo, rosa, marrom/dourado; cada cor tem um símbolo (GDD §11).
- **Tipografia**: fonte do sistema (SF) para texto de interface; uma fonte de exibição arredondada com licença livre (por exemplo, famílias OFL) **embarcada localmente** para títulos e números. Sem requisições de fontes externas.
- **Movimento**: curvas ease-out-back para entradas, mola para encaixe; 180–250 ms para microinterações; 400–700 ms para banners.
- **Densidade**: no máximo 6 botões de poder visíveis; poderes bloqueados aparecem como cadeado com a fase de liberação.

## 7. Feedbacks durante a jogada

| Evento | Visual | Áudio |
|---|---|---|
| Pegar bloco | Elevação, sombra | tique suave |
| Mover | Rastro curto | atrito baixo (volume ligado à velocidade) |
| Encostar em parede/bloco | Micro-bounce | batida surda |
| Bloco alinhado à porta | Porta brilha | nota que sobe |
| Sair | Faísca + estouro de partículas pequenas | nota da escala pentatônica (sobe com o combo) |
| Combo x2/x3 | Texto flutuante, brilho da borda | degraus da escala |
| Últimos 2 blocos | Brilho nas bordas do tabuleiro | tensão leve |
| Desfazer | Animação reversa curta | "whoosh" invertido |

Sem hápticos: o iPadOS não expõe `navigator.vibrate` ([MDN via caniuse](https://caniuse.com/mdn-api_navigator_vibrate); [explicação sobre vibração no iPhone](https://dev.to/wingo-ui/web-vibration-api-haptic-feedback-on-android-and-iphone-32bk)), então o jogo substitui vibração por pulso visual e som. Não depender disso.

## 8. Acessibilidade

- Modo daltônico: símbolos nas peças e nas portas.
- Contraste mínimo AA em textos; tamanho de texto ≥ 16 pt no HUD e ≥ 13 pt nos rótulos.
- Movimento reduzido: sem tremor de tela, sem flashes; confete em densidade 40%; transições em fade.
- Flashes: no máximo 3 por segundo, sem alternância vermelho/azul de alta luminância.
- VoiceOver: rótulos nos botões do HUD e nas telas; o tabuleiro em si não é acessível por leitor de tela (limite conhecido, documentado).
- Opção "toque mais fácil": aumenta o raio de captura do bloco em 6 pt.

## 9. Estados vazios, erros e conectividade

- Sem rede: nada muda; **nunca** mostrar "sem conexão".
- Falha de IndexedDB (modo privado, espaço cheio): aviso único e claro com opção de exportar; o jogo continua em memória.
- Atualização disponível: faixa discreta "Atualização pronta; aplica ao fim da fase"; nunca recarregar no meio da fase.
- Espaço de armazenamento baixo: mostrar o uso nas Configurações.

## 10. Critérios de aceite de UX

| ID | Critério | Como medir |
|---|---|---|
| AC-UX-01 | Nenhuma barra do Safari visível ao abrir pelo ícone | Inspeção em iPad real |
| AC-UX-02 | Fundo e FX cobrem 100% da tela em retrato e paisagem, sem faixas brancas | Captura de tela |
| AC-UX-03 | Todos os alvos de toque ≥ 44 pt | Auditoria de layout (teste automatizado de tamanhos) |
| AC-UX-04 | Rotação e Split View sem sobreposição ou corte do HUD | Teste manual |
| AC-UX-05 | Arrasto sem "pular" células mesmo com movimentos rápidos | Teste automatizado com eventos sintéticos rápidos |
| AC-UX-06 | Tempo do `pointerdown` ao feedback visual < 50 ms | Medição no painel de depuração |
| AC-UX-07 | Modo daltônico distingue todas as 9 cores | Revisão com simulador de daltonismo |
| AC-UX-08 | Movimento reduzido elimina tremor e flashes | Inspeção |
| AC-UX-09 | Vitória → próxima fase em ≤ 3 toques | Teste de fluxo |
| AC-UX-10 | Sem zoom por pinça nem por duplo toque | Teste manual |
