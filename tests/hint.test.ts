import { describe, expect, it } from 'vitest';
import { applyMove, canExitAtBorder, exitBlockAtBorder, initPlayState } from '../src/engine';
import { findHint } from '../src/engine/solver';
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
      const cap = data.level.blocks.length * 6;
      for (let i = 0; i < cap && s.nAlive > 0; i++) {
        const h = findHint(s);
        expect(h, `level ${idx}: no hint at step ${i}`).not.toBeNull();
        if (!h) return;
        if (h.exits && canExitAtBorder(s, h.b) >= 0) {
          exitBlockAtBorder(s, h.b);
        } else {
          applyMove(s, h.b, h.toX - s.x[h.b], h.toY - s.y[h.b]);
        }
        const k = key();
        expect(seen.has(k), `level ${idx}: hint ${i} repeated an earlier position`).toBe(false);
        seen.add(k);
      }
      expect(s.nAlive, `level ${idx}: board not cleared by following hints`).toBe(0);
    },
    60000
  );
});
