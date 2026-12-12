import { paramsForLevel } from './director';
import { generateDense } from './dense';
import { generate as generateLegacy } from './generator';
import type { Level, Params } from './types';
import { verify } from './verify';

export const GEN_VERSION = 4;

const cache = new Map<string, string>();

/**
 * Public generator entry point.
 * - Levels >= 3 (fillTarget defined) use the dense-pack + forward-solve generator (v4).
 * - Levels 1-2, custom params without fillTarget, or v4 failures use the legacy reverse-insertion generator.
 * Results are memoized (as JSON) because v4 is more expensive than the legacy generator.
 */
export function generate(index: number, seed: number, p: Params = paramsForLevel(index)): Level {
  const key = `${index}:${seed}:${JSON.stringify(p)}`;
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit) as Level;

  let lv: Level | null = null;
  if (p.fillTarget !== undefined) {
    lv = generateDense(index, seed, p);
    if (lv && !verify(lv).ok) lv = null;
  }
  const out = lv ?? generateLegacy(index, seed, p);

  if (cache.size >= 64) cache.delete(cache.keys().next().value as string);
  cache.set(key, JSON.stringify(out));
  return out;
}
