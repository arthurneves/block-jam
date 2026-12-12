import fs from 'node:fs';
import path from 'node:path';
import { canMove, countFreeExits, generate, initState, paramsForLevel, verify } from '../src/engine';

// Usage: tsx scripts/audit-levels.ts [--levels=3,10,20,58] [--seeds=6] [--strict] [--save]
const arg = (name: string): string | undefined => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const levels = (arg('levels') ?? '3,5,8,12,16,20,25,30,40,50,58,70,85,100').split(',').map(Number);
const seeds = Number(arg('seeds') ?? 6);
const strict = process.argv.includes('--strict');

const median = (a: number[]): number => {
  if (!a.length) return 0;
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};

const rows: Record<string, string | number>[] = [];
const violations: string[] = [];
const shapesSeen = new Set<string>();
let squareCount = 0;
let total = 0;

for (const n of levels) {
  const p = paramsForLevel(n);
  const ms: number[] = [];
  const blocks: number[] = [];
  const fills: number[] = [];
  const firstExits: number[] = [];
  const legalMoves: number[] = [];
  let fallback = 0;
  let free = 0;

  for (let i = 0; i < seeds; i++) {
    const seed = (1000 + i * 7919) >>> 0;
    const t0 = performance.now();
    const lv = generate(n, seed);
    ms.push(performance.now() - t0);
    total++;
    shapesSeen.add(`${lv.w}x${lv.h}`);
    if (lv.w === lv.h) squareCount++;
    const tag = `L${n}/seed${seed}`;

    if (!verify(lv).ok) violations.push(`${tag}: witness does not solve the level`);
    if (n >= 3 && lv.meta.engine !== 'dense-v4') fallback++;

    const colors = new Set(lv.blocks.map((b) => b.color));
    for (const g of lv.gates) if (!colors.has(g.color)) violations.push(`${tag}: orphan gate color ${g.color}`);
    for (const c of colors) {
      const gc = lv.gates.filter((g) => g.color === c).length;
      if (gc !== 1) violations.push(`${tag}: color ${c} has ${gc} gates`);
    }
    lv.blocks.forEach((b, bi) => {
      if (!b.arrow) return;
      const g = lv.gates.find((q) => q.color === b.color);
      const vertical = (g?.side ?? 0) % 2 === 0;
      if (!g || b.arrow !== (vertical ? 'V' : 'H')) violations.push(`${tag}: arrow block ${bi} has no gate on its axis`);
    });

    const fe = countFreeExits(lv);
    free += fe;
    if (n >= 6 && fe > (p.maxFreeExits ?? 0)) violations.push(`${tag}: ${fe} free exits at start`);

    const s = initState(lv);
    let legal = 0;
    for (let b = 0; b < lv.blocks.length; b++) {
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (canMove(s, b, dx, dy)) legal++;
    }
    legalMoves.push(legal);
    blocks.push(lv.blocks.length);
    fills.push(lv.meta.fill);
    firstExits.push(lv.meta.firstExit ?? 0);
    if (n >= 3 && lv.blocks.length < Math.ceil((p.minBlocks ?? 4) * 0.6)) violations.push(`${tag}: only ${lv.blocks.length} blocks`);
  }

  ms.sort((a, b) => a - b);
  rows.push({
    level: n,
    grid: `${p.w}x${p.h}`,
    blocks: +(blocks.reduce((a, b) => a + b, 0) / seeds).toFixed(1),
    fill: +(fills.reduce((a, b) => a + b, 0) / seeds).toFixed(2),
    firstExitMed: median(firstExits),
    legalMovesMed: median(legalMoves),
    freeExits: free,
    fallback,
    avgMs: Math.round(ms.reduce((a, b) => a + b, 0) / seeds),
    p95Ms: Math.round(ms[Math.min(ms.length - 1, Math.floor(ms.length * 0.95))]),
  });
  if (strict && n >= 10 && median(firstExits) < (p.minFirstExit ?? 0) - 3) {
    violations.push(`L${n}: median firstExit ${median(firstExits)} below target ${p.minFirstExit}`);
  }
  if (strict && n >= 10 && fallback > seeds * 0.2) violations.push(`L${n}: ${fallback}/${seeds} levels used the legacy fallback`);
}

console.table(rows);
console.log(`board shapes: ${shapesSeen.size} distinct, ${((squareCount / total) * 100).toFixed(0)}% square`);
const summary = violations.length ? `FAILED: ${violations.length} violation(s)` : 'AUDIT PASSED';
console.log(summary);
for (const v of violations.slice(0, 30)) console.log(' -', v);

if (process.argv.includes('--save')) {
  fs.mkdirSync('reports', { recursive: true });
  const out = path.join('reports', `audit-${new Date().toISOString().slice(0, 10)}.txt`);
  fs.writeFileSync(out, `${rows.map((r) => JSON.stringify(r)).join('\n')}\n${summary}\n${violations.join('\n')}\n`, 'utf-8');
  console.log(`Saved ${out}`);
}
process.exit(violations.length ? 1 : 0);
