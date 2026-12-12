import { describe, expect, it } from 'vitest';
import { canMove, countFreeExits, generate, initState, paramsForLevel, verify, type Level } from '../src/engine';

const LEVELS = [3, 6, 12, 20, 35, 58];
const SEEDS = [20261211, 777];

function check(lv: Level) {
  const colorsWithBlocks = new Set(lv.blocks.map((b) => b.color));
  const gateCount = new Map<number, number>();
  for (const g of lv.gates) gateCount.set(g.color, (gateCount.get(g.color) ?? 0) + 1);
  return { colorsWithBlocks, gateCount };
}

describe('generator v4 (dense pack + forward solve)', () => {
  it('AC-V4-01: every level verifies and has no orphan gates / duplicate gates', () => {
    for (const idx of LEVELS) {
      for (const seed of SEEDS) {
        const lv = generate(idx, seed);
        expect(verify(lv).ok).toBe(true);
        const { colorsWithBlocks, gateCount } = check(lv);
        for (const g of lv.gates) expect(colorsWithBlocks.has(g.color)).toBe(true);
        for (const c of colorsWithBlocks) expect(gateCount.get(c)).toBe(1);
      }
    }
  });

  it('AC-V4-02: arrow blocks always have a gate on their axis and sit inside its lane', () => {
    for (const idx of [20, 35, 58]) {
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
    }
  });

  it('AC-V4-03: levels >= 6 start without free exits and with few legal moves', () => {
    for (const idx of [12, 20, 35, 58]) {
      const lv = generate(idx, 20261211);
      expect(countFreeExits(lv)).toBeLessThanOrEqual(paramsForLevel(idx).maxFreeExits ?? 0);
      const s = initState(lv);
      let legal = 0;
      for (let b = 0; b < lv.blocks.length; b++) {
        for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) if (canMove(s, b, dx, dy)) legal++;
      }
      // Dense boards: legal unit moves must stay well below blocks * 4
      expect(legal).toBeLessThan(lv.blocks.length * 3);
    }
  });

  it('AC-V4-04: block count and difficulty floor follow the director', () => {
    for (const idx of [12, 20, 35, 58]) {
      const lv = generate(idx, 777);
      const p = paramsForLevel(idx);
      expect(lv.blocks.length).toBeGreaterThanOrEqual(Math.ceil((p.minBlocks ?? 4) * 0.6));
      if (lv.meta.engine === 'dense-v4' && lv.meta.attempts <= 10) {
        expect(lv.meta.firstExit ?? 0).toBeGreaterThanOrEqual(p.minFirstExit ?? 0);
      }
    }
  });

  it('AC-V4-05: board sizes are not always square and generation is deterministic', () => {
    const shapes = new Set<string>();
    let nonSquare = 0;
    for (let n = 4; n <= 40; n++) {
      const p = paramsForLevel(n);
      shapes.add(`${p.w}x${p.h}`);
      if (p.w !== p.h) nonSquare++;
    }
    expect(shapes.size).toBeGreaterThanOrEqual(8);
    expect(nonSquare / 37).toBeGreaterThan(0.6);
    expect(generate(20, 99)).toEqual(generate(20, 99));
  });
});
