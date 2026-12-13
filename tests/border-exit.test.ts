import { describe, expect, it } from 'vitest';
import { canExitAtBorder, exitBlockAtBorder, initState } from '../src/engine/rules';
import type { Level } from '../src/engine/types';

// 5x5 board. Green gate on the top edge (columns 1-2). Green piece = L of 3 cells at (1,0),(1,1),(2,1).
// A single blue block sits at (blueX, 0): at x=2 it is directly above the L's lower-right cell.
function makeLevel(blueX: number): Level {
  return {
    version: 4,
    seed: 1,
    index: 1,
    w: 5,
    h: 5,
    walls: new Array(25).fill(false),
    gates: [
      { side: 0, start: 1, len: 2, color: 0, ice: 0 },
      { side: 2, start: 2, len: 1, color: 1, ice: 0 },
    ],
    blocks: [
      { color: 0, cells: [[0, 0], [0, 1], [1, 1]], arrow: '', ice: 0 },
      { color: 1, cells: [[0, 0]], arrow: '', ice: 0 },
    ],
    start: [
      { x: 1, y: 0 },
      { x: blueX, y: 0 },
    ],
    witness: [],
    meta: { colors: 2, scrambleSteps: 0, immediateExits: 0, attempts: 1, fill: 0 },
  };
}

describe('border exit needs a clear path for every cell', () => {
  it('does not let the L piece leave while a blue block blocks its other tip', () => {
    const s = initState(makeLevel(2));
    expect(canExitAtBorder(s, 0)).toBe(-1);
    expect(exitBlockAtBorder(s, 0)).toBe(-1);
    expect(s.alive[0]).toBe(1);
  });

  it('lets the L piece leave when nothing is in its way', () => {
    const s = initState(makeLevel(4));
    expect(canExitAtBorder(s, 0)).toBe(0);
    expect(exitBlockAtBorder(s, 0)).toBe(0);
    expect(s.alive[0]).toBe(0);
  });
});
