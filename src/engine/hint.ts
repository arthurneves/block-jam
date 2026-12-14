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

interface Candidate {
  mism: number;
  x: number[];
  y: number[];
}

/**
 * Off the witness path: send one piece at a time to its place in a witness position. Targets, in order: the position
 * closest to the current state, then the last position where every piece still alive is on the board (right before
 * the next of them exits).
 */
function hintReturnToWitness(s: State, avoid?: Set<number>): HintSuggestion | null {
  const w = s.lv.witness;
  if (!w.length) return null;
  const sim = initState(s.lv);
  settle(sim);
  const n = s.alive.length;
  const cands: (Candidate | null)[] = [];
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
    cands.push(ok ? { mism, x: Array.from(sim.x), y: Array.from(sim.y) } : null);
    if (i < w.length && sim.alive[w[i].b]) {
      applyMove(sim, w[i].b, w[i].dx, w[i].dy);
      settle(sim);
    }
  }
  let last = -1;
  let best = -1;
  for (let i = 0; i < cands.length; i++) {
    const c = cands[i];
    if (!c) continue;
    last = i;
    if (c.mism > 0 && (best < 0 || c.mism <= (cands[best] as Candidate).mism)) best = i;
  }
  const order: number[] = [];
  if (best >= 0) order.push(best);
  if (last >= 0 && last !== best && (cands[last] as Candidate).mism > 0) order.push(last);
  for (const i of order) {
    const c = cands[i] as Candidate;
    for (let b = 0; b < n; b++) {
      if (!s.alive[b] || getBlockIce(s, b) > s.exits) continue;
      const tx = c.x[b];
      const ty = c.y[b];
      if (tx === s.x[b] && ty === s.y[b]) continue;
      if (!reachFrom(s, b).parent.has(pk(tx, ty))) continue;
      if (revisits(s, b, tx, ty, avoid)) continue;
      return { b, toX: tx, toY: ty, exits: false, fromWitness: true };
    }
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
 * Hint planner. Exits and pulls come first, then the next step of the generator solution (known to be solvable),
 * then a move back toward it. avoid holds positions already visited in this attempt.
 */
export function planHint(s: State, avoid?: Set<number>): HintSuggestion | null {
  const base = findHint(s, 0, avoid);
  if (!base || base.exits) return base;
  const next = hintFromWitness(s);
  if (next && !revisits(s, next.b, next.toX, next.toY, avoid)) return next;
  return hintReturnToWitness(s, avoid) ?? base;
}

type HintFn = (st: State, av?: Set<number>) => HintSuggestion | null;

/** Most extra steps of the same piece that can be folded into one hint. */
const MAX_MERGE = 8;

/**
 * One hint = one move of one piece. While the step after the suggested move is again for the same piece, it is
 * simulated and added to the destination, so the player makes a single drag. Stops when the next step belongs to
 * another piece, when it would send the piece back to a cell it already passed, or when it takes the piece out.
 */
function consolidate(
  s: State,
  avoid: Set<number> | undefined,
  first: HintSuggestion | null,
  next: HintFn
): HintSuggestion | null {
  if (!first || first.exits) return first;
  const b = first.b;
  const look = new Set<number>(avoid ?? []);
  look.add(hashState(s));
  const seenPos = new Set<number>([pk(s.x[b], s.y[b]), pk(first.toX, first.toY)]);
  const sim = cloneState(s);
  let toX = first.toX;
  let toY = first.toY;
  let exits = false;
  for (let i = 0; i < MAX_MERGE; i++) {
    applyMove(sim, b, toX - sim.x[b], toY - sim.y[b]);
    const nx = next(sim, look);
    if (!nx || nx.b !== b) break;
    const k = pk(nx.toX, nx.toY);
    if (seenPos.has(k)) break;
    seenPos.add(k);
    toX = nx.toX;
    toY = nx.toY;
    if (nx.exits) {
      exits = true;
      break;
    }
  }
  return { ...first, toX, toY, exits };
}

/** Different hints in a row, with no piece leaving the board, before the search is considered stuck. */
const STALL_DRAGS = 6;
const progress = new WeakMap<object, { nAlive: number; hash: number; since: number }>();

function isStalled(s: State): boolean {
  const h = hashState(s);
  const t = progress.get(s.lv);
  if (!t || t.nAlive !== s.nAlive) {
    progress.set(s.lv, { nAlive: s.nAlive, hash: h, since: 0 });
    return false;
  }
  if (t.hash !== h) {
    t.hash = h;
    t.since++;
  }
  return t.since >= STALL_DRAGS;
}

/**
 * Default hint for the game, one move per piece. It uses the search-based findHint, which is short and efficient on
 * open boards. When STALL_DRAGS drags in a row bring no exit (very full boards), it follows the generator solution
 * until the next piece leaves, then goes back to findHint.
 */
export function consolidatedHint(s: State, avoid?: Set<number>): HintSuggestion | null {
  const fn: HintFn = isStalled(s) ? planHint : (st, av) => findHint(st, undefined, av);
  return consolidate(s, avoid, fn(s, avoid), fn);
}
