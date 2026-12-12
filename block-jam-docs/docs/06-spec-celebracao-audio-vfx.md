# 06 — Spec de Celebração, Áudio e Efeitos

Objetivo: a vitória precisa ser um **momento de emoção**: som, confete por **toda a tela**, estrelas e baú. Tudo sintetizado em código, sem arquivos de áudio obrigatórios, para manter o app pequeno e 100% offline.

## 1. Linha do tempo da vitória (fase comum)

| t (ms) | Evento | Detalhe |
|---|---|---|
| 0 | Último bloco sai | Câmera lenta 0,35× por 250 ms, clarão branco (opacidade 0,35), "soco" de câmera de ~4% |
| 120 | Chime de vitória | Duas notas curtas (sino) |
| 250 | Faixa "Fase concluída" | Cai do topo com overshoot elástico; tabuleiro escurece 35% |
| 300 | **Canhões de confete** | Esquerda, direita e topo disparam; depois chuva contínua até ~3,5 s; formas: retângulo, círculo, estrela, fita; rotação 3D (flip); paleta das cores da fase + dourado |
| 500 | Fanfarra | Arpejo ascendente de 4 a 5 notas; estrelas estouram uma a uma, com nota crescente |
| 1400 | Moedas voam | Das estrelas até o contador do HUD, com tique de altura crescente |
| 2000 | Baú desliza | Entra por baixo e balança; toque para abrir (ver §5) |
| 3000 | Botões | Próxima, Repetir, Mundos, no terço inferior (alcance do polegar). Tocar em qualquer lugar antes disso acelera a sequência |

Variantes:
- **Chefe / mundo concluído / recorde**: adicionar fogos de artifício radiais (3 a 5 explosões em intervalos de 250 ms), tremor de tela de 300 ms, chuva de moedas douradas e fanfarra longa.
- **Fase perfeita (3 estrelas + sem poderes)**: halo dourado na faixa e partículas de brilho nas estrelas.
- **Movimento reduzido**: sem câmera lenta, sem soco, sem clarão; confete a 40% e queda suave; faixa só com fade.
- Sempre há um botão de pular visível após 800 ms; a fanfarra e o confete continuam em segundo plano.

## 2. Sistema de confete (tela inteira)

### 2.1 Requisitos
- Camada própria de canvas 2D, `position: fixed; inset: 0` (cobre a viewport inteira, inclusive atrás da barra de status), `pointer-events: none`, acima de tudo, exceto diálogos de sistema.
- 300 a 600 partículas (padrão 450), até 700 nos chefes; fator adaptativo para manter o quadro < 16,6 ms (60 Hz) ou < 8,3 ms (120 Hz).
- Zero alocações por quadro: arrays tipados (estrutura de arrays) com ~800 slots reutilizados.
- Física em passo fixo de 1/120 s, independente da taxa de atualização.

### 2.2 Modelo da partícula

| Campo | Descrição |
|---|---|
| x, y, vx, vy | Posição e velocidade (px CSS) |
| rot, vrot | Rotação no plano |
| flip, vflip | Ângulo de "giro 3D": largura aparente = `abs(cos(flip))` |
| w, h | Tamanho (6–16 px) |
| shape | 0 retângulo, 1 círculo, 2 estrela, 3 fita |
| color | Índice na paleta (cores pré-convertidas em string) |
| life, ttl | Vida |

Parâmetros: gravidade 900 px/s², arrasto do ar 0,985 por passo (velocidade terminal ~420 px/s), *wobble* lateral senoidal, fade-out nos últimos 25% da vida.

### 2.3 Canhões
- Canhões laterais: origem a 100% da altura × 55% (esquerda e direita), ângulo ±(55° a 80°) para o centro, velocidade 900–1.600 px/s, 120–180 partículas cada, em 3 rajadas (0, 150, 300 ms).
- Canhão superior: linha de origem em y = −20, `x` espalhado em 100% da largura, 150 partículas em 2 ondas.
- Chuva: 40–60 partículas por segundo por 2 s.

