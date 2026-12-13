import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { countFreeExits, verify } from '../src/engine';
import { ADVENTURE_SEED, type PrebuiltFile } from '../src/config/prebuilt';

const dir = path.resolve(process.cwd(), 'public', 'levels');
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => /^\d{4}\.json$/.test(f)).sort() : [];

describe('prebuilt levels', () => {
  it('file names are NNNN.json starting at 0001 without gaps', () => {
    files.forEach((f, i) => expect(f).toBe(`${String(i + 1).padStart(4, '0')}.json`));
  });

  it.each(files)('%s is a valid level', (f) => {
    const data = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf-8')) as PrebuiltFile;
    expect(data.index).toBe(Number(f.slice(0, 4)));
    expect(data.seed).toBe(ADVENTURE_SEED);
    expect(verify(data.level).ok).toBe(true);
    const colors = new Set(data.level.blocks.map((b) => b.color));
    for (const g of data.level.gates) expect(colors.has(g.color)).toBe(true);
    for (const c of colors) expect(data.level.gates.filter((g) => g.color === c).length).toBe(1);
    if (data.index >= 3) expect(countFreeExits(data.level)).toBeLessThanOrEqual(1);
  });
});
