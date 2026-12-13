import { describe, expect, it } from 'vitest';
import { applyMove, canExitAtBorder, exitBlockAtBorder, initPlayState } from '../src/engine';
import { hashState } from '../src/engine/solver';
import { planHint } from '../src/engine/hint';
import type { PrebuiltFile } from '../src/config/prebuilt';

const modules = import.meta.glob('../public/levels/*.json', { eager: true, import: 'default' }) as Record<string, PrebuiltFile>;
const byIndex = new Map(Object.values(modules).map((d) => [d.index, d]));
const SAMPLE = [6, 13, 27, 56, 77, 85];

describe('hint power', () => {
  it.each(SAMPLE)(
    'level %i: following the hints never revisits a position and clears the board',
    (idx) => {
      const data = byIndex.get(idx);
      if (!data) return;
      const s = initPlayState(data.level);
      const key = (): string =>
        `${Array.from(s.x).join(',')}|${Array.from(s.y).join(',')}|${Array.from(s.alive).join('')}`;
      const seen = new Set<string>([key()]);
      const visited = new Set<number>([hashState(s)]);
      const log: string[] = [];
      const tail = (): string => `\n${log.slice(-15).join('\n')}`;
      const cap = data.level.blocks.length * 10;
      for (let i = 0; i < cap && s.nAlive > 0; i++) {
        const h = planHint(s, visited);
        expect(h, `level ${idx}: no hint at step ${i}${tail()}`).not.toBeNull();
        if (!h) return;
        log.push(
          `${i}: b${h.b} (${s.x[h.b]},${s.y[h.b]}) -> (${h.toX},${h.toY}) exits=${h.exits} witness=${!!h.fromWitness} alive=${s.nAlive}`
        );
        if (h.exits && canExitAtBorder(s, h.b) >= 0) {
          exitBlockAtBorder(s, h.b);
        } else {
          applyMove(s, h.b, h.toX - s.x[h.b], h.toY - s.y[h.b]);
        }
        const k = key();
        expect(seen.has(k), `level ${idx}: hint ${i} repeated an earlier position${tail()}`).toBe(false);
        seen.add(k);
        visited.add(hashState(s));
      }
      expect(s.nAlive, `level ${idx}: board not cleared by following hints${tail()}`).toBe(0);
    },
    120000
  );
});
