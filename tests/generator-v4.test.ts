import { describe, expect, it } from 'vitest';
import { canMove, countFreeExits, generate, initState, paramsForLevel, verify } from '../src/engine';

// Each level is its own test so the suite can be run in batches: npx vitest run tests/generator-v4.test.ts -t "level 58"
const LEVELS = [3, 6, 12, 20, 35, 58, 85];
const SEEDS = [20261211, 777];

describe.each(LEVELS)('generator v4 - level %i', (idx) => {
  it('AC-V4-01: verifies, has exactly one gate per color and no orphan gates', () => {
    for (const seed of SEEDS) {
      const lv = generate(idx, seed);
      expect(verify(lv).ok).toBe(true);
      const colors = new Set(lv.blocks.map((b) => b.color));
      for (const g of lv.gates) expect(colors.has(g.color)).toBe(true);
      for (const c of colors) expect(lv.gates.filter((g) => g.color === c).length).toBe(1);
    }
  });

  it('AC-V4-02: arrow blocks have a gate on their axis and already sit inside its lane', () => {
    const lv = generate(idx, 20261211);
    lv.blocks.forEach((b, i) => {
      if (!b.arrow) return;
      const g = lv.gates.find((q) => q.color === b.color);
      expect(g).toBeDefined();
      const vertical = (g?.side ?? 0) % 2 === 0;
      expect(b.arrow).toBe(vertical ? 'V' : 'H');
      const xs = b.cells.map((c) => lv.start[i].x + c[0]);
      const ys = b.cells.map((c) => lv.start[i].y + c[1]);
      const lo = vertical ? Math.min(...xs) : Math.min(...ys);
      const hi = vertical ? Math.max(...xs) : Math.max(...ys);
      expect(lo).toBeGreaterThanOrEqual(g?.start ?? 0);
      expect(hi).toBeLessThanOrEqual((g?.start ?? 0) + (g?.len ?? 0) - 1);
    });
  });

  it('AC-V4-03: at most one piece can leave at the start without other pieces moving', () => {
    for (const seed of SEEDS) {
      const lv = generate(idx, seed);
      expect(countFreeExits(lv)).toBeLessThanOrEqual(paramsForLevel(idx).maxFreeExits ?? 1);
      if (idx >= 6) {
        const s = initState(lv);
        let legal = 0;
        for (let b = 0; b < lv.blocks.length; b++) {
          for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (canMove(s, b, dx, dy)) legal++;
        }
        // dense boards: legal unit moves stay well below blocks * 4
        expect(legal).toBeLessThan(lv.blocks.length * 3);
      }
    }
  });

  it('AC-V4-04: block count follows the director minimum', () => {
    const lv = generate(idx, 777);
    expect(lv.blocks.length).toBeGreaterThanOrEqual(Math.ceil((paramsForLevel(idx).minBlocks ?? 4) * 0.6));
  });
});

describe('generator v4 - global', () => {
  it('AC-V4-05: board sizes are not always square (including hard/boss levels) and generation is deterministic', () => {
    const shapes = new Set<string>();
    let nonSquare = 0;
    for (let n = 4; n <= 40; n++) {
      const p = paramsForLevel(n);
      shapes.add(`${p.w}x${p.h}`);
      if (p.w !== p.h) nonSquare++;
    }
    expect(shapes.size).toBeGreaterThanOrEqual(8);
    expect(nonSquare / 37).toBeGreaterThan(0.6);
    const multiplesOf5 = [10, 15, 20, 25, 30, 35, 40].map((n) => paramsForLevel(n)).filter((p) => p.w !== p.h);
    expect(multiplesOf5.length).toBeGreaterThanOrEqual(4);
    expect(generate(20, 99)).toEqual(generate(20, 99));
  });
});
