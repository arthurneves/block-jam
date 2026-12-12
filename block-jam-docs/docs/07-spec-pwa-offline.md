# 07 — Spec de PWA e Offline

Meta: instalar na Tela de Início do iPad e jogar **100% offline**, sem perder progresso. Fontes: [OpenPWA — iOS Safari](https://openpwa.net/reference/platforms/ios-safari/), [OpenPWA — limite de 7 dias do Safari](https://openpwa.net/reference/storage/safari-seven-day-cap/), [web.dev — melhorias de PWA](https://web.dev/learn/pwa/enhancements), [vite-plugin-pwa — generateSW](https://vite-pwa-org.netlify.app/workbox/generate-sw).

## 1. Manifesto (`manifest.webmanifest`)

```json
{
  "id": "/block-jam/",
  "name": "Block Jam",
  "short_name": "Block Jam",
  "start_url": "./?source=pwa",
  "scope": "./",
  "display": "standalone",
  "orientation": "any",
  "background_color": "#1b1426",
  "theme_color": "#1b1426",
  "lang": "pt-BR",
  "icons": [
    { "src": "icons/icon-192.png", "sizes": "192x192", "type": "image/png" },
    { "src": "icons/icon-512.png", "sizes": "512x512", "type": "image/png" },
    { "src": "icons/maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable" }
  ]
}
```

No `index.html`:
```html
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover, user-scalable=no">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="Block Jam">
<link rel="apple-touch-icon" href="icons/apple-touch-icon-180.png">
<link rel="manifest" href="manifest.webmanifest">
<meta name="theme-color" content="#1b1426">
```
- O Safari usa o `apple-touch-icon` de 180 px para o ícone da Tela de Início; os demais são para outros navegadores. Telas de abertura (`apple-touch-startup-image`) são opcionais e dependem do tamanho do aparelho; omiti-las apenas mostra tela em branco/cor de fundo por instantes (aceitável; o fundo escuro do `body` mitiga).
- Caminhos relativos (`./`) tornam o app independente do subdiretório de hospedagem (por exemplo, GitHub Pages em `/repositorio/`). Em Vite: `base: './'`.

## 2. Service Worker e cache

- `vite-plugin-pwa` com `strategies: 'generateSW'`, `registerType: 'prompt'` (não atualiza sozinho).
- Workbox: `globPatterns: ['**/*.{js,css,html,svg,png,webp,woff2,json,webmanifest}']` (tudo é pré-armazenado em cache), `cleanupOutdatedCaches: true`, `navigateFallback: 'index.html'`, `maximumFileSizeToCacheInBytes` ajustado.
- Estratégia: **cache-first com pré-cache**; sem cache em tempo de execução, pois não há rede.
- Registro do SW após o primeiro desenho da Home (`window.load`) para não competir com a partida.
- **Atualização**: ao detectar nova versão, guarda "atualização pronta" e **só aplica entre fases** (`skipWaiting` + recarregar na tela de vitória/Home), nunca no meio da fase.
- Versão do app e do gerador exibidas nas Configurações.
- Mudanças que alteram o gerador incrementam `GEN_VERSION`; progresso salvo só guarda resultados, nunca layouts, então é seguro.

## 3. Garantias offline

| Garantia | Como |
|---|---|
| Sem requisições externas | CSP `connect-src 'self'`, fontes e ícones embarcados, script `check-offline` no build |
| Tudo disponível após a 1ª visita | Pré-cache de todos os ativos; 1ª visita exibe "Preparando para jogar offline..." até o SW ativar |
| Sem dependência de CDNs | `npm` com tudo empacotado |
| Áudio sem arquivos | Sintetizado; se houver amostras, entram no pré-cache |
| Geração local | Worker embarcado (também no pré-cache) |

## 4. Armazenamento e o limite de 7 dias do Safari

- O WebKit apaga dados de sites sem interação do usuário após 7 dias de uso do Safari (política ITP), o que **inclui IndexedDB e cache do service worker** para sites abertos no navegador ([OpenPWA](https://openpwa.net/reference/storage/safari-seven-day-cap/)).
- Apps adicionados à **Tela de Início** têm contador próprio e não são cobertos pela mesma limpeza do Safari, mas continuam sujeitos a limpeza por falta de espaço do sistema. Isso é o que a documentação consultada indica; deve ser conferido em uso real e **não é garantia absoluta**.
- Mitigações obrigatórias:
  1. Instalar na Tela de Início e abrir por ela.
  2. `navigator.storage.persist()` após a 3ª fase; mostrar o resultado em Config (persistente/não).
  3. **Backup JSON** manual e lembrete a cada 7 dias de jogo; botão "Exportar" na Home quando o lembrete vence.
  4. Backup automático opcional em um "snapshot" duplo no próprio IndexedDB (dois slots alternados) para sobreviver a escrita interrompida.
- Observação para o dono: em versões recentes do iPadOS há a opção "Abrir como app da web" ao adicionar à Tela de Início; deixá-la ligada garante o modo standalone.

## 5. Instalação no iPad (passo a passo)

1. Hospedar `dist/` em HTTPS estático (GitHub Pages, Netlify ou Cloudflare Pages).
2. No Safari do iPad, abrir a URL, aguardar "Pronto para jogar offline".
3. Compartilhar → "Adicionar à Tela de Início" → manter "Abrir como app da web" ligado → Adicionar.
4. Abrir pelo ícone, jogar uma fase.
5. Ativar o modo avião, fechar o app à força, abrir de novo: deve funcionar igual.

## 6. Pré-visualização no AI Studio versus produção

- Presume-se que o iframe de pré-visualização do AI Studio não permite registrar um service worker nem testar instalação; **isso é uma suposição a confirmar** (não vi documentação explícita). O fluxo recomendado é iterar o jogo no AI Studio e testar PWA/offline no build hospedado.
- O build da PWA é separado: `npm run build` → `dist/` → hospedagem.

## 7. Checklist de testes PWA/offline

| # | Teste | Esperado |
|---|---|---|
| 1 | Lighthouse (PWA) no build servido por HTTPS | Instalável, SW ativo, tema, ícones |
| 2 | Playwright WebKit com `context.setOffline(true)` após 1ª carga | Home e fase carregam; nenhuma requisição falha |
| 3 | iPad: modo avião + matar app + reabrir | Jogo abre em < 1,5 s e o progresso está lá |
| 4 | iPad: girar, Split View, Stage Manager | Layout correto, sem barras |
| 5 | iPad: interruptor de silêncio ligado | Som toca (se `audioSession` suportado) ou comportamento documentado |
| 6 | iPad: app em segundo plano 10 min e volta | Áudio retoma; fase intacta |
| 7 | Nova versão publicada | Faixa "atualização pronta"; aplica só entre fases |
| 8 | Exportar → apagar dados do site → importar | Progresso restaurado igual |
| 9 | Armazenamento persistente concedido? | Mostrado em Config |
| 10 | Varredura de rede no `dist/` | 0 URLs externas |
