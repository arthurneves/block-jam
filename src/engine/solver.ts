import {
  applyMove,
  canExitAtBorder,
  cloneState,
  exitGateAt,
  fits,
  getBlockCells,
  getBlockIce,
  initState,
  isBlockWild,
  settle,
} from './rules';
import { DX, DY, type Level, type Move, type SolveResult, type State } from './types';

const pk = (x: number, y: number): number => (y + 64) * 256 + (x + 64);

/** Plan B: strip cancelling pairs and merge consecutive moves of the same block into macro count. */
export function compactWitnessMacroCount(witness: Move[]): number {
  const stack: Move[] = [];
  for (const m of witness) {
    const top = stack[stack.length - 1];
    if (top && top.b === m.b && top.dx === -m.dx && top.dy === -m.dy) {
      stack.pop();
    } else {
      stack.push(m);
    }
  }
  if (stack.length === 0) return 0;
  let macros = 1;
  for (let i = 1; i < stack.length; i++) {
    if (stack[i].b !== stack[i - 1].b) macros++;
  }
  return macros;
}

export function reachFrom(s: State, b: number) {
  const d = s.lv.blocks[b];
  const cells = getBlockCells(s, b);
  const bIce = getBlockIce(s, b);
  const wild = isBlockWild(s, b);
  const parent = new Map<number, number>();
  const startK = pk(s.x[b], s.y[b]);
  parent.set(startK, -1);
  const exitPos: number[] = [];
  const qx: number[] = [s.x[b]];
  const qy: number[] = [s.y[b]];

  for (let h = 0; h < qx.length; h++) {
    const cx = qx[h];
    const cy = qy[h];
    for (let dir = 0; dir < 4; dir++) {
      const dx = DX[dir];
      const dy = DY[dir];
      if (d.arrow === 'H' && dy !== 0) continue;
      if (d.arrow === 'V' && dx !== 0) continue;
      const nx = cx + dx;
      const ny = cy + dy;
      const k = pk(nx, ny);
      if (parent.has(k)) continue;
      if (!fits(s.lv, s.occ, cells, nx, ny, b)) continue;
      parent.set(k, pk(cx, cy));
      if (
        exitGateAt(
          s.lv,
          s.occ,
          s.exits,
          d,
          nx,
          ny,
          b,
          cells,
          bIce,
          s.gateIce,
          wild
        ) >= 0
      ) {
        exitPos.push(k);
        continue;
      }
      qx.push(nx);
      qy.push(ny);
    }
  }
  return { parent, exitPos, startK };
}

export function pathTo(parent: Map<number, number>, k: number): [number, number][] {
  const out: [number, number][] = [];
  let cur: number | undefined = k;
  while (cur !== undefined && cur !== -1) {
    out.push([(cur & 255) - 64, (cur >> 8) - 64]);
    cur = parent.get(cur);
  }
  return out.reverse();
}

export function pathToMoves(b: number, path: [number, number][]): Move[] {
  const m: Move[] = [];
  for (let i = 1; i < path.length; i++) {
    m.push({ b, dx: path[i][0] - path[i - 1][0], dy: path[i][1] - path[i - 1][1] });
  }
  return m;
}

function closure(s: State): number {
  let macros = 0;
  for (let progress = true; progress; ) {
    progress = false;
    for (let b = 0; b < s.alive.length; b++) {
      if (!s.alive[b] || getBlockIce(s, b) > s.exits) continue;
      const r = reachFrom(s, b);
      if (r.exitPos.length) {
        for (const m of pathToMoves(b, pathTo(r.parent, r.exitPos[0]))) {
          applyMove(s, m.b, m.dx, m.dy);
        }
        settle(s);
        macros++;
        progress = true;
      }
    }
  }
  return macros;
}

/** Counts how many blocks can exit right from the start without moving any blocking piece. */
export function countFreeExits(lv: Level): number {
  const root = initState(lv);
  settle(root);
  closure(root);
  return root.exits;
}

/** Hash of piece positions + alive flags (shared by the solver and the Hint power). */
export const hashPositions = (
  alive: ArrayLike<number>,
  x: ArrayLike<number>,
  y: ArrayLike<number>
): number => {
  let h = 17;
  for (let i = 0; i < alive.length; i++) {
    h = (Math.imul(h, 31) + (alive[i] ? x[i] * 64 + y[i] + 1 : 0)) | 0;
  }
  return h;
};

export const hashState = (s: State): number => hashPositions(s.alive, s.x, s.y);

