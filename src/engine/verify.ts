import { applyMove, canMove, initState, settle } from './rules';
import type { Level, VerifyResult } from './types';

export function verify(lv: Level): VerifyResult {
  const s = initState(lv);
  const imm = settle(s).length;
  let n = 0;
  for (const m of lv.witness) {
    if (!canMove(s, m.b, m.dx, m.dy)) {
      return {
        ok: false,
        reason: `illegal move #${n}`,
        unitMoves: n,
        immediateExits: imm,
      };
    }
    applyMove(s, m.b, m.dx, m.dy);
    settle(s);
    n++;
  }
  return s.nAlive === 0
    ? { ok: true, unitMoves: n, immediateExits: imm }
    : {
        ok: false,
        reason: `${s.nAlive} blocks left`,
        unitMoves: n,
        immediateExits: imm,
      };
}
