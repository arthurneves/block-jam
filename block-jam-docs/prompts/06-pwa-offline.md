# Prompt 06 — PWA e offline

Anexos: `docs/07-spec-pwa-offline.md`.

Tarefa:
1. `vite-plugin-pwa` (`generateSW`, `registerType:'prompt'`, pré-cache total, `cleanupOutdatedCaches`), `base:'./'`, manifesto e ícones (192, 512, maskable, apple-touch-icon 180) gerados em código (SVG→PNG) ou desenhados em SVG.
2. IndexedDB com versionamento e migração; gravações ao fim da fase, ao abrir baú e em `visibilitychange→hidden`; `storage.persist()` após a 3ª fase.
3. Exportar/importar JSON (com validação e confirmação) e lembrete a cada 7 dias de jogo.
4. Atualização controlada: faixa discreta e aplicação só entre fases.
5. `check-offline` no build e documentação de instalação no iPad (README do projeto).

Lista de verificação (execute e relate): `dist/` sem URLs externas; Lighthouse PWA; teste Playwright offline; migração testada.
