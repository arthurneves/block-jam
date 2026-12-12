# Código de referência (protótipo validado)

Arquivos:
- `engine.ts`: motor de regras (`canMove`, `applyMove`, `settle`), verificador (`verify`), solver limitado (`solve`), diretor de dificuldade (`paramsForLevel`) e gerador (`generate`). TypeScript puro, sem DOM.
- `fuzz.ts`: teste em massa. Uso: `npm install && npm run fuzz -- 30` (30 sementes por fase amostrada).
- `quick.ts`: verificação rápida das fases 60, 100 e 150.
- `fuzz-report.txt`: saída real da execução de 11/12/2026 (450 fases, 100% certificadas).

Limites conhecidos (ver docs/04 §7.2): densidade baixa nas fases altas, geração lenta (1 a 1,5 s por fase nas fases ≥ 100 em Node), solver incompleto, só mecânicas P0 (parede, gelo em porta, gelo em bloco, seta).

Este código é a base a ser portada para o projeto do AI Studio; não é o produto final.
