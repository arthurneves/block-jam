import { describe, expect, it } from 'vitest';
import { applyMove, canExitAtBorder, exitBlockAtBorder, initPlayState } from '../src/engine';
import { consolidatedHint } from '../src/engine/hint';
import { hashState, type HintSuggestion } from '../src/engine/solver';
import type { PrebuiltFile } from '../src/config/prebuilt';

const modules = import.meta.glob('../public/levels/*.json', { eager: true, import: 'default' }) as Record<string, PrebuiltFile>;
const byIndex = new Map(Object.values(modules).map((d) => [d.index, d]));
const SAMPLE = [6, 13, 27, 56, 77, 85];
const MUST_CLEAR = new Set([6, 13, 56, 85]);

describe('consolidated hint', () => {
  it.each(SAMPLE)(
    'level %i: one move per piece, never the same piece twice in a row',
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
      const cap = data.level.blocks.length * 6;
      let prev: HintSuggestion | null = null;
      let sameInRow = 0;
      let used = 0;
      for (let i = 0; i < cap && s.nAlive > 0; i++) {
        const h = consolidatedHint(s, visited);
        expect(h, `level ${idx}: no hint at step ${i}${tail()}`).not.toBeNull();
        if (!h) return;
        used++;
        if (prev && prev.b === h.b) sameInRow++;
        prev = h;
        log.push(
          `${i}: b${h.b} (${s.x[h.b]},${s.y[h.b]}) -> (${h.toX},${h.toY}) exits=${h.exits} alive=${s.nAlive}`
        );
        if (h.exits && canExitAtBorder(s, h.b) >= 0) {
          exitBlockAtBorder(s, h.b);
        } else {
          applyMove(s, h.b, h.toX - s.x[h.b], h.toY - s.y[h.b]);
          if (h.exits && s.alive[h.b] && canExitAtBorder(s, h.b) >= 0) exitBlockAtBorder(s, h.b);
        }
        const k = key();
        expect(seen.has(k), `level ${idx}: hint ${i} repeated an earlier position${tail()}`).toBe(false);
        seen.add(k);
        visited.add(hashState(s));
      }
      console.log(`level ${idx}: ${used} drags for ${data.level.blocks.length} blocks (par ${data.level.meta.par ?? '?'}), left ${s.nAlive}, same piece in a row ${sameInRow}`);
      expect(sameInRow, `level ${idx}: same piece twice in a row${tail()}`).toBe(0);
      if (MUST_CLEAR.has(idx)) {
        expect(s.nAlive, `level ${idx}: board not cleared in ${cap} hints${tail()}`).toBe(0);
      }
    },
    120000
  );
});
