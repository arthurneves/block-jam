# Prompt 04 — Celebração, confete em tela cheia e áudio

Anexos: `docs/06-spec-celebracao-audio-vfx.md`.

Tarefa:
1. `AudioEngine` WebAudio com desbloqueio por gesto, `navigator.audioSession.type='playback'` em try/catch, retomada em `visibilitychange`, limite de 24 vozes. Todos os sons sintetizados (receitas do §3.2).
2. Sistema de confete em canvas próprio `fixed; inset:0` (estrutura de arrays, 300–700 partículas, passo fixo 1/120 s, adaptativo por tempo de quadro), canhões esquerdo/direito/topo + chuva, formas retângulo/círculo/estrela/fita com giro 3D.
3. Linha do tempo da vitória (§1) com câmera lenta, faixa elástica, estrelas com notas crescentes, moedas voando ao HUD, botões em alcance do polegar, pulável.
4. Variante chefe/mundo (fogos, tremor) e **movimento reduzido**.
5. Juice em jogo: saída com poeira e nota pentatônica crescente, combo, brilho na reta final.

Lista de verificação (execute e relate): confete cobre a tela inteira em retrato/paisagem; sem alocação por quadro; sequência ≤ 3 s e pulável; som só após o primeiro toque; movimento reduzido funciona.
