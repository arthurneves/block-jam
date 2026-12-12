import type { Params } from './types';

/** Sawtooth curve: every 5th level is Hard, every 10th is Boss. */
export function paramsForLevel(n: number): Params {
  const t = Math.min(1, (n - 1) / 80);
  const beat = n % 10 === 0 ? 1 : n % 5 === 0 ? 0.6 : 0;
  const base = Math.round(5 + 3.5 * t + beat * 1);

  // Vary board aspect ratios so layouts aren't always squares
  let w = base;
  let h = base;
  if (n >= 4) {
    const aspect = n % 5;
    if (aspect === 1) {
      w = Math.max(5, base - 1);
      h = Math.min(11, base + 2);
    } else if (aspect === 2) {
      w = Math.min(10, base + 1);
      h = Math.max(5, base - 1);
    } else if (aspect === 3) {
      w = Math.max(5, base);
      h = Math.min(11, base + 2);
    } else if (aspect === 4) {
      w = Math.min(10, base + 2);
      h = Math.max(5, base);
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
    // Strictly 1 gate per color so blocks don't get redundant escape routes
    gatesPerColor: [1, 1],
    shuffle: Math.round(14 + 34 * t + beat * 12),
    minExtra: n < 3 ? 0 : Math.min(0.85, 0.25 + 0.45 * t + beat * 0.15),
    arrowP: n < 12 ? 0 : 0.14 + 0.12 * t,
    iceBlockP: n < 20 ? 0 : 0.1 + 0.1 * t,
    iceGateP: n < 6 ? 0 : 0.15 + 0.2 * t,
    minDist: n < 3 ? 0 : 1,
  };
}
