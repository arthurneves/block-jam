import fs from 'node:fs';
import path from 'node:path';
import { FALLBACK_LEVEL, generate, paramsForLevel, solve, verify } from '../src/engine';

const LEVELS = [1, 3, 5, 8, 10, 15, 20, 30, 40, 50, 60, 80, 100, 150, 200];
const BANDS: { name: string; levels: number[] }[] = [
  { name: '1-10', levels: [1, 3, 5, 8, 10] },
  { name: '11-30', levels: [12, 15, 20, 25, 30] },
  { name: '31-60', levels: [35, 40, 50, 60] },
  { name: '61-100', levels: [65, 80, 90, 100] },
  { name: '101-200', levels: [110, 130, 150, 180, 200] },
  { name: '201+', levels: [210, 230, 250] },
];

const args = process.argv.slice(2);
const fullMode = args.includes('--full');
const numArg = args.find((a) => /^\d+$/.test(a));
const perLevel = Number(numArg ?? (fullMode ? 2000 : 30));

const rows: Record<string, string | number>[] = [];
let allOk = true;
let fallbackCount = 0;

const targetList = fullMode ? BANDS.flatMap((b) => b.levels) : LEVELS;

for (const lvl of targetList) {
  let relaxed = 0;
  let fill = 0;
  let ok = 0;
  let fail = 0;
  let blocks = 0;
  let scr = 0;
  let wit = 0;
  let solved = 0;
  let par = 0;
  let attempts = 0;
  const times: number[] = [];

  for (let i = 0; i < perLevel; i++) {
    const seed = (1000 + i * 7919) >>> 0;
    const t0 = performance.now();
    try {
      const lv = generate(lvl, seed);
      times.push(performance.now() - t0);
      if (lv.meta.attempts >= 90 && lv.blocks.length === 2 && lv.meta.fill === 0.08) {
        const fb = FALLBACK_LEVEL(lvl, seed);
        if (JSON.stringify(lv.blocks) === JSON.stringify(fb.blocks)) fallbackCount++;
      }
      const v = verify(lv);
      if (!v.ok) {
        fail++;
        continue;
      }
      ok++;
      blocks += lv.blocks.length;
      scr += lv.meta.scrambleSteps;
      wit += lv.witness.length;
      attempts += lv.meta.attempts;
      if (lv.meta.attempts > 30) relaxed++;
      fill += lv.meta.fill;
      const sr = !fullMode || i < 40 ? solve(lv, 250) : { solved: false, macroMoves: -1, nodes: 0 };
      if (sr.solved) {
        solved++;
        par += sr.macroMoves;
      }
    } catch {
      fail++;
    }
  }
  if (fail > 0) allOk = false;
  times.sort((a, b) => a - b);
  const avgMs = times.reduce((a, b) => a + b, 0) / Math.max(1, times.length);
  const p95Ms = times[Math.min(times.length - 1, Math.floor(times.length * 0.95))] ?? 0;

  rows.push({
    level: lvl,
    ok: `${ok}/${perLevel}`,
    blocks: +(blocks / Math.max(1, ok)).toFixed(1),
    colors: paramsForLevel(lvl).nColors,
    grid: `${paramsForLevel(lvl).w}x${paramsForLevel(lvl).h}`,
    avgMs: +avgMs.toFixed(1),
    p95Ms: +p95Ms.toFixed(1),
    attempts: +(attempts / Math.max(1, ok)).toFixed(1),
    relaxed,
    fill: +(fill / Math.max(1, ok)).toFixed(2),
    witnessLen: Math.round(wit / Math.max(1, ok)),
    parMacro: solved ? +(par / solved).toFixed(1) : '-',
  });
}

console.table(rows);
const summary = allOk
  ? `ALL LEVELS CERTIFIED (0 failures, FALLBACK_LEVEL used: ${fallbackCount})`
  : 'FAILURES PRESENT';
console.log(summary);

if (fullMode || args.includes('--save')) {
  fs.mkdirSync('reports', { recursive: true });
  const date = new Date().toISOString().slice(0, 10);
  const outPath = path.join('reports', `fuzz-${date}.txt`);
  const header = `Block Jam Fuzz Report (${date}) - ${perLevel} seeds/level\n`;
  const lines = rows.map((r) => JSON.stringify(r)).join('\n');
  fs.writeFileSync(outPath, `${header}${lines}\n${summary}\n`, 'utf-8');
  console.log(`Saved report to ${outPath}`);
}

process.exit(allOk ? 0 : 1);
