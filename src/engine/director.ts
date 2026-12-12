import type { Params } from './types';

/** Sawtooth curve: every 5th level is Hard, every 10th is Boss. */
export function paramsForLevel(n: number): Params {
  const t = Math.min(1, (n - 1) / 80);
  const beat = n % 10 === 0 ? 1 : n % 5 === 0 ? 0.6 : 0;
  const size = Math.round(5 + 4 * t + beat * 1);
  const w = Math.min(10, size);
  const h = Math.min(12, size + (n > 20 ? 1 : 0));
  return {
    w,
    h,
    nBlocks: Math.round(4 + 16 * t + beat * 3),
    nColors: Math.min(9, Math.round(2 + 6 * t + beat)),
    shapeTier: n < 3 ? 1 : n < 8 ? 2 : n < 20 ? 3 : 4,
    walls: n < 12 ? 0 : Math.round(1 + 4 * t),
    gatesPerColor: n < 10 ? [1, 1] : [1, 2],
    shuffle: Math.round(10 + 30 * t + beat * 10),
    minExtra: n < 3 ? 0 : Math.min(0.75, 0.2 + 0.45 * t + beat * 0.15),
    arrowP: n < 15 ? 0 : 0.12 + 0.1 * t,
    iceBlockP: n < 25 ? 0 : 0.08 + 0.08 * t,
    iceGateP: n < 6 ? 0 : 0.15 + 0.2 * t,
    minDist: n < 3 ? 0 : 1,
  };
}
