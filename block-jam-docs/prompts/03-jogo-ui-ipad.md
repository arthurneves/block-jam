# Prompt 03 — Jogo jogável e UI para iPad

Anexos: `docs/05-spec-ux-ui-ipad.md`, `docs/03-spec-tecnica.md` §5–§8.

Tarefa:
1. Renderer Canvas 2D em 3 camadas, atlas de sprites por cor/estilo, DPR ≤ 2, redesenho sob demanda.
2. Entrada com Pointer Events: arrasto passo a passo (até 3 passos por quadro, desliza por eixo livre, encaixa ao soltar), `touch-action:none`, bloqueio de zoom e duplo toque.
3. HUD (retrato e paisagem), barra de poderes, botões Desfazer/Reiniciar/Dica/Pausa, contador de jogadas e par.
4. Símbolos por cor (modo daltônico), portas com moldura, gelo e setas legíveis.
5. Layout por `ResizeObserver` com a fórmula do doc 03 §7; fundo e FX cobrem 100% da viewport.
6. Fluxo: Home → Mundos (simples) → Fase → Vitória (placeholder simples; a festa vem no prompt 04).
7. Painel `?debug=1`: FPS, tempo de quadro, tempo de geração.

Lista de verificação (execute e relate): 30 fases jogáveis seguidas; arrasto rápido não atravessa blocos; sem rolagem elástica; alvos ≥ 44 pt; funciona em 820×1180, 1024×1366 e paisagem.
