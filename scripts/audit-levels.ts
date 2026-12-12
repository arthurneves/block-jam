import fs from 'node:fs';
import path from 'node:path';
import { canMove, countFreeExits, generate, initState, paramsForLevel, verify } from '../src/engine';

// Usage: tsx scripts/audit-levels.ts [--levels=3,10,20,58] [--seeds=6] [--batch=1/4] [--strict] [--save]
//   --batch=i/N  runs only every N-th level starting at i, so a long audit can be split into several runs.
const arg = (name: string): string | undefined => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const allLevels = (arg('levels') ?? '3,5,8,12,16,20,25,30,40,50,58,70,85,100').split(',').map(Number);
const [batchIdx, batchTotal] = (arg('batch') ?? '1/1').split('/').map(Number);
const levels = allLevels.filter((_, i) => i % batchTotal === batchIdx - 1);
const seeds = Number(arg('seeds') ?? 6);
const strict = process.argv.includes('--strict');
const AVG_MS_LIMIT = 3000;
const P95_MS_LIMIT = 6000;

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
  const firstExitLB: number[] = [];
  const legalMoves: number[] = [];
  let fallback = 0;
  let maxFree = 0;
  let withFree = 0;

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

    // Free exits = pieces that can leave at the start without any other piece having to move first
    const fe = countFreeExits(lv);
    maxFree = Math.max(maxFree, fe);
    if (fe > 0) withFree++;
    if (n >= 3 && fe > (p.maxFreeExits ?? 1)) violations.push(`${tag}: ${fe} pieces leave at the start without setup moves`);

    const s = initState(lv);
    let legal = 0;
    for (let b = 0; b < lv.blocks.length; b++) {
      for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (canMove(s, b, dx, dy)) legal++;
    }
    legalMoves.push(legal);
    blocks.push(lv.blocks.length);
    fills.push(lv.meta.fill);
    firstExitLB.push(lv.meta.firstExit ?? 0);
    if (n >= 3 && lv.blocks.length < Math.ceil((p.minBlocks ?? 4) * 0.6)) violations.push(`${tag}: only ${lv.blocks.length} blocks`);
  }

  ms.sort((a, b) => a - b);
  const avgMs = Math.round(ms.reduce((a, b) => a + b, 0) / seeds);
  const p95Ms = Math.round(ms[Math.min(ms.length - 1, Math.floor(ms.length * 0.95))]);
  rows.push({
    level: n,
    grid: `${p.w}x${p.h}`,
    blocks: +(blocks.reduce((a, b) => a + b, 0) / seeds).toFixed(1),
    fill: +(fills.reduce((a, b) => a + b, 0) / seeds).toFixed(2),
    legalMovesMed: median(legalMoves),
    freeExitsMax: maxFree,
    seedsWithFreeExit: withFree,
    firstExitLB: median(firstExitLB),
    fallback,
    avgMs,
    p95Ms,
  });
  if (strict && avgMs > AVG_MS_LIMIT) violations.push(`L${n}: average generation ${avgMs}ms > ${AVG_MS_LIMIT}ms`);
  if (strict && p95Ms > P95_MS_LIMIT) violations.push(`L${n}: p95 generation ${p95Ms}ms > ${P95_MS_LIMIT}ms`);
  if (strict && n >= 10 && fallback > seeds * 0.2) violations.push(`L${n}: ${fallback}/${seeds} levels used the legacy fallback`);
}

console.table(rows);
console.log(`board shapes: ${shapesSeen.size} distinct, ${((squareCount / Math.max(1, total)) * 100).toFixed(0)}% square`);
console.log('firstExitLB = verified lower bound of unit moves before ANY piece can leave (informational, capped).');
const summary = violations.length ? `FAILED: ${violations.length} violation(s)` : 'AUDIT PASSED';
console.log(summary);
for (const v of violations.slice(0, 30)) console.log(' -', v);

if (process.argv.includes('--save')) {
  fs.mkdirSync('reports', { recursive: true });
  const out = path.join('reports', `audit-${new Date().toISOString().slice(0, 10)}-batch${batchIdx}of${batchTotal}.txt`);
  fs.writeFileSync(out, `${rows.map((r) => JSON.stringify(r)).join('\n')}\n${summary}\n${violations.join('\n')}\n`, 'utf-8');
  console.log(`Saved ${out}`);
}
process.exit(violations.length ? 1 : 0);
