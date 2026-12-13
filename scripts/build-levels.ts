import fs from 'node:fs';
import path from 'node:path';
import { GEN_VERSION, countFreeExits, generate, verify } from '../src/engine';
import { ADVENTURE_SEED, prebuiltFileName, type PrebuiltFile } from '../src/config/prebuilt';

// Usage: npm run build:levels -- --from=1 --to=100 [--force]
// Writes public/levels/NNNN.json (skips files that already exist unless --force).
const arg = (name: string): string | undefined => process.argv.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
const from = Number(arg('from') ?? 1);
const to = Number(arg('to') ?? 100);
const force = process.argv.includes('--force');

const outDir = path.resolve(process.cwd(), 'public', 'levels');
fs.mkdirSync(outDir, { recursive: true });

let built = 0;
let skipped = 0;
const problems: string[] = [];
const t00 = performance.now();

for (let n = from; n <= to; n++) {
  const file = path.join(outDir, prebuiltFileName(n));
  if (!force && fs.existsSync(file)) {
    skipped++;
    continue;
  }
  const t0 = performance.now();
  const lv = generate(n, ADVENTURE_SEED);
  const ms = Math.round(performance.now() - t0);
  const colors = new Set(lv.blocks.map((b) => b.color));
  const orphan = lv.gates.some((g) => !colors.has(g.color));
  const free = countFreeExits(lv);
  if (!verify(lv).ok || orphan || (n >= 3 && free > 1)) {
    problems.push(`L${n}: invalid (verify/orphan gate/free exits=${free}) - not written`);
    continue;
  }
  const data: PrebuiltFile = { genVersion: GEN_VERSION, index: n, seed: ADVENTURE_SEED, level: lv };
  fs.writeFileSync(file, `${JSON.stringify(data)}\n`, 'utf-8');
  built++;
  const engine = n < 3 || lv.meta.engine === 'dense-v4' ? '' : ' (legacy fallback)';
  console.log(`L${n} ${lv.w}x${lv.h} blocks=${lv.blocks.length} fill=${lv.meta.fill} free=${free} ${ms}ms${engine}`);
}

const secs = ((performance.now() - t00) / 1000).toFixed(1);
console.log(`built ${built}, skipped ${skipped} (existing), problems ${problems.length}, ${secs}s -> ${outDir}`);
for (const p of problems) console.log(' -', p);
process.exit(problems.length ? 1 : 0);
