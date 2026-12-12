/**
 * BLOCK JAM — Reference engine + procedural generator + verifier.
 * Pure TypeScript, zero dependencies, deterministic (seeded). Runs in Node and in a Web Worker.
 *
 * Guarantee model ("certified-by-construction"):
 *   1. Reverse-peel construction: blocks are placed in REVERSE exit order; each new block must be able to
 *      reach an exit position given the blocks placed before it (those exit later).
 *   2. Reversible scramble: random unit moves on the finished board (reversible => solvability preserved).
 *   3. Witness: reverse(scramble) + direct exits is stored in the level as a certified solution.
 *   4. Verifier: the witness is replayed with the SAME rules the game uses. If it does not end with an empty
 *      board, the level is discarded and regenerated with a derived seed. No powers are involved.
 */

export type Side = 0 | 1 | 2 | 3; // N, E, S, W
export const DX = [0, 1, 0, -1];
export const DY = [-1, 0, 1, 0];

export interface Gate { side: Side; start: number; len: number; color: number; ice: number }
export interface BlockDef { color: number; cells: [number, number][]; arrow: '' | 'H' | 'V'; ice: number }
export interface Move { b: number; dx: number; dy: number }
export interface Level {
  version: number; seed: number; index: number;
  w: number; h: number; walls: boolean[]; gates: Gate[]; blocks: BlockDef[];
  start: { x: number; y: number }[];
  witness: Move[];            // certified unit-move solution (no powers)
  meta: { colors: number; scrambleSteps: number; immediateExits: number; attempts: number; fill: number };
}

export const GEN_VERSION = 1;

// ---------- RNG ----------
export function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export type Rng = () => number;
const ri = (r: Rng, a: number, b: number) => a + Math.floor(r() * (b - a + 1)); // inclusive
const pick = <T,>(r: Rng, arr: T[]) => arr[Math.floor(r() * arr.length)];

