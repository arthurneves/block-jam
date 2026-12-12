import { generate, verify, solve, paramsForLevel } from './engine';

const LEVELS = [1, 3, 5, 8, 10, 15, 20, 30, 40, 50, 60, 80, 100, 150, 200];
const PER = Number(process.argv[2] ?? 60);
const rows: any[] = [];
let allOk = true;
for (const lvl of LEVELS) {
  let relaxed = 0, fill = 0, ok = 0, fail = 0, blocks = 0, scr = 0, wit = 0, ms = 0, solved = 0, par = 0, solveMs = 0, ice = 0, arrows = 0, gIce = 0, attempts = 0;
  for (let i = 0; i < PER; i++) {
    const seed = 1000 + i * 7919;
    const t0 = performance.now();
    try {
      const lv = generate(lvl, seed);
      ms += performance.now() - t0;
      const v = verify(lv);
      if (!v.ok) { fail++; continue; }
      ok++; blocks += lv.blocks.length; scr += lv.meta.scrambleSteps; wit += lv.witness.length; attempts += lv.meta.attempts; if (lv.meta.attempts>30) relaxed++;
      fill += lv.meta.fill; ice += lv.blocks.filter(b => b.ice).length; arrows += lv.blocks.filter(b => b.arrow).length; gIce += lv.gates.filter(g => g.ice).length;
      const t1 = performance.now(); const sr = solve(lv, 300); solveMs += performance.now() - t1;
      if (sr.solved) { solved++; par += sr.macroMoves; }
    } catch (e) { fail++; }
  }
  if (fail) allOk = false;
  rows.push({ level: lvl, ok: `${ok}/${PER}`, blocks: +(blocks / ok).toFixed(1), colors: paramsForLevel(lvl).nColors, grid: `${paramsForLevel(lvl).w}x${paramsForLevel(lvl).h}`,
    genMs: +(ms / PER).toFixed(1), attempts: +(attempts / ok).toFixed(1), relaxed: relaxed, witnessLen: Math.round(wit / ok),
    solverOK: `${solved}/${ok}`, parMacro: solved ? +(par / solved).toFixed(1) : '-', solveMs: +(solveMs / ok).toFixed(0), fill: +(fill / ok).toFixed(2), extra: solved ? +(par / solved - blocks / ok).toFixed(1) : '-', iceB: +(ice / ok).toFixed(2), arrow: +(arrows / ok).toFixed(2), iceG: +(gIce / ok).toFixed(2) });
}
console.table(rows);
console.log(allOk ? 'ALL LEVELS CERTIFIED (witness replay OK)' : 'FAILURES PRESENT');
process.exit(allOk ? 0 : 1);
