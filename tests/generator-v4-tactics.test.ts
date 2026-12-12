import { describe, expect, it } from 'vitest';
import { canMove, generate, initState, paramsForLevel } from '../src/engine';

describe.each([20, 58, 85])('generator v4.3 tactics - level %i', (idx) => {
  it('keeps the start position tight on average (few legal moves per piece)', () => {
    const p = paramsForLevel(idx);
    const seeds = [1000, 8919, 16838];
    let ratio = 0;
    for (const seed of seeds) {
      const lv = generate(idx, seed);
      const s = initState(lv);
      let legal = 0;
      for (let b = 0; b < lv.blocks.length; b++) {
        for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (canMove(s, b, dx, dy)) legal++;
      }
      ratio += legal / lv.blocks.length;
    }
    expect(ratio / seeds.length).toBeLessThanOrEqual((p.maxLegalPerBlock ?? 1) + 0.3);
  });
});
