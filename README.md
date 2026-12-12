# Block Jam

Quebra-cabeça de blocos deslizantes **100% offline**, construído em React + TypeScript + Canvas 2D + WebAudio para **iPad** (PWA instalável sem servidor, sem anúncios, sem rastreamento e sem rede).

## Scripts principais

- `npm run dev` — servidor local de desenvolvimento (`http://localhost:3000`)
- `npm run build` — build estático de produção + Service Worker Workbox em `dist/`
- `npm test` — suíte Vitest (regras puras do motor, bordas, baús 100k, economia, migração)
- `npm run fuzz -- 30` — fuzz procedural multi-faixa com verificação determinística
- `npm run check-offline` — valida que `src/` e `dist/` não contêm `@google/genai`, chaves ou URLs externas

## Como instalar e testar offline no iPad

1. Execute `npm run build` e sirva a pasta `dist/` via HTTPS local na mesma rede Wi-Fi do iPad.
2. Abra a URL no **Safari do iPad**.
3. Toque em **Compartilhar** (ícone com seta para cima) e escolha **Adicionar à Tela de Início**.
4. Abra o ícone **Block Jam** na Tela de Início (tela cheia `standalone`, sem barra do Safari).
5. Ative o **Modo Avião** no iPad e jogue normalmente: geração de fases em Web Worker, áudio procedural, confete, baús e progresso em IndexedDB funcionam totalmente offline.

## Backup de progresso

Em **Ajustes → Backup e Dados Offline**, use **Exportar Progresso (.json)** para salvar um arquivo local ou **Importar Backup (.json)** para restaurar seu perfil em qualquer aparelho.
