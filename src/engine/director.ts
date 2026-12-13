import type { Params } from './types';

/** Sawtooth curve: every 5th level is Hard, every 10th is Boss. Levels 1-2 keep the legacy gentle generator. */
export function paramsForLevel(n: number): Params {
  const t = Math.min(1, (n - 1) / 80);
  const beat = n % 10 === 0 ? 1 : n % 5 === 0 ? 0.6 : 0;
  const base = Math.round(5 + 3.5 * t + beat);

  // Vary board aspect ratios so layouts aren't always squares (also on Hard/Boss levels)
  let w = base;
  let h = base;
  if (n >= 4) {
    const aspect = (n + Math.floor(n / 5)) % 5;
    if (aspect === 1) {
      w = Math.max(5, base - 1);
      h = Math.min(11, base + 2);
    } else if (aspect === 2) {
      w = Math.min(10, base + 1);
      h = Math.max(5, base - 1);
    } else if (aspect === 3) {
      h = Math.min(11, base + 2);
    } else if (aspect === 4) {
      w = Math.min(10, base + 2);
    }
  }
  w = Math.min(10, Math.max(5, w));
  h = Math.min(11, Math.max(5, h));

  return {
    w,
    h,
    nBlocks: Math.round(4 + 16 * t + beat * 3),
    nColors: Math.min(9, Math.round(3 + 5 * t + beat)),
    shapeTier: n < 3 ? 1 : n < 7 ? 2 : n < 18 ? 3 : 4,
    walls: n < 10 ? 0 : Math.round(1 + 3 * t),
    // Exactly 1 gate per color: extra gates only make levels easier
    gatesPerColor: [1, 1],
    shuffle: Math.round(14 + 34 * t + beat * 12),
    minExtra: n < 3 ? 0 : Math.min(0.85, 0.25 + 0.45 * t + beat * 0.15),
    arrowP: n < 12 ? 0 : 0.14 + 0.12 * t,
    iceBlockP: n < 20 ? 0 : 0.1 + 0.1 * t,
    iceGateP: n < 6 ? 0 : 0.15 + 0.2 * t,
    minDist: n < 3 ? 0 : 1,
    // Dense-pack generator (v4) knobs; undefined fillTarget => legacy generator
    fillTarget:
      n < 3 ? undefined : Math.min(n < 80 ? 0.72 : 0.68, 0.47 + 0.008 * (n - 3) + (n % 10 === 0 ? 0.03 : n % 5 === 0 ? 0.015 : 0)),
    minBlocks: n < 4 ? 4 : Math.min(20, Math.round(7 + 14 * t + beat * 2)),
    maxBlocks: 40,
    // At most one piece may leave at the start without other pieces moving first
    maxFreeExits: 1,
    // Tight boards (few legal moves per piece) and a second exit that does not follow the first right away
    maxLegalPerBlock: n < 8 ? undefined : n < 20 ? 0.9 : 0.7,
    minSecondExit: n < 12 ? 0 : 4,
    minKeepRatio: 0.75,
    maxRepairs: 6,
    witnessCap: 1200,
    firstCap: 800,
    nodeBudget: n < 60 ? 30000 : 40000,
    pruneAllRatio: 0.3,
  };
}
