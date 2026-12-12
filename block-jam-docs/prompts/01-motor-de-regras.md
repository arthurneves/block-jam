# Prompt 01 — Motor de regras e testes

Anexos: `docs/02-GDD-design-de-jogo.md`, `reference/engine.ts`.

Tarefa:
1. Divida `reference/engine.ts` em módulos de `src/engine/` (`types.ts`, `rng.ts`, `shapes.ts`, `rules.ts`, `verify.ts`, `solver.ts`, `generator.ts`, `director.ts`) **sem alterar o comportamento**. Remova `DBG`/`why` ou deixe inofensivos.
2. Mantenha `mulberry32` e aritmética inteira; proíba `Math.random` em `src/engine/` (regra de lint).
3. Escreva testes Vitest cobrindo os 10 casos de `docs/08-plano-de-testes-e-aceite.md` §3 e mais: desfazer após cascata, bloco largo não sai por porta curta, seta não cruza eixo.
4. Implemente a pilha de **Desfazer** exata (inclui saídas) e a função `settle` retornando a ordem de saída.
5. Adicione `npm run fuzz` (Node/tsx) com o `fuzz.ts` adaptado: `npm run fuzz -- 30` e saída em tabela.

Lista de verificação (execute e relate): testes passam; fuzz de 30 sementes dá 100% certificado; nenhum import de DOM em `src/engine/`.