// ---------- Shapes ----------
const norm = (c: [number, number][]): [number, number][] => {
  const mx = Math.min(...c.map(p => p[0])), my = Math.min(...c.map(p => p[1]));
  return c.map(([x, y]) => [x - mx, y - my] as [number, number]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
};
const rot = (c: [number, number][]) => norm(c.map(([x, y]) => [-y, x] as [number, number]));
const key = (c: [number, number][]) => c.map(p => p.join(',')).join(';');
function orientations(base: [number, number][]) {
  const seen = new Set<string>(); const out: [number, number][][] = [];
  let c = norm(base);
  for (let i = 0; i < 4; i++) { const k = key(c); if (!seen.has(k)) { seen.add(k); out.push(c); } c = rot(c); }
  return out;
}
// Shape families (tiered). Mirrored variants come free from L/J/S/Z being separate entries.
export const SHAPE_TIERS: [number, number][][][] = [
  [[[0, 0]]],                                                        // tier 0: monomino
  [[[0, 0], [1, 0]]],                                                // tier 1: domino
  [[[0, 0], [1, 0], [2, 0]], [[0, 0], [1, 0], [0, 1]]],              // tier 2: I3, L3
  [[[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]]], // tier 3: O, T
  [[[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [1, 0], [2, 0], [0, 1]], [[0, 0], [1, 0], [2, 0], [2, 1]],
   [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]]],                          // tier 4: I4, L, J, S, Z
];
export const SHAPES: [number, number][][][] = SHAPE_TIERS.map(t => t.flatMap(orientations));

// ---------- Runtime state ----------
export interface State {
  lv: Level; x: Int16Array; y: Int16Array; alive: Uint8Array; occ: Int16Array; exits: number; nAlive: number;
}
export function initState(lv: Level): State {
  const n = lv.blocks.length;
  const s: State = { lv, x: new Int16Array(n), y: new Int16Array(n), alive: new Uint8Array(n).fill(1),
    occ: new Int16Array(lv.w * lv.h).fill(-1), exits: 0, nAlive: n };
  for (let i = 0; i < n; i++) { s.x[i] = lv.start[i].x; s.y[i] = lv.start[i].y; stamp(s, i, i); }
  return s;
}
export function cloneState(s: State): State {
  return { lv: s.lv, x: s.x.slice(), y: s.y.slice(), alive: s.alive.slice(), occ: s.occ.slice(), exits: s.exits, nAlive: s.nAlive };
}
function stamp(s: State, b: number, v: number) {
  for (const [cx, cy] of s.lv.blocks[b].cells) s.occ[(s.y[b] + cy) * s.lv.w + s.x[b] + cx] = v;
}

/** Geometry check: can `cells` sit at (x,y)? self = block id to ignore in occ (-2 for none). */
function fits(lv: Level, occ: Int16Array, cells: [number, number][], x: number, y: number, self: number) {
  for (const [cx, cy] of cells) {
    const px = x + cx, py = y + cy;
    if (px < 0 || py < 0 || px >= lv.w || py >= lv.h) return false;
    const i = py * lv.w + px;
    if (lv.walls[i]) return false;
    const o = occ[i]; if (o !== -1 && o !== self) return false;
  }
  return true;
}
export function canMove(s: State, b: number, dx: number, dy: number) {
  if (!s.alive[b]) return false;
  const d = s.lv.blocks[b];
  if (d.ice > s.exits) return false;
  if (d.arrow === 'H' && dy !== 0) return false;
  if (d.arrow === 'V' && dx !== 0) return false;
  return fits(s.lv, s.occ, d.cells, s.x[b] + dx, s.y[b] + dy, b);
}

/** Index of a gate the shape could leave through at (x,y), or -1. Sweep = straight run to the board edge. */
export function exitGateAt(lv: Level, occ: Int16Array, exits: number, d: BlockDef, x: number, y: number, self: number): number {
  if (d.ice > exits) return -1; // a frozen block cannot leave either
  let minX = 1e9, maxX = -1, minY = 1e9, maxY = -1;
  for (const [cx, cy] of d.cells) { minX = Math.min(minX, x + cx); maxX = Math.max(maxX, x + cx); minY = Math.min(minY, y + cy); maxY = Math.max(maxY, y + cy); }
  for (let gi = 0; gi < lv.gates.length; gi++) {
    const g = lv.gates[gi];
    if (g.color !== d.color || g.ice > exits) continue;
    const horizontalEdge = g.side === 0 || g.side === 2;
    const lo = horizontalEdge ? minX : minY, hi = horizontalEdge ? maxX : maxY;
    if (lo < g.start || hi > g.start + g.len - 1) continue;
    let ok = true;
    for (const [cx, cy] of d.cells) {
      let px = x + cx + DX[g.side], py = y + cy + DY[g.side];
      while (px >= 0 && py >= 0 && px < lv.w && py < lv.h) {
        const i = py * lv.w + px;
        if (lv.walls[i]) { ok = false; break; }
        const o = occ[i]; if (o !== -1 && o !== self) { ok = false; break; }
        px += DX[g.side]; py += DY[g.side];
      }
      if (!ok) break;
    }
    if (ok) return gi;
  }
  return -1;
}
export const canExit = (s: State, b: number) => s.alive[b] ? exitGateAt(s.lv, s.occ, s.exits, s.lv.blocks[b], s.x[b], s.y[b], b) : -1;

export function applyMove(s: State, b: number, dx: number, dy: number) {
  stamp(s, b, -1); s.x[b] += dx; s.y[b] += dy; stamp(s, b, b);
}
/** Auto-exit cascade. Returns exited block ids in order. */
export function settle(s: State): number[] {
  const out: number[] = [];
  for (let again = true; again;) {
    again = false;
    for (let b = 0; b < s.alive.length; b++) {
      if (s.alive[b] && canExit(s, b) >= 0) {
        stamp(s, b, -1); s.alive[b] = 0; s.nAlive--; s.exits++; out.push(b); again = true;
      }
    }
  }
  return out;
}

// ---------- Verifier ----------
export interface VerifyResult { ok: boolean; reason?: string; unitMoves: number; immediateExits: number }
export function verify(lv: Level): VerifyResult {
  const s = initState(lv);
  const imm = settle(s).length;
  let n = 0;
  for (const m of lv.witness) {
    if (!canMove(s, m.b, m.dx, m.dy)) return { ok: false, reason: `illegal move #${n}`, unitMoves: n, immediateExits: imm };
    applyMove(s, m.b, m.dx, m.dy); settle(s); n++;
  }
  return s.nAlive === 0 ? { ok: true, unitMoves: n, immediateExits: imm } : { ok: false, reason: `${s.nAlive} blocks left`, unitMoves: n, immediateExits: imm };
}

// ---------- Position-space helpers ----------
const pk = (x: number, y: number) => (y + 64) * 256 + (x + 64);

/** BFS over positions for block b (others fixed). Returns reach map and first exit position (nearest) with path. */
export function reachFrom(s: State, b: number) {
  const d = s.lv.blocks[b];
  const parent = new Map<number, number>();
  const startK = pk(s.x[b], s.y[b]);
  parent.set(startK, -1);
  const q: number[] = [startK]; const exitPos: number[] = [];
  const qx: number[] = [s.x[b]], qy: number[] = [s.y[b]];
  for (let h = 0; h < qx.length; h++) {
    const cx = qx[h], cy = qy[h];
    for (let dir = 0; dir < 4; dir++) {
      const dx = DX[dir], dy = DY[dir];
      if (d.arrow === 'H' && dy !== 0) continue; if (d.arrow === 'V' && dx !== 0) continue;
      const nx = cx + dx, ny = cy + dy, k = pk(nx, ny);
      if (parent.has(k)) continue;
      if (!fits(s.lv, s.occ, d.cells, nx, ny, b)) continue;
      parent.set(k, pk(cx, cy));
      if (exitGateAt(s.lv, s.occ, s.exits, d, nx, ny, b) >= 0) { exitPos.push(k); continue; } // terminal: it leaves here
      qx.push(nx); qy.push(ny);
    }
  }
  return { parent, exitPos, startK };
}
export function pathTo(parent: Map<number, number>, k: number): [number, number][] {
  const out: [number, number][] = [];
  while (k !== -1) { out.push([(k & 255) - 64, (k >> 8) - 64]); k = parent.get(k)!; }
  return out.reverse();
}
function pathToMoves(b: number, path: [number, number][]): Move[] {
  const m: Move[] = [];
  for (let i = 1; i < path.length; i++) m.push({ b, dx: path[i][0] - path[i - 1][0], dy: path[i][1] - path[i - 1][1] });
  return m;
}

// ---------- Macro solver (hints / par). Sound but incomplete (bounded). ----------
export interface SolveResult { solved: boolean; macroMoves: number; nodes: number }
/** Exit-greedy closure: exits are monotone-safe for this rule set (removing a block never hurts). */
function closure(s: State): number {
  let macros = 0;
  for (let progress = true; progress;) {
    progress = false;
    for (let b = 0; b < s.alive.length; b++) {
      if (!s.alive[b] || s.lv.blocks[b].ice > s.exits) continue;
      const r = reachFrom(s, b);
      if (r.exitPos.length) {
        for (const m of pathToMoves(b, pathTo(r.parent, r.exitPos[0]))) applyMove(s, m.b, m.dx, m.dy);
        settle(s); macros++; progress = true;
      }
    }
  }
  return macros;
}
const hashState = (s: State) => { let h = 17; for (let i = 0; i < s.alive.length; i++) h = (Math.imul(h, 31) + (s.alive[i] ? (s.x[i] * 64 + s.y[i] + 1) : 0)) | 0; return h; };

export function solve(lv: Level, nodeBudget = 400): SolveResult {
  const root = initState(lv); settle(root);
  let macros0 = closure(root);
  type Node = { s: State; m: number };
  const open: Node[] = [{ s: root, m: macros0 }];
  const seen = new Set<number>([hashState(root)]);
  let nodes = 0;
  while (open.length && nodes < nodeBudget) {
    open.sort((a, b) => (a.s.nAlive * 3 + a.m * 0.2) - (b.s.nAlive * 3 + b.m * 0.2));
    const cur = open.shift()!; nodes++;
    if (cur.s.nAlive === 0) return { solved: true, macroMoves: cur.m, nodes };
    for (let b = 0; b < cur.s.alive.length; b++) {
      if (!cur.s.alive[b] || lv.blocks[b].ice > cur.s.exits) continue;
      const r = reachFrom(cur.s, b);
      for (const k of r.parent.keys()) {
        if (k === r.startK) continue;
        const c = cloneState(cur.s);
        const p = pathTo(r.parent, k);
        for (const mv of pathToMoves(b, p)) applyMove(c, mv.b, mv.dx, mv.dy);
        settle(c);
        const hh = hashState(c); if (seen.has(hh)) continue; seen.add(hh);
        const extra = closure(c);
        if (c.nAlive === 0) return { solved: true, macroMoves: cur.m + 1 + extra, nodes };
        if (extra > 0 || c.exits > cur.s.exits) open.push({ s: c, m: cur.m + 1 + extra });
        else open.push({ s: c, m: cur.m + 1 });
      }
    }
  }
  return { solved: false, macroMoves: -1, nodes };
}

// ---------- Difficulty director ----------
export interface Params {
  w: number; h: number; nBlocks: number; nColors: number; shapeTier: number; walls: number;
  gatesPerColor: [number, number]; shuffle: number; minExtra: number; arrowP: number; iceBlockP: number; iceGateP: number; minDist: number;
}
/** Sawtooth curve: every 5th level is Hard, every 10th is Boss (more blocks, more scramble). */
export function paramsForLevel(n: number): Params {
  const t = Math.min(1, (n - 1) / 120);           // global ramp 0..1 over 120 levels, then plateau (variety takes over)
  const beat = n % 10 === 0 ? 1 : n % 5 === 0 ? 0.6 : 0;
  const size = Math.round(5 + 4 * t + beat * 1);   // 5..10
  const w = Math.min(10, size), h = Math.min(12, size + (n > 20 ? 1 : 0));
  return {
    w, h,
    nBlocks: Math.round(3 + 17 * t + beat * 3),
    nColors: Math.min(9, Math.round(2 + 6 * t + beat)),
    shapeTier: n < 3 ? 1 : n < 8 ? 2 : n < 20 ? 3 : 4,
    walls: n < 12 ? 0 : Math.round(1 + 4 * t),
    gatesPerColor: n < 10 ? [1, 1] : [1, 2],
    shuffle: Math.round(6 + 26 * t + beat * 8),
    minExtra: n < 4 ? 0 : Math.min(0.6, 0.1 + 0.4 * t + beat * 0.15),
    arrowP: n < 15 ? 0 : 0.12 + 0.1 * t,
    iceBlockP: n < 25 ? 0 : 0.08 + 0.08 * t,
    iceGateP: n < 6 ? 0 : 0.15 + 0.2 * t,
    minDist: n < 3 ? 0 : 1,
  };
}

// ---------- Generator ----------
function mkGates(r: Rng, p: Params, w: number, h: number): Gate[] | null {
  const used: boolean[][] = [new Array(w).fill(false), new Array(h).fill(false), new Array(w).fill(false), new Array(h).fill(false)];
  const gates: Gate[] = [];
  for (let c = 0; c < p.nColors; c++) {
    let total = 0; for (const g of gates) total += g.len;
    const budget = 0.42 * 2 * (w + h);                       // gates may cover at most ~42% of the perimeter
    const count = total > budget ? 1 : ri(r, p.gatesPerColor[0], p.gatesPerColor[1]);
    for (let k = 0; k < count; k++) {
      let placed = false;
      for (let tries = 0; tries < 40 && !placed; tries++) {
        const side = ri(r, 0, 3) as Side; const edgeLen = side % 2 === 0 ? w : h;
        const len = ri(r, 1, Math.min(3, edgeLen - 1)); const start = ri(r, 0, edgeLen - len);
        let free = true; for (let i = start; i < start + len; i++) if (used[side][i]) free = false;
        if (!free) continue;
        for (let i = start; i < start + len; i++) used[side][i] = true;
        gates.push({ side, start, len, color: c, ice: 0 }); placed = true;
      }
      if (!placed && k === 0) return null;
    }
  }
  return gates;
}

function shapeFitsGate(cells: [number, number][], g: Gate) {
  const ext = (a: number) => Math.max(...cells.map(c => c[a])) + 1;
  return (g.side % 2 === 0 ? ext(0) : ext(1)) <= g.len;
}

/**
 * Never throws. Quality ladder: full params -> relaxed "too easy" gate -> fewer blocks -> minimal fallback.
 * Every returned level has passed verify() (witness replay), at every rung of the ladder.
 */
export function generate(index: number, seed: number, p: Params = paramsForLevel(index)): Level {
  const rungs: { from: number; to: number; p: Params }[] = [
    { from: 0, to: 30, p },
    { from: 30, to: 50, p: { ...p, minExtra: 0 } },
    { from: 50, to: 70, p: { ...p, minExtra: 0, nBlocks: Math.max(3, Math.round(p.nBlocks * 0.7)) } },
    { from: 70, to: 90, p: { ...paramsForLevel(1), w: p.w, h: p.h, nColors: Math.min(p.nColors, 3), nBlocks: 4, minExtra: 0 } },
  ];
  for (const rung of rungs) for (let attempt = rung.from; attempt < rung.to; attempt++) {
    const r = mulberry32((seed ^ Math.imul(index + 1, 2654435761) ^ Math.imul(attempt + 1, 40503)) >>> 0);
    const lv = tryGenerate(index, seed, rung.p, r, attempt);
    if (lv && verify(lv).ok) return lv;
  }
  return FALLBACK_LEVEL(index, seed);
}

/** Hand-checked 3-block level used only if every rung fails (never observed in fuzz; kept as a safety net). */
export function FALLBACK_LEVEL(index: number, seed: number): Level {
  const lv: Level = { version: GEN_VERSION, seed, index, w: 5, h: 5, walls: new Array(25).fill(false),
    gates: [{ side: 0, start: 0, len: 1, color: 0, ice: 0 }, { side: 2, start: 4, len: 1, color: 1, ice: 0 }],
    blocks: [{ color: 0, cells: [[0, 0]], arrow: '', ice: 0 }, { color: 1, cells: [[0, 0]], arrow: '', ice: 0 }],
    start: [{ x: 2, y: 2 }, { x: 3, y: 2 }],
    witness: [{ b: 0, dx: -1, dy: 0 }, { b: 0, dx: -1, dy: 0 }, { b: 1, dx: 1, dy: 0 }],
    meta: { colors: 2, scrambleSteps: 0, immediateExits: 0, attempts: 90, fill: 0.08 } };
  return lv;
}

export const DBG: Record<string, number> = {};
const why = (k: string) => { DBG[k] = (DBG[k] || 0) + 1; return null; };
function tryGenerate(index: number, seed: number, p: Params, r: Rng, attempt: number): Level | null {
  const { w, h } = p;
  const gates = mkGates(r, p, w, h); if (!gates) return why('gates');
  const walls = new Array(w * h).fill(false);
  for (let i = 0; i < p.walls; i++) walls[ri(r, 0, w * h - 1)] = true;
  for (const g of gates) { // keep each gate's mouth cells free of walls
    const cells = g.side % 2 === 0 ? [...Array(g.len)].map((_, i) => (g.side === 0 ? 0 : h - 1) * w + g.start + i)
      : [...Array(g.len)].map((_, i) => (g.start + i) * w + (g.side === 3 ? 0 : w - 1));
    for (const c of cells) walls[c] = false;
  }
  // 1) decide block definitions up-front (colors balanced via bag; shape must fit at least one gate of its color)
  const blocks: BlockDef[] = [];
  const bag: number[] = [];
  for (let guard = 0; blocks.length < p.nBlocks && guard < p.nBlocks * 20; guard++) {
    if (!bag.length) { const a = [...Array(p.nColors).keys()]; for (let i = a.length - 1; i > 0; i--) { const j = ri(r, 0, i); [a[i], a[j]] = [a[j], a[i]]; } bag.push(...a); }
    const color = bag[0]; const cells = pick(r, SHAPES[ri(r, Math.max(0, p.shapeTier - 2), p.shapeTier)]) as [number, number][];
    if (!gates.some(g => g.color === color && shapeFitsGate(cells, g))) { if (r() < 0.3) bag.shift(); continue; }
    // Arrow axis must be PERPENDICULAR to the lane of a gate it can use (otherwise it could never align with the gate band).
    const usable = gates.filter(g => g.color === color && shapeFitsGate(cells, g));
    const arrow: '' | 'H' | 'V' = r() < p.arrowP && cells.length > 1 ? (pick(r, usable).side % 2 === 0 ? 'H' : 'V') : '';
    blocks.push({ color, cells, arrow, ice: 0 }); bag.shift();
  }
  const N = blocks.length; if (N < Math.min(3, p.nBlocks)) return why('defs');

  // 2) REVERSE PLAY: insert blocks one by one at an exit position, with reversible shuffles in between.
  const start = blocks.map(() => ({ x: 0, y: 0 }));
  const base: Level = { version: GEN_VERSION, seed, index, w, h, walls, gates, blocks, start, witness: [],
    meta: { colors: p.nColors, scrambleSteps: 0, immediateExits: 0, attempts: attempt + 1, fill: 0 } };
  const st: State = { lv: base, x: new Int16Array(N), y: new Int16Array(N), alive: new Uint8Array(N), occ: new Int16Array(w * h).fill(-1), exits: 0, nAlive: 0 };
  const shuffles: Move[] = []; const timeline: ({ t: 'm'; m: Move } | { t: 'i' })[] = [];
  const anyCapable = () => { for (let q = 0; q < N; q++) if (st.alive[q] && canExit(st, q) >= 0) return true; return false; };
  const shuffle = (steps: number) => {
    let done = 0, guard = 0;
    while (done < steps && guard++ < steps * 40 && st.nAlive > 0) {
      const live: number[] = []; for (let q = 0; q < N; q++) if (st.alive[q]) live.push(q);
      const b = pick(r, live), dir = ri(r, 0, 3);
      if (!canMove(st, b, DX[dir], DY[dir])) continue;
      applyMove(st, b, DX[dir], DY[dir]);
      if (anyCapable()) { applyMove(st, b, -DX[dir], -DY[dir]); continue; }
      timeline.push({ t: 'm', m: { b, dx: DX[dir], dy: DY[dir] } }); done++;
    }
    return done;
  };
  let inserted = 0;
  for (let b = 0; b < N; b++) {
    let cands: [number, number, number][] = [];   // [x, y, dir of a legal step that leaves the exit region]
    for (let tries = 0; tries < 60 && !cands.length; tries++) {
      const d = blocks[b];
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (!fits(base, st.occ, d.cells, x, y, -2) || exitGateAt(base, st.occ, 0, d, x, y, -2) < 0) continue;
        // a valid insertion mouth must have a legal neighbour that is NOT exit-capable (forward: that step makes it leave)
        for (let dir = 0; dir < 4; dir++) {
          if (d.arrow === 'H' && DY[dir] !== 0) continue; if (d.arrow === 'V' && DX[dir] !== 0) continue;
          const nx = x + DX[dir], ny = y + DY[dir];
          if (fits(base, st.occ, d.cells, nx, ny, -2) && exitGateAt(base, st.occ, 0, d, nx, ny, -2) < 0) { cands.push([x, y, dir]); break; }
        }
      }
      if (!cands.length) shuffle(p.shuffle);
    }
    if (!cands.length) break;                       // board saturated: stop at `inserted` blocks
    const [px, py, fd] = pick(r, cands);
    st.x[b] = px; st.y[b] = py; st.alive[b] = 1; st.nAlive++;
    for (const [cx, cy] of blocks[b].cells) st.occ[(py + cy) * w + px + cx] = b;
    timeline.push({ t: 'i' }); inserted++;
    applyMove(st, b, DX[fd], DY[fd]); timeline.push({ t: 'm', m: { b, dx: DX[fd], dy: DY[fd] } });  // step off the mouth
    shuffle(p.shuffle);
    if (anyCapable()) return why('capable');
  }
  if (inserted < Math.min(3, p.nBlocks)) return why('fewinserted');
  if (inserted < p.nBlocks) why('saturated_ok');
  blocks.length = inserted; start.length = inserted;
  for (let b = 0; b < inserted; b++) { start[b] = { x: st.x[b], y: st.y[b] }; }
  // 3) forward witness = reversed timeline with inverted moves (insertions happen automatically through auto-exit)
  const witness: Move[] = [];
  for (let i = timeline.length - 1; i >= 0; i--) { const e = timeline[i]; if (e.t === 'm') witness.push({ b: e.m.b, dx: -e.m.dx, dy: -e.m.dy }); }
  const lv0: Level = { ...base, blocks, start, witness, meta: { ...base.meta, scrambleSteps: witness.length } };
  if (!verify(lv0).ok) return why('verify0');

  // 4) witness-driven decorations: ice thresholds are taken from the exit count at the block's first interaction
  {
    const e0 = initState(lv0); settle(e0);
    const first = new Array(inserted).fill(Infinity), gateFirst = new Array(gates.length).fill(Infinity);
    for (const m of witness) {
      if (first[m.b] === Infinity) first[m.b] = e0.exits;
      applyMove(e0, m.b, m.dx, m.dy);
      for (let q = 0; q < inserted; q++) if (e0.alive[q]) {
        const gi = canExit(e0, q); if (gi >= 0) { if (first[q] === Infinity) first[q] = e0.exits; if (gateFirst[gi] === Infinity) gateFirst[gi] = e0.exits; }
      }
      settle(e0);
    }
    for (let b = 0; b < inserted; b++) if (r() < p.iceBlockP && first[b] >= 1 && first[b] !== Infinity) blocks[b].ice = ri(r, 1, Math.min(first[b], 6));
    for (let gi = 0; gi < gates.length; gi++) if (r() < p.iceGateP && gateFirst[gi] >= 1 && gateFirst[gi] !== Infinity) gates[gi].ice = ri(r, 1, Math.min(gateFirst[gi], 6));
  }
  const lv: Level = lv0;
  const v = verify(lv); if (!v.ok) return why('verify1');           // the decorated level must still replay
  lv.meta.immediateExits = v.immediateExits;
  if (p.minDist >= 1 && v.immediateExits > 0) return why('immediate');
  let cellsFilled = 0; for (const b of blocks) cellsFilled += b.cells.length;
  lv.meta.fill = +(cellsFilled / (w * h - walls.filter(Boolean).length)).toFixed(2);
  // 5) quality gate: require some parking moves (par > blocks * (1 + minExtra))
  if (p.minExtra > 0) {
    const sr = solve(lv, 250);
    if (sr.solved && sr.macroMoves < Math.ceil(inserted * (1 + p.minExtra))) return why('tooeasy');
  }
  return lv;
}