### 2.4 Desenho
- Retângulos/círculos: `fillRect/arc` com `scale(abs(cos(flip)))`.
- Estrelas e fitas: **sprites pré-renderizados** por cor (atlas) para evitar `Path2D` a cada partícula.
- Agrupar por cor para minimizar mudanças de `fillStyle`; sem `shadowBlur` e sem `globalCompositeOperation` pesado.

### 2.5 Estilos desbloqueáveis
Clássico, Estrelas, Papel picado, Pétalas, Fogos, Dourado. Cada estilo troca paleta, formas e velocidades; o estilo ativo vem do perfil.

## 3. Áudio

### 3.1 Motor (WebAudio)
- Um `AudioContext` criado e **retomado dentro de um gesto do usuário** (primeiro toque na tela de abertura).
- `navigator.audioSession.type = 'playback'` definido de forma síncrona no gesto, dentro de `try/catch` (para o som tocar mesmo com o interruptor de silêncio do iPad ligado); *fallback* clássico: tocar um buffer silencioso curto para desbloquear o áudio, e um elemento `<audio>` mudo em laço como "truque" de categoria, se necessário. Fontes: [desbloqueio de áudio no iOS Safari](https://js2devlog.com/en/devlog/ios-safari-audio-unlock), [notas de iOS Safari](https://goodturn.ai/p/gtp_01m1dts6fmf9w8c5rwm3te7stp), [fórum Babylon.js sobre desempenho do áudio no iOS](https://forum.babylonjs.com/t/audio-engine-tanking-fps-in-ios-safari/63232).
- Tratar estados `suspended` e `interrupted`: em `visibilitychange → visible` chamar `resume()`; se falhar, mostrar um botão "toque para ativar o som" sutil.
- Mestre: `GainNode` → `DynamicsCompressorNode` leve → saída; canais: SFX, Música.
- Limite de vozes simultâneas (24); vozes roubadas por prioridade (sons de vitória > saída > movimento).
- Desempenho: criar nós por som e desconectar no `onended`; reutilizar buffers de ruído; evitar `ScriptProcessor`.

### 3.2 Receitas de som (todas sintetizadas)

| Som | Receita |
|---|---|
| Pegar bloco | Triângulo 520 Hz, 40 ms, envelope exponencial |
| Mover | Ruído filtrado (passa-banda 300–900 Hz) com ganho ∝ velocidade; limitado a 12 Hz de disparo |
| Bater | Senoidal 90 Hz com queda de 60 ms + estalo de ruído |
| Saída | Nota da escala pentatônica maior (C D E G A, sobe a cada saída em sequência de até 12 degraus) com timbre "marimba": senoidal + harmônico 2× decaindo rápido; mais um "whoosh" de ruído com filtro varrendo |
| Combo | Mesmo som, 1 oitava acima + brilho |
| Poder | Martelo: golpe grave + estilhaço (ruído alto); Aspirador: varredura descendente; Foguete: assobio ascendente + estouro; Chave: arpejo de sino |
| Vitória (chime) | Sino FM (portadora 880 Hz, modulador 2,5×) com decaimento de 600 ms |
| Fanfarra | Arpejo C–E–G–C–E (triângulo + senoidal em oitava), acorde final sustentado 700 ms, reverb sintético curto (convolução com impulso de ruído exponencial gerado em código) |
| Estrela | Nota do arpejo, pitch +2 semitons por estrela |
| Moedas | Tique agudo (quadrada 1.500 Hz, 25 ms) com pitch crescendo por moeda |
| Baú | Rangido da tampa (dente-de-serra 120 → 220 Hz com filtro passa-baixa varrendo) + "puff" + brilho de sinos; raridade alta: acorde cheio + coro de sinos |
| Interface | Cliques curtos (senoidal 700 Hz, 20 ms) |

### 3.3 Música (opcional, P2)
Gerativa: pad suave de dois acordes alternados + arpejo esparso em escala pentatônica, tempo 84 BPM, volume baixo; camada de tensão (pulso grave) quando restam ≤ 2 blocos; fade-out na vitória, deixando espaço à fanfarra. Interruptor próprio nas Configurações; desligada por padrão ou ligada baixa (decisão do dono).

### 3.4 Conjuntos de som desbloqueáveis
"Marimba" (padrão), "Sino", "Chiptune", "Madeira", escolhidos nas Configurações; cada conjunto troca timbres mantendo a escala.

## 4. Efeitos durante o jogo (juice)

| Efeito | Detalhe |
|---|---|
| Saída | O bloco acelera até a porta, encolhe 10% e vira poeira de partículas da cor; a porta pulsa |
| Combo x2/x3 | Texto flutuante com escala elástica, brilho da borda |
| Gelo quebrando | Rachaduras animadas + estilhaços; som de vidro |
| Seta/caixote revelado | Giro curto + brilho |
| Reta final | Brilho pulsante nas bordas quando restam 2 blocos |
| Desfazer | Reverso suave (150 ms) |
| Tremor de tela | Só em chefes e bombas; desligado em movimento reduzido |

## 5. Baú de tesouro: ritual de abertura

1. **Chegada**: o baú desliza para o centro com um bounce; brilho ambiente na cor da raridade (marrom, prata, dourado, diamante).
2. **Espera**: balança e pulsa a cada 600 ms, convidando ao toque (texto "Toque para abrir").
3. **Abertura** (toque): a tampa rangendo se abre em 350 ms; raios de luz giratórios sobem; **mini-explosão de confete** e moedas jorram.
4. **Revelação**: os itens saem um por vez (intervalo de 350 ms), cada um com *pop*, nome e raridade; itens raros acionam um segundo estouro e um som mais cheio.
5. **Coleta**: os itens voam para seus destinos no HUD (moedas, poderes) ou para a coleção; peças repetidas viram moedas extras com aviso.
6. **Fechar**: botão "Continuar" aparece após a revelação completa; toque no fundo acelera.
- Baús de ouro e diamante têm cenas 40% mais longas, com tremor e raios em duas cores.
- Todos os resultados vêm de `rollChest` (determinístico); a animação **nunca** altera o resultado.

## 6. Orçamentos e salvaguardas

| Item | Limite |
|---|---|
| Duração máxima da sequência de vitória até os botões | 3,0 s (pulável) |
| Confete simultâneo | 300–700 partículas |
| Quadro durante a celebração | ≤ 10 ms CPU; se média > 12 ms em 30 quadros, reduzir partículas em 25% |
| Flashes | ≤ 3 por segundo; clarão ≤ 35% de opacidade |
| Áudio | ≤ 24 vozes; volume mestre com compressor; sem estalos (rampas de ganho de 5 ms em início e fim) |

## 7. Critérios de aceite

| ID | Critério | Medida |
|---|---|---|
| AC-FX-01 | O confete cobre toda a viewport, incluindo áreas seguras, em retrato e paisagem | Captura de tela |
| AC-FX-02 | Sem quedas abaixo de 55 fps durante o confete em iPad com 60 Hz; 100+ fps em ProMotion | Painel de depuração/Instruments |
| AC-FX-03 | Som da vitória toca após o primeiro toque, inclusive depois de sair e voltar do app | Teste manual |
| AC-FX-04 | Som toca com o interruptor de silêncio ativo, quando `audioSession` for suportado; caso contrário, comportamento documentado | Teste manual no iPad |
| AC-FX-05 | Movimento reduzido remove tremor, clarão e câmera lenta | Inspeção |
| AC-FX-06 | A abertura do baú nunca altera o conteúdo sorteado | Teste unitário com semente fixa |
| AC-FX-07 | Sem vazamento de nós de áudio após 100 vitórias | Contagem de nós ativos |
| AC-FX-08 | Fim da sequência ≤ 3,0 s e pulável | Cronometragem |
