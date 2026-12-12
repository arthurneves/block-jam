import { paramsForLevel } from './director';
import { generateDense } from './dense';
import { generate as generateLegacy } from './generator';
import type { Level, Params } from './types';
import { verify } from './verify';

export const GEN_VERSION = 6;

const cache = new Map<string, string>();

/** Gates of colors that have no piece are useless (and confusing): drop them. Safe for any level (witness only moves pieces). */
export function stripOrphanGates(lv: Level): Level {
  const colors = new Set(lv.blocks.map((b) => b.color));
  if (lv.gates.every((g) => colors.has(g.color))) return lv;
  return { ...lv, gates: lv.gates.filter((g) => colors.has(g.color)) };
}

/** Progressively cheaper/easier settings, each with a fresh node budget, before giving up on the dense generator. */
function relaxedParams(p: Params, round: number): Params {
  if (round === 1) {
    return {
      ...p,
      fillTarget: (p.fillTarget ?? 0.5) - 0.1,
      minKeepRatio: 0.65,
      witnessCap: 900,
      nodeBudget: 20000,
      maxLegalPerBlock: p.maxLegalPerBlock === undefined ? undefined : p.maxLegalPerBlock + 0.3,
      minSecondExit: p.minSecondExit ? 2 : 0,
    };
  }
  return {
    ...p,
    w: Math.min(p.w, 8),
    h: Math.min(p.h, 8),
    fillTarget: (p.fillTarget ?? 0.5) - 0.2,
    minKeepRatio: 0.5,
    witnessCap: 700,
    maxRepairs: 8,
    nodeBudget: 16000,
    maxLegalPerBlock: undefined,
    minSecondExit: 0,
  };
}

/**
 * Public generator entry point.
 * - Levels >= 3 (fillTarget defined) use the dense-pack + forward-solve generator (v4), retried with relaxed settings.
 * - Levels 1-2, custom params without fillTarget, or when every dense round fails use the legacy generator.
 * Orphan gates are always stripped. Results are memoized as JSON and EVERY call returns a fresh JSON round-tripped
 * copy, so the first call and cached calls are identical (the legacy generator emits -0, which JSON turns into 0).
 */
export function generate(index: number, seed: number, p: Params = paramsForLevel(index)): Level {
  const key = `${index}:${seed}:${JSON.stringify(p)}`;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit) as Level;

  let lv: Level | null = null;
  if (p.fillTarget !== undefined) {
    for (let round = 0; round <= 2 && !lv; round++) {
      const cand = generateDense(index, seed, round === 0 ? p : relaxedParams(p, round));
      if (cand && verify(cand).ok) lv = cand;
    }
  }
  const out = stripOrphanGates(lv ?? generateLegacy(index, seed, p));

  const json = JSON.stringify(out);
  if (cache.size >= 64) cache.delete(cache.keys().next().value as string);
  cache.set(key, json);
  return JSON.parse(json) as Level;
}
