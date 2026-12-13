import { applyMove, cloneState, getBlockIce, initState, settle } from './rules';
import { findHint, hashState, reachFrom, type HintSuggestion } from './solver';
import type { State } from './types';

const pk = (x: number, y: number): number => (y + 64) * 256 + (x + 64);

/** Continue the generator solution (witness) from the current state, comparing only pieces that are still alive. */
function hintFromWitness(s: State): HintSuggestion | null {
  const w = s.lv.witness;
  if (!w.length) return null;
  const sim = initState(s.lv);
  settle(sim);
  const n = s.alive.length;
  const matches = (): boolean => {
    for (let b = 0; b < n; b++) {
      if (!s.alive[b]) continue;
      if (!sim.alive[b] || sim.x[b] !== s.x[b] || sim.y[b] !== s.y[b]) return false;
    }
    return true;
  };
  for (let i = 0; i < w.length; i++) {
    if (matches()) {
      const probe = cloneState(sim);
      let j = i;
      while (j < w.length && !s.alive[w[j].b]) {
        if (probe.alive[w[j].b]) {
          applyMove(probe, w[j].b, w[j].dx, w[j].dy);
          settle(probe);
        }
        j++;
      }
      if (j >= w.length) return null;
      const b = w[j].b;
      if (!probe.alive[b]) return null;
      let tx = probe.x[b];
      let ty = probe.y[b];
      for (let k = j; k < w.length && w[k].b === b && probe.alive[b]; k++) {
        applyMove(probe, b, w[k].dx, w[k].dy);
        tx = probe.x[b];
        ty = probe.y[b];
        const prevExits = probe.exits;
        settle(probe);
        if (probe.exits > prevExits || !probe.alive[b]) {
          return { b, toX: tx, toY: ty, exits: true, fromWitness: true };
        }
      }
      if (tx !== s.x[b] || ty !== s.y[b]) {
        return { b, toX: tx, toY: ty, exits: false, fromWitness: true };
      }
      return null;
    }
    if (sim.alive[w[i].b]) {
      applyMove(sim, w[i].b, w[i].dx, w[i].dy);
      settle(sim);
    }
  }
  return null;
}

/** Off the witness path: find the closest witness position and send one piece at a time to its place there. */
function hintReturnToWitness(s: State, avoid?: Set<number>): HintSuggestion | null {
  const w = s.lv.witness;
  if (!w.length) return null;
  const sim = initState(s.lv);
  settle(sim);
  const n = s.alive.length;
  let bestMism = -1;
  let bestX: number[] = [];
  let bestY: number[] = [];
  for (let i = 0; i <= w.length; i++) {
    let ok = true;
    let mism = 0;
    for (let b = 0; b < n; b++) {
      if (!s.alive[b]) continue;
      if (!sim.alive[b]) {
        ok = false;
        break;
      }
      if (sim.x[b] !== s.x[b] || sim.y[b] !== s.y[b]) mism++;
    }
    if (ok && mism > 0 && (bestMism < 0 || mism <= bestMism)) {
      bestMism = mism;
      bestX = Array.from(sim.x);
      bestY = Array.from(sim.y);
    }
    if (i < w.length && sim.alive[w[i].b]) {
      applyMove(sim, w[i].b, w[i].dx, w[i].dy);
      settle(sim);
    }
  }
  if (bestMism < 0) return null;
  for (let b = 0; b < n; b++) {
    if (!s.alive[b] || getBlockIce(s, b) > s.exits) continue;
    const tx = bestX[b];
    const ty = bestY[b];
    if (tx === s.x[b] && ty === s.y[b]) continue;
    if (!reachFrom(s, b).parent.has(pk(tx, ty))) continue;
    if (revisits(s, b, tx, ty, avoid)) continue;
    return { b, toX: tx, toY: ty, exits: false, fromWitness: true };
  }
  return null;
}

function revisits(s: State, b: number, toX: number, toY: number, avoid?: Set<number>): boolean {
  if (!avoid) return false;
  const c = cloneState(s);
  applyMove(c, b, toX - c.x[b], toY - c.y[b]);
  return avoid.has(hashState(c));
}

/**
 * Hint planner. Exits and pulls come first, then the generator solution (known to be solvable), then a move that
 * goes back to that path. avoid holds positions already visited in this attempt.
 */
export function planHint(s: State, avoid?: Set<number>): HintSuggestion | null {
  const base = findHint(s, 0, avoid);
  if (!base || base.exits) return base;
  const next = hintFromWitness(s);
  if (next && !revisits(s, next.b, next.toX, next.toY, avoid)) return next;
  return hintReturnToWitness(s, avoid) ?? base;
}