export function solve(lv: Level, nodeBudget = 400): SolveResult {
  const root = initState(lv);
  settle(root);
  const macros0 = closure(root);
  type Node = { s: State; m: number };
  const open: Node[] = [{ s: root, m: macros0 }];
  const seen = new Set<number>([hashState(root)]);
  let nodes = 0;

  while (open.length && nodes < nodeBudget) {
    open.sort((a, b) => a.s.nAlive * 3 + a.m * 0.2 - (b.s.nAlive * 3 + b.m * 0.2));
    const cur = open.shift()!;
    nodes++;
    if (cur.s.nAlive === 0) return { solved: true, macroMoves: cur.m, nodes };

    for (let b = 0; b < cur.s.alive.length; b++) {
      if (!cur.s.alive[b] || getBlockIce(cur.s, b) > cur.s.exits) continue;
      const r = reachFrom(cur.s, b);
      for (const k of r.parent.keys()) {
        if (k === r.startK) continue;
        const c = cloneState(cur.s);
        const p = pathTo(r.parent, k);
        for (const mv of pathToMoves(b, p)) applyMove(c, mv.b, mv.dx, mv.dy);
        settle(c);
        const hh = hashState(c);
        if (seen.has(hh)) continue;
        seen.add(hh);
        const extra = closure(c);
        if (c.nAlive === 0) {
          return { solved: true, macroMoves: cur.m + 1 + extra, nodes };
        }
        if (extra > 0 || c.exits > cur.s.exits) {
          open.push({ s: c, m: cur.m + 1 + extra });
        } else {
          open.push({ s: c, m: cur.m + 1 });
        }
      }
    }
  }
  return { solved: false, macroMoves: -1, nodes };
}

export interface HintSuggestion {
  b: number;
  toX: number;
  toY: number;
  exits: boolean;
  fromWitness?: boolean;
}

function hintFromWitness(s: State): HintSuggestion | null {
  if (!s.lv.witness.length) return null;
  const targetHash = hashState(s);
  const sim = initState(s.lv);
  settle(sim);
  const w = s.lv.witness;
  for (let i = 0; i < w.length; i++) {
    if (hashState(sim) === targetHash) {
      const b = w[i].b;
      if (!sim.alive[b]) return null;
      let tx = sim.x[b];
      let ty = sim.y[b];
      let j = i;
      while (j < w.length && w[j].b === b && sim.alive[b]) {
        applyMove(sim, b, w[j].dx, w[j].dy);
        tx = sim.x[b];
        ty = sim.y[b];
        const prevExits = sim.exits;
        settle(sim);
        if (sim.exits > prevExits || !sim.alive[b]) {
          return { b, toX: tx, toY: ty, exits: true, fromWitness: true };
        }
        j++;
      }
      if (tx !== s.x[b] || ty !== s.y[b]) {
        return { b, toX: tx, toY: ty, exits: false, fromWitness: true };
      }
    }
    if (sim.alive[w[i].b]) {
      applyMove(sim, w[i].b, w[i].dx, w[i].dy);
      settle(sim);
    }
  }
  return null;
}

/**
 * The solver treats a piece as exited as soon as it has a clear straight line to its gate, but in the real game
 * it must be flush against the border and pulled out. From a position with a clear line, slide the piece along
 * each direction until it is flush against the border of an open matching gate.
 */
function flushTarget(s: State, b: number, fromX: number, fromY: number): { x: number; y: number } | null {
  const probe = cloneState(s);
  const cells = getBlockCells(probe, b);
  for (let dir = 0; dir < 4; dir++) {
    applyMove(probe, b, fromX - probe.x[b], fromY - probe.y[b]);
    let guard = 0;
    while (
      guard++ < 64 &&
      fits(probe.lv, probe.occ, cells, probe.x[b] + DX[dir], probe.y[b] + DY[dir], b)
    ) {
      applyMove(probe, b, DX[dir], DY[dir]);
    }
    if (canExitAtBorder(probe, b) >= 0) return { x: probe.x[b], y: probe.y[b] };
  }
  return null;
}

/**
 * Finds a helpful next macro-move from the current runtime state for the Hint power.
 * `avoid` holds hashes of positions the player already went through in this attempt, so the hint never sends
 * them back to a previous position (no loops). With `noFallback`, it returns null when the search finds no
 * progress, instead of suggesting an arbitrary legal move.
 */
