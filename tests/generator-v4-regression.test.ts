import { describe, expect, it } from 'vitest';
import { countFreeExits, generate, verify } from '../src/engine';

// Seeds that fell back to the legacy generator in the first v4.1 audit (orphan gates / 4 free exits)
describe.each([
  [70, 8919],
  [100, 16838],
])('generator v4.2 regression - level %i seed %i', (idx, seed) => {
  it('has no orphan gates, at most one free exit and verifies', () => {
    const lv = generate(idx, seed);
    expect(verify(lv).ok).toBe(true);
    const colors = new Set(lv.blocks.map((b) => b.color));
    for (const g of lv.gates) expect(colors.has(g.color)).toBe(true);
    expect(countFreeExits(lv)).toBeLessThanOrEqual(1);
    expect(lv.meta.engine).toBe('dense-v4');
  });
});
