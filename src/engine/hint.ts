import { applyMove, cloneState, getBlockIce, initState, settle } from './rules';
import { findHint, hashState, pathTo, pathToMoves, reachFrom, type HintSuggestion } from './solver';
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

/** Nodes the guided search may expand when the normal search finds no progress. */
const GUIDED_BUDGET = 400;

interface WitnessPos {
  x: number[];
  y: number[];
}

/** Positions of the generator solution that still contain every piece alive in s (others are ignored). */
function witnessPositions(s: State): WitnessPos[] {
  const w = s.lv.witness;
  const sim = initState(s.lv);
  settle(sim);
  const n = s.alive.length;
  const out: WitnessPos[] = [];
  for (let i = 0; i <= w.length; i++) {
    let ok = true;
    for (let b = 0; b < n && ok; b++) {
      if (s.alive[b] && !sim.alive[b]) ok = false;
    }
    if (ok) out.push({ x: Array.from(sim.x), y: Array.from(sim.y) });
    if (i < w.length && sim.alive[w[i].b]) {
      applyMove(sim, w[i].b, w[i].dx, w[i].dy);
      settle(sim);
    }
  }
  return out;
}

/** Fewest live pieces that differ from any witness position (0 = the board is on the generator solution). */
function witnessGap(c: State, live: number[], pos: WitnessPos[]): number {
  let best = live.length + 1;
  for (const p of pos) {
    let m = 0;
    for (const b of live) {
      if (c.x[b] !== p.x[b] || c.y[b] !== p.y[b]) {
        m++;
        if (m >= best) break;
      }
    }
    if (m < best) best = m;
    if (best === 0) break;
  }
  return best;
}

function canAnyExit(c: State): boolean {
  for (let b = 0; b < c.alive.length; b++) {
    if (!c.alive[b] || getBlockIce(c, b) > c.exits) continue;
    if (reachFrom(c, b).exitPos.length > 0) return true;
  }
  return false;
}

/**
 * Best-first search over single-piece macro moves. A node is better the closer the board is to some position of the
 * generator solution. It stops when a piece can exit or the board lands on the solution, and returns the first move
 * of that path. Works even after the player has drifted away from the solution.
 */
function guidedHint(s: State, avoid?: Set<number>): HintSuggestion | null {
  const pos = witnessPositions(s);
  if (!pos.length) return null;
  const live: number[] = [];
  for (let b = 0; b < s.alive.length; b++) {
    if (s.alive[b]) live.push(b);
  }
  const rootGap = witnessGap(s, live, pos);
  const seen = new Set<number>(avoid ?? []);
  seen.add(hashState(s));
  type GNode = { s: State; m: number; gap: number; first: HintSuggestion };
  const open: GNode[] = [];
  let best: GNode | null = null;

  const expand = (from: State, m: number, first: HintSuggestion | null): HintSuggestion | null => {
    for (let b = 0; b < from.alive.length; b++) {
      if (!from.alive[b] || getBlockIce(from, b) > from.exits) continue;
      const r = reachFrom(from, b);
      for (const k of r.parent.keys()) {
        if (k === r.startK) continue;
        const p = pathTo(r.parent, k);
        const dest = p[p.length - 1];
        const c = cloneState(from);
        for (const mv of pathToMoves(b, p)) applyMove(c, mv.b, mv.dx, mv.dy);
        settle(c);
        const hh = hashState(c);
        if (seen.has(hh)) continue;
        seen.add(hh);
        const hint: HintSuggestion = first ?? { b, toX: dest[0], toY: dest[1], exits: c.exits > s.exits };
        if (c.nAlive < s.nAlive || canAnyExit(c)) return hint;
        const gap = witnessGap(c, live, pos);
        if (gap === 0) return hint;
        const node: GNode = { s: c, m: m + 1, gap, first: hint };
        open.push(node);
        if (!best || gap < best.gap || (gap === best.gap && node.m < best.m)) best = node;
      }
    }
    return null;
  };

  const done = expand(s, 0, null);
  if (done) return done;
  let nodes = 0;
  while (open.length && nodes < GUIDED_BUDGET) {
    let bi = 0;
    for (let i = 1; i < open.length; i++) {
      if (open[i].gap * 5 + open[i].m < open[bi].gap * 5 + open[bi].m) bi = i;
    }
    const cur = open[bi];
    open[bi] = open[open.length - 1];
    open.pop();
    nodes++;
    const hit = expand(cur.s, cur.m, cur.first);
    if (hit) return hit;
  }
  const chosen = best as GNode | null;
  return chosen && chosen.gap < rootGap ? chosen.first : null;
}

/** When the normal search finds nothing: next step of the generator solution, else the guided search. */
function stuckHint(s: State, avoid?: Set<number>): HintSuggestion | null {
  const next = hintFromWitness(s);
  if (next && !revisits(s, next.b, next.toX, next.toY, avoid)) return next;
  return guidedHint(s, avoid) ?? hintReturnToWitness(s, avoid);
}

type HintFn = (st: State, av?: Set<number>) => HintSuggestion | null;

const smartHint: HintFn = (st, av) =>
  findHint(st, undefined, av, true) ?? stuckHint(st, av) ?? findHint(st, 0, av);

/** Most extra steps of the same piece that can be folded into one hint. */
const MAX_MERGE = 6;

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

/**
 * Default hint for the game, one move per piece. It uses the search-based findHint, which is short and efficient on
 * open boards. When that search finds no progress (very full boards), it follows the generator solution or searches
 * toward it, instead of suggesting an arbitrary move.
 */
export function consolidatedHint(s: State, avoid?: Set<number>): HintSuggestion | null {
  return consolidate(s, avoid, smartHint(s, avoid), smartHint);
}
