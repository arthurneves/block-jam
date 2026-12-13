import { describe, expect, it } from 'vitest';
import { countFreeExits, verify } from '../src/engine';
import { ADVENTURE_SEED, type PrebuiltFile } from '../src/config/prebuilt';

const modules = import.meta.glob('../public/levels/*.json', { eager: true, import: 'default' }) as Record<string, PrebuiltFile>;
const entries = Object.entries(modules)
  .map(([p, data]) => ({ name: p.split('/').pop() as string, data }))
  .sort((a, b) => a.name.localeCompare(b.name));

describe('prebuilt levels', () => {
  it('file names are NNNN.json starting at 0001 without gaps', () => {
    entries.forEach((e, i) => expect(e.name).toBe(`${String(i + 1).padStart(4, '0')}.json`));
  });

  it.each(entries)('$name is a valid level', ({ name, data }) => {
    expect(data.index).toBe(Number(name.slice(0, 4)));
    expect(data.seed).toBe(ADVENTURE_SEED);
    expect(verify(data.level).ok).toBe(true);
    const colors = new Set(data.level.blocks.map((b) => b.color));
    for (const g of data.level.gates) expect(colors.has(g.color)).toBe(true);
    for (const c of colors) expect(data.level.gates.filter((g) => g.color === c).length).toBe(1);
    if (data.index >= 3) expect(countFreeExits(data.level)).toBeLessThanOrEqual(1);
  });
});
