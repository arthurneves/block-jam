import { describe, expect, it } from 'vitest';
import { analyseTactics, type TacticReport } from '../src/engine/tactics';
import type { PrebuiltFile } from '../src/config/prebuilt';

const modules = import.meta.glob('../public/levels/*.json', { eager: true, import: 'default' }) as Record<string, PrebuiltFile>;

const avg = (rows: TacticReport[], f: (r: TacticReport) => number): string =>
  (rows.reduce((s, r) => s + f(r), 0) / Math.max(1, rows.length)).toFixed(1);

describe('tactics report', () => {
  it('lists the tactics found in the prebuilt levels', () => {
    const files = Object.values(modules).sort((a, b) => a.index - b.index);
    const rows = files.map((d) => analyseTactics(d.level));
    const lines = rows.map(
      (r) =>
        `${String(r.index).padStart(3)} | blocos ${String(r.blocks).padStart(2)} cores ${r.colors} | cadeados ${r.locks} ciclos ${r.cycles} cadeia ${r.chain} | desvios ${r.retreats} | gelo ${r.ice} | jogadas ${r.macros}`
    );
    const groups: string[] = [];
    for (let from = 0; from < rows.length; from += 10) {
      const g = rows.slice(from, from + 10);
      groups.push(
        `fases ${g[0].index}-${g[g.length - 1].index}: cadeados ${avg(g, (r) => r.locks)} ciclos ${avg(g, (r) => r.cycles)} cadeia ${avg(g, (r) => r.chain)} desvios ${avg(g, (r) => r.retreats)} gelo ${avg(g, (r) => r.ice)} jogadas ${avg(g, (r) => r.macros)}`
      );
    }
    const none = rows.filter((r) => r.locks + r.cycles + r.retreats + r.ice === 0).map((r) => r.index);
    console.log(`\n${lines.join('\n')}\n\nMedias por dezena:\n${groups.join('\n')}\n\nSem nenhuma tatica: ${none.join(', ') || 'nenhuma'}\n`);
    expect(rows.length).toBeGreaterThan(0);
  });
});
