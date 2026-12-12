# Prompt 02 — Gerador de produção e Worker

Anexos: `docs/04-spec-gerador-procedural.md`, `reference/engine.ts`, `reference/fuzz.ts`.

Tarefa:
1. Crie `src/worker/gen.worker.ts` (módulo Worker) que recebe `{index, seed, mode, params}` e devolve `{level, par, parIsEstimate}`.
2. Implemente a fila de pré-geração (próximas 3 fases) e o cache em IndexedDB (`levels`), chave `(seed, index, GEN_VERSION)`.
3. Implemente o plano B de par e dica (doc 04 §7.3): compactar a testemunha, par estimado, dica pela testemunha ou pelo solver.
4. Implemente `verify()` em runtime antes de exibir qualquer fase; fase reprovada é regerada.
5. Trabalhe as tarefas **T1, T2 e T3** do doc 04 §8 sem alterar as regras: aumente a densidade (≥ 15 blocos, preenchimento ≥ 0,5 nas fases ≥ 100) e reduza o tempo. Registre o antes e o depois do fuzz.
6. Fuzz de 10.000 sementes por faixa (script Node, relatório em `reports/fuzz-<data>.txt`). Zero falhas.

Lista de verificação (execute e relate): 100% `verify`; determinismo; `generate` nunca lança; tempo médio e p95 por faixa; uso de `FALLBACK_LEVEL`. Se T1–T3 não forem atingidas, descreva exatamente o que falta.
