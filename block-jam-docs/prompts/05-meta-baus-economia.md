# Prompt 05 — Meta-jogo: baús, economia, poderes, Diário

Anexos: `docs/02-GDD-design-de-jogo.md` (§4, §7, §8), `docs/06-spec-celebracao-audio-vfx.md` §5.

Tarefa:
1. `rollChest(tier, counters, rng)` puro e determinístico, com contadores de pity persistidos e tabelas em `balance.json`; testes de distribuição (100.000 sorteios) e garantias.
2. Ritual de abertura do baú (§5), sem alterar o resultado sorteado.
3. Economia: moedas, estoque de poderes, loja com moedas do jogo, saldo nunca negativo.
4. Poderes: Martelo, Aspirador de cor, Foguete, Chave-mestra, Dica (recarga). Eles usam as funções do motor; testes de integração.
5. Modo Diário (semente por data, arquivo de 30 dias, sequência de 7 dias).
6. Cosméticos: estilos de peça e de confete, com seleção nas Configurações.

Lista de verificação (execute e relate): AC-CH-01 a AC-CH-05; nenhuma compra com dinheiro real; nenhum item "pay-to-win" (poderes nunca são necessários).
