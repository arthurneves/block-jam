import { describe, expect, it } from 'vitest';
import { applyMove, canExitAtBorder, exitBlockAtBorder, initPlayState } from '../src/engine';
import { consolidatedHint } from '../src/engine/hint';
import { hashState, type HintSuggestion } from '../src/engine/solver';
import type { PrebuiltFile } from '../src/config/prebuilt';

const modules = import.meta.glob('../public/levels/*.json', { eager: true, import: 'default' }) as Record<string, PrebuiltFile>;
const byIndex = new Map(Object.values(modules).map((d) => [d.index, d]));
const SAMPLE = [6, 13, 27, 56, 77, 85];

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
      const violations: string[] = [];
      const cap = data.level.blocks.length * 6;
      let prev: HintSuggestion | null = null;
      let used = 0;
      for (let i = 0; i < cap && s.nAlive > 0; i++) {
        const h = consolidatedHint(s, visited);
        expect(h, `level ${idx}: no hint at step ${i}${tail()}`).not.toBeNull();
        if (!h) return;
        used++;
        log.push(
          `${i}: b${h.b} (${s.x[h.b]},${s.y[h.b]}) -> (${h.toX},${h.toY}) exits=${h.exits} witness=${!!h.fromWitness} alive=${s.nAlive}`
        );
        if (prev && prev.b === h.b && violations.length < 5) {
          violations.push(`step ${i}:\n${log.slice(-4).join('\n')}`);
        }
        const repeated = prev !== null && prev.b === h.b;
        prev = h;
        if (repeated && violations.length >= 5) violations.push('...');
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
      console.log(
        `level ${idx}: ${used} drags for ${data.level.blocks.length} blocks (par ${data.level.meta.par ?? '?'}), left ${s.nAlive}, same piece in a row ${violations.length}\n${violations.join('\n')}`
      );
      expect(s.nAlive, `level ${idx}: board not cleared in ${cap} hints${tail()}`).toBe(0);
      expect(violations.length, `level ${idx}: same piece twice in a row\n${violations.join('\n')}`).toBe(0);
    },
    120000
  );
});