export function findHint(
  s: State,
  nodeBudget = 700,
  avoid?: Set<number>,
  noFallback = false
): HintSuggestion | null {
  if (s.nAlive === 0) return null;

  // 1) A piece already flush against its open gate only needs to be pulled out.
  for (let b = 0; b < s.alive.length; b++) {
    if (!s.alive[b]) continue;
    const gi = canExitAtBorder(s, b);
    if (gi >= 0) {
      const side = s.lv.gates[gi].side;
      return { b, toX: s.x[b] + DX[side], toY: s.y[b] + DY[side], exits: true };
    }
  }

  // 2) A piece with a clear line to its gate: send it straight to the border, flush with the gate.
  for (let b = 0; b < s.alive.length; b++) {
    if (!s.alive[b] || getBlockIce(s, b) > s.exits) continue;
    const r = reachFrom(s, b);
    if (r.exitPos.length > 0) {
      const k = r.exitPos[0];
      const flush = flushTarget(s, b, (k & 255) - 64, (k >> 8) - 64);
      if (flush) return { b, toX: flush.x, toY: flush.y, exits: true };
      const path = pathTo(r.parent, k);
      const dest = path[path.length - 1];
      if (dest) return { b, toX: dest[0], toY: dest[1], exits: true };
    }
  }

  const witnessDirect = hintFromWitness(s);
  if (witnessDirect && witnessDirect.exits) return witnessDirect;

  type SearchNode = { s: State; m: number; first: HintSuggestion };
  const root = cloneState(s);
  const open: SearchNode[] = [];
  const seen = new Set<number>(avoid ?? []);
  seen.add(hashState(root));

  for (let b = 0; b < root.alive.length; b++) {
    if (!root.alive[b] || getBlockIce(root, b) > root.exits) continue;
    const r = reachFrom(root, b);
    for (const k of r.parent.keys()) {
      if (k === r.startK) continue;
      const p = pathTo(r.parent, k);
      const dest = p[p.length - 1];
      const c = cloneState(root);
      for (const mv of pathToMoves(b, p)) applyMove(c, mv.b, mv.dx, mv.dy);
      settle(c);
      const hh = hashState(c);
      if (seen.has(hh)) continue;
      seen.add(hh);
      const first: HintSuggestion = {
        b,
        toX: dest[0],
        toY: dest[1],
        exits: c.exits > root.exits,
      };
      const extra = closure(c);
      if (c.nAlive === 0 || extra > 0) return first;
      open.push({ s: c, m: 1, first });
    }
  }

  let nodes = 0;
  while (open.length && nodes < nodeBudget) {
    open.sort((a, b) => a.s.nAlive * 3 + a.m * 0.2 - (b.s.nAlive * 3 + b.m * 0.2));
    const cur = open.shift()!;
    nodes++;
    if (cur.s.nAlive === 0) return cur.first;
    for (let b = 0; b < cur.s.alive.length; b++) {
      if (!cur.s.alive[b] || getBlockIce(cur.s, b) > cur.s.exits) continue;
      const r = reachFrom(cur.s, b);
      for (const k of r.parent.keys()) {
        if (k === r.startK) continue;
        const c = cloneState(cur.s);
        const p = pathTo(r.parent, k);
        for (const mv of pathToMoves(b, p)) applyMove(c, mv.b, mv.dx, mv.dy);
        settle(c);
        const hh = hashState(c);
        if (seen.has(hh)) continue;
        seen.add(hh);
        const extra = closure(c);
        if (c.nAlive === 0 || extra > 0) return cur.first;
        open.push({ s: c, m: cur.m + 1, first: cur.first });
      }
    }
  }

  if (witnessDirect) return witnessDirect;
  if (noFallback) return null;

  // Last resort: any legal move, preferring one that does not go back to a position already visited.
  let firstAny: HintSuggestion | null = null;
  for (let b = 0; b < s.alive.length; b++) {
    if (!s.alive[b] || getBlockIce(s, b) > s.exits) continue;
    const r = reachFrom(s, b);
    for (const k of r.parent.keys()) {
      if (k === r.startK) continue;
      const p = pathTo(r.parent, k);
      const dest = p[p.length - 1];
      const cand: HintSuggestion = { b, toX: dest[0], toY: dest[1], exits: false };
      if (!firstAny) firstAny = cand;
      const c = cloneState(s);
      for (const mv of pathToMoves(b, p)) applyMove(c, mv.b, mv.dx, mv.dy);
      if (!avoid || !avoid.has(hashState(c))) return cand;
    }
  }
  return firstAny;
}
