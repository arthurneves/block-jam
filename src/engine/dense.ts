import { buildLayoutWalls } from './layouts';
import { mulberry32, pick, ri, type Rng } from './rng';
import { applyMove, canExit, canMove, initState, settle, stamp } from './rules';
import { SHAPES } from './shapes';
import { countFreeExits } from './solver';
import { DX, DY, type BlockDef, type Gate, type Level, type Move, type Params, type Side, type State } from './types';
import { verify } from './verify';

type Cells = [number, number][];
interface PBlock {
  cells: Cells;
  x: number;
  y: number;
  color: number;
}
interface Node {
  x: Int16Array;
  y: Int16Array;
  alive: Uint8Array;
  parent: number;
  mv: Move | null;
  depth: number;
}
interface SearchResult {
  solved: boolean;
  witness?: Move[];
  noProgress?: boolean;
  budgetOut?: boolean;
  exhausted?: boolean;
  bestMoves?: Move[];
  residual?: number[];
}
interface Budget {
  left: number;
}
type DenseResult = { lv: Level; removed: number } | { fail: string };

const extents = (cells: Cells): [number, number] => {
  let mx = 0;
  let my = 0;
  for (const [cx, cy] of cells) {
    if (cx > mx) mx = cx;
    if (cy > my) my = cy;
  }
  return [mx + 1, my + 1];
};

/** Packs shapes tightly (contact-scored) until the fill target AND the minimum block count are reached. */
function placeBlocks(r: Rng, p: Params, w: number, h: number, walls: boolean[], fill: number) {
  const occ = new Int16Array(w * h).fill(-1);
  let freeCells = 0;
  for (const wl of walls) if (!wl) freeCells++;
  const target = Math.round(freeCells * fill);
  const maxBlocks = p.maxBlocks ?? 40;
  const minBlocks = p.minBlocks ?? 0;
  const blocks: PBlock[] = [];
  let placed = 0;
  let fails = 0;
  const isBlocked = (x: number, y: number): boolean =>
    x < 0 || y < 0 || x >= w || y >= h || walls[y * w + x] || occ[y * w + x] !== -1;
  for (
    let guard = 0;
    guard < 1200 && (placed < target || blocks.length < minBlocks) && placed < freeCells * 0.8 && blocks.length < maxBlocks;
    guard++
  ) {
    const need = blocks.length < minBlocks;
    const remaining = need ? Math.max(2, target - placed) : target - placed;
    let tier: number;
    if (fails > 60 || remaining <= 1) tier = ri(r, 0, 1);
    else {
      const wts = [0.07, 0.22, 0.33, 0.22, 0.16].slice(0, p.shapeTier + 1);
      if (remaining < 4 || need) {
        if (wts.length > 3) wts[3] = 0;
        if (wts.length > 4) wts[4] = 0;
      }
      let tot = 0;
      for (const v of wts) tot += v;
      let u = r() * tot;
      tier = 0;
      for (let k = 0; k < wts.length; k++) {
        u -= wts[k];
        if (u <= 0) {
          tier = k;
          break;
        }
      }
    }
    const cells = pick(r, SHAPES[tier]) as Cells;
    if (cells.length > remaining + 2 && fails < 60) {
      fails++;
      continue;
    }
    const [ew, eh] = extents(cells);
    let best: { x: number; y: number } | null = null;
    let bestScore = -1;
    for (let k = 0; k < 16; k++) {
      const x = ri(r, 0, w - ew);
      const y = ri(r, 0, h - eh);
      let ok = true;
      for (const [cx, cy] of cells) {
        if (isBlocked(x + cx, y + cy)) {
          ok = false;
          break;
        }
      }
      if (!ok) continue;
      let contact = 0;
      for (const [cx, cy] of cells) {
        for (let d = 0; d < 4; d++) {
          const nx = x + cx + DX[d];
          const ny = y + cy + DY[d];
          if (cells.some(([a, b]) => x + a === nx && y + b === ny)) continue;
          if (isBlocked(nx, ny)) contact++;
        }
      }
      const sc = contact + r() * 1.2;
      if (sc > bestScore) {
        bestScore = sc;
        best = { x, y };
      }
    }
    if (!best) {
      fails++;
      continue;
    }
    const id = blocks.length;
    for (const [cx, cy] of cells) occ[(best.y + cy) * w + best.x + cx] = id;
    blocks.push({ cells, x: best.x, y: best.y, color: -1 });
    placed += cells.length;
  }
  return { blocks, occ, freeCells };
}

function assignColors(r: Rng, blocks: PBlock[], nColors: number): number {
  const nc = Math.max(1, Math.min(nColors, blocks.length));
  const order = blocks.map((_, i) => i);
  for (let i = order.length - 1; i > 0; i--) {
    const j = ri(r, 0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  const perm = [...Array(nc).keys()];
  for (let i = perm.length - 1; i > 0; i--) {
    const j = ri(r, 0, i);
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  order.forEach((idx, c) => {
    blocks[idx].color = perm[c % nc];
  });
  return nc;
}

const mouthXY = (side: number, i: number, w: number, h: number): [number, number] =>
  side % 2 === 0 ? [i, side === 0 ? 0 : h - 1] : [side === 3 ? 0 : w - 1, i];

/** One gate per color, created AFTER blocks exist so no color ever has a gate without pieces. */
function placeGates(r: Rng, w: number, h: number, walls: boolean[], blocks: PBlock[], occ: Int16Array, nc: number): Gate[] | null {
  const used: boolean[][] = [new Array(w).fill(false), new Array(h).fill(false), new Array(w).fill(false), new Array(h).fill(false)];
  const gates: Gate[] = [];
  const maxLenCap = w >= 9 || h >= 9 ? 4 : 3;
  const sizeOf = (c: number): number => blocks.filter((b) => b.color === c).reduce((s, b) => s + b.cells.length, 0);
  const colorOrder = [...Array(nc).keys()].sort((a, b) => sizeOf(b) - sizeOf(a));
  for (const c of colorOrder) {
    const mine = blocks.filter((b) => b.color === c);
    let needX = 1;
    let needY = 1;
    let sx = 0;
    let sy = 0;
    let cnt = 0;
    for (const b of mine) {
      const [ew, eh] = extents(b.cells);
      if (ew > needX) needX = ew;
      if (eh > needY) needY = eh;
      for (const [a, bb] of b.cells) {
        sx += b.x + a;
        sy += b.y + bb;
        cnt++;
      }
    }
    const cx = sx / cnt;
    const cy = sy / cnt;
    let best: { side: Side; start: number; len: number } | null = null;
    let bestScore = -1e9;
    for (let side = 0; side < 4; side++) {
      const edgeLen = side % 2 === 0 ? w : h;
      const len = side % 2 === 0 ? needX : needY;
      if (len > maxLenCap || len > edgeLen - 1) continue;
      for (let start = 0; start + len <= edgeLen; start++) {
        let ok = true;
        for (let i = start; i < start + len; i++) {
          const [x0, y0] = mouthXY(side, i, w, h);
          if (used[side][i] || walls[y0 * w + x0]) {
            ok = false;
            break;
          }
        }
        if (!ok) continue;
        const [ax, ay] = mouthXY(side, start + (len - 1) / 2, w, h);
        const dist = Math.abs(ax - cx) + Math.abs(ay - cy);
        let lane = 0;
        for (let i = start; i < start + len; i++) {
          let [px, py] = mouthXY(side, i, w, h);
          while (px >= 0 && py >= 0 && px < w && py < h) {
            const o = occ[py * w + px];
            if (o >= 0 && blocks[o].color !== c) lane++;
            px -= DX[side];
            py -= DY[side];
          }
        }
        const sc = dist + lane * 0.7 + r() * 2.5;
        if (sc > bestScore) {
          bestScore = sc;
          best = { side: side as Side, start, len };
        }
      }
    }
    if (!best) return null;
    for (let i = best.start; i < best.start + best.len; i++) used[best.side][i] = true;
    gates.push({ side: best.side, start: best.start, len: best.len, color: c, ice: 0 });
  }
  gates.sort((a, b) => a.color - b.color);
  return gates;
}

/** Arrow only when the block already sits inside its gate lane (arrow blocks cannot change lane). */
function assignArrows(r: Rng, p: Params, blocks: PBlock[], gates: Gate[]): ('' | 'H' | 'V')[] {
  return blocks.map((b) => {
    if (b.cells.length < 2 || r() >= p.arrowP) return '';
    const g = gates.find((q) => q.color === b.color);
    if (!g) return '';
    const [ew, eh] = extents(b.cells);
    const vertical = g.side % 2 === 0;
    const lo = vertical ? b.x : b.y;
    const hi = vertical ? b.x + ew - 1 : b.y + eh - 1;
    return lo >= g.start && hi <= g.start + g.len - 1 ? (vertical ? 'V' : 'H') : '';
  });
}

class Heap {
  private a: [number, number][] = [];
  get size(): number {
    return this.a.length;
  }
  push(p: number, id: number): void {
    const a = this.a;
    a.push([p, id]);
    let i = a.length - 1;
    while (i > 0) {
      const q = (i - 1) >> 1;
      if (a[q][0] <= a[i][0]) break;
      [a[q], a[i]] = [a[i], a[q]];
      i = q;
    }
  }
  pop(): [number, number] {
    const a = this.a;
    const top = a[0];
    const last = a.pop() as [number, number];
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const rr = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (rr < a.length && a[rr][0] < a[m][0]) m = rr;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

const keyOf = (x: Int16Array, y: Int16Array, alive: Uint8Array): string => {
  let k = '';
  for (let i = 0; i < alive.length; i++) k += String.fromCharCode(alive[i] ? x[i] * 32 + y[i] + 1 : 0);
  return k;
};

function loadState(s: State, node: Node): void {
  s.x.set(node.x);
  s.y.set(node.y);
  s.alive.set(node.alive);
  s.occ.fill(-1);
  let na = 0;
  for (let b = 0; b < node.alive.length; b++) {
    if (node.alive[b]) {
      na++;
      stamp(s, b, b);
    }
  }
  s.nAlive = na;
  s.exits = node.alive.length - na;
}

/** Visits every legal unit move of `node`; the callback sees the board AFTER the move (and its auto-exits). */
function expandNode(scratch: State, node: Node, n: number, cb: (b: number, d: number, exited: boolean) => boolean): void {
  loadState(scratch, node);
  for (let b = 0; b < n; b++) {
    if (!node.alive[b]) continue;
    for (let d = 0; d < 4; d++) {
      if (!canMove(scratch, b, DX[d], DY[d])) continue;
      applyMove(scratch, b, DX[d], DY[d]);
      const exited = settle(scratch).length > 0;
      const stop = cb(b, d, exited);
      if (exited) loadState(scratch, node);
      else applyMove(scratch, b, -DX[d], -DY[d]);
      if (stop) return;
    }
  }
}

/**
 * Greedy best-first search over unit moves (auto-exit after each move). Either finds a full solution (the witness)
 * or returns the deepest partial progress, which the repair loop uses to drop the blocks that stay stuck.
 */
function searchLevel(lv: Level, witnessCap: number, budget: Budget): SearchResult {
  const n = lv.blocks.length;
  const ext = lv.blocks.map((b) => extents(b.cells as Cells));
  const gateOf: Gate[] = [];
  for (const g of lv.gates) gateOf[g.color] = g;
  const hf = (x: Int16Array, y: Int16Array, alive: Uint8Array): number => {
    let sum = 0;
    for (let b = 0; b < n; b++) {
      if (!alive[b]) continue;
      const g = gateOf[lv.blocks[b].color];
      const [ew, eh] = ext[b];
      let mis: number;
      let depth: number;
      if (g.side % 2 === 0) {
        mis = Math.max(0, g.start - x[b], x[b] + ew - 1 - (g.start + g.len - 1));
        depth = g.side === 0 ? y[b] : lv.h - 1 - (y[b] + eh - 1);
      } else {
        mis = Math.max(0, g.start - y[b], y[b] + eh - 1 - (g.start + g.len - 1));
        depth = g.side === 1 ? lv.w - 1 - (x[b] + ew - 1) : x[b];
      }
      sum += mis + depth + 6;
    }
    return sum;
  };
  const root0 = initState(lv);
  settle(root0);
  const rootNode: Node = { x: Int16Array.from(root0.x), y: Int16Array.from(root0.y), alive: Uint8Array.from(root0.alive), parent: -1, mv: null, depth: 0 };
  const scratch = initState(lv);
  const cap = Math.min(witnessCap, budget.left);
  const nodes: Node[] = [rootNode];
  const seen = new Set<string>([keyOf(rootNode.x, rootNode.y, rootNode.alive)]);
  const heap = new Heap();
  heap.push(hf(rootNode.x, rootNode.y, rootNode.alive), 0);
  let expanded = 0;
  let bestId = 0;
  let bestNA = root0.nAlive;
  let foundId = -1;
  while (heap.size > 0 && foundId < 0 && expanded < cap) {
    const id = heap.pop()[1];
    const node = nodes[id];
    expanded++;
    expandNode(scratch, node, n, (b, d) => {
      const k = keyOf(scratch.x, scratch.y, scratch.alive);
      if (seen.has(k)) return false;
      seen.add(k);
      const child: Node = {
        x: Int16Array.from(scratch.x),
        y: Int16Array.from(scratch.y),
        alive: Uint8Array.from(scratch.alive),
        parent: id,
        mv: { b, dx: DX[d], dy: DY[d] },
        depth: node.depth + 1,
      };
      nodes.push(child);
      const cid = nodes.length - 1;
      if (scratch.nAlive < bestNA) {
        bestNA = scratch.nAlive;
        bestId = cid;
      }
      if (scratch.nAlive === 0) {
        foundId = cid;
        return true;
      }
      heap.push(hf(scratch.x, scratch.y, scratch.alive) + child.depth * 0.12, cid);
      return false;
    });
  }
  budget.left -= expanded;
  const pathOf = (id: number): Move[] => {
    const mv: Move[] = [];
    let q = id;
    while (q > 0) {
      mv.push(nodes[q].mv as Move);
      q = nodes[q].parent;
    }
    return mv.reverse();
  };
  if (foundId >= 0) return { solved: true, witness: pathOf(foundId) };
  const exhausted = heap.size === 0;
  if (exhausted && bestNA === root0.nAlive) return { solved: false, noProgress: true };
  if (expanded >= cap && budget.left <= 0) return { solved: false, budgetOut: true };
  const bn = nodes[bestId];
  const residual: number[] = [];
  for (let b = 0; b < n; b++) if (bn.alive[b]) residual.push(b);
  return { solved: false, exhausted, bestMoves: pathOf(bestId), residual };
}

/** Verified lower bound on the unit moves before ANY block can exit (capped BFS). Informational only. */
function firstExitLB(lv: Level, cap: number): number {
  const n = lv.blocks.length;
  const root0 = initState(lv);
  settle(root0);
  if (root0.exits > 0) return 0;
  const scratch = initState(lv);
  const nodes: Node[] = [{ x: Int16Array.from(root0.x), y: Int16Array.from(root0.y), alive: Uint8Array.from(root0.alive), parent: -1, mv: null, depth: 0 }];
  const seen = new Set<string>([keyOf(nodes[0].x, nodes[0].y, nodes[0].alive)]);
  let head = 0;
  let found = -1;
  while (head < nodes.length && found < 0) {
    if (head >= cap) return nodes[head].depth + 1;
    const node = nodes[head++];
    expandNode(scratch, node, n, (_b, _d, exited) => {
      if (exited) {
        found = node.depth + 1;
        return true;
      }
      const k = keyOf(scratch.x, scratch.y, scratch.alive);
      if (seen.has(k)) return false;
      seen.add(k);
      nodes.push({ x: Int16Array.from(scratch.x), y: Int16Array.from(scratch.y), alive: Uint8Array.from(scratch.alive), parent: -1, mv: null, depth: node.depth + 1 });
      return false;
    });
  }
  return found >= 0 ? found : Infinity;
}

/**
 * Heuristic upper bound (capped best-first search) on the unit moves needed until `k` pieces have left.
 * Returns Infinity when it is not found within `cap` expansions, i.e. the opening is deep.
 */
function movesToExits(lv: Level, k: number, cap: number): number {
  const n = lv.blocks.length;
  const ext = lv.blocks.map((b) => extents(b.cells as Cells));
  const gateOf: Gate[] = [];
  for (const g of lv.gates) gateOf[g.color] = g;
  const hf = (x: Int16Array, y: Int16Array, alive: Uint8Array): number => {
    const ds: number[] = [];
    for (let b = 0; b < n; b++) {
      if (!alive[b]) continue;
      const g = gateOf[lv.blocks[b].color];
      const [ew, eh] = ext[b];
      let mis: number;
      let depth: number;
      if (g.side % 2 === 0) {
        mis = Math.max(0, g.start - x[b], x[b] + ew - 1 - (g.start + g.len - 1));
        depth = g.side === 0 ? y[b] : lv.h - 1 - (y[b] + eh - 1);
      } else {
        mis = Math.max(0, g.start - y[b], y[b] + eh - 1 - (g.start + g.len - 1));
        depth = g.side === 1 ? lv.w - 1 - (x[b] + ew - 1) : x[b];
      }
      ds.push(mis + depth);
    }
    ds.sort((a, b) => a - b);
    return ds.slice(0, Math.max(1, k)).reduce((s, v) => s + v, 0);
  };
  const root0 = initState(lv);
  settle(root0);
  if (root0.exits >= k) return 0;
  const scratch = initState(lv);
  const nodes: Node[] = [{ x: Int16Array.from(root0.x), y: Int16Array.from(root0.y), alive: Uint8Array.from(root0.alive), parent: -1, mv: null, depth: 0 }];
  const seen = new Set<string>([keyOf(nodes[0].x, nodes[0].y, nodes[0].alive)]);
  const heap = new Heap();
  heap.push(hf(nodes[0].x, nodes[0].y, nodes[0].alive), 0);
  let expanded = 0;
  let best = Infinity;
  while (heap.size > 0 && expanded < cap) {
    const [pr, id] = heap.pop();
    if (pr >= best) break;
    const node = nodes[id];
    expanded++;
    expandNode(scratch, node, n, (b, d) => {
      const kk = keyOf(scratch.x, scratch.y, scratch.alive);
      if (seen.has(kk)) return false;
      seen.add(kk);
      const depth = node.depth + 1;
      if (scratch.exits >= k) {
        if (depth < best) best = depth;
        return false;
      }
      nodes.push({ x: Int16Array.from(scratch.x), y: Int16Array.from(scratch.y), alive: Uint8Array.from(scratch.alive), parent: id, mv: { b, dx: DX[d], dy: DY[d] }, depth });
      heap.push(hf(scratch.x, scratch.y, scratch.alive) + depth, nodes.length - 1);
      return false;
    });
  }
  return best;
}

/** Auto-exit is not monotone: when blocks are removed, others may leave earlier, so stale moves are dropped. */
function replayFilter(lv: Level, moves: Move[]): Move[] {
  const s = initState(lv);
  settle(s);
  const out: Move[] = [];
  for (const m of moves) {
    if (!s.alive[m.b] || !canMove(s, m.b, m.dx, m.dy)) continue;
    out.push(m);
    applyMove(s, m.b, m.dx, m.dy);
    settle(s);
  }
  return out;
}

function rebuildWithout(lv: Level, remove: Set<number>, moves: Move[] | null): Level {
  const keep: number[] = [];
  for (let b = 0; b < lv.blocks.length; b++) if (!remove.has(b)) keep.push(b);
  const map = new Map<number, number>(keep.map((b, i) => [b, i]));
  const colors = [...new Set(keep.map((b) => lv.blocks[b].color))].sort((a, b) => a - b);
  const cmap = new Map<number, number>(colors.map((c, i) => [c, i]));
  const gates = lv.gates.filter((g) => cmap.has(g.color)).map((g) => ({ ...g, color: cmap.get(g.color) as number }));
  const blocks: BlockDef[] = keep.map((b) => ({ ...lv.blocks[b], color: cmap.get(lv.blocks[b].color) as number }));
  const start = keep.map((b) => ({ ...lv.start[b] }));
  const nl: Level = { ...lv, gates, blocks, start, witness: [], meta: { ...lv.meta, colors: colors.length } };
  if (moves) {
    const remapped = moves.filter((m) => map.has(m.b)).map((m) => ({ b: map.get(m.b) as number, dx: m.dx, dy: m.dy }));
    nl.witness = replayFilter(nl, remapped);
  }
  return nl;
}

function laneBlockers(lv: Level): number[] {
  const s = initState(lv);
  const out: number[] = [];
  for (const g of lv.gates) {
    for (let i = g.start; i < g.start + g.len; i++) {
      let [px, py] = mouthXY(g.side, i, lv.w, lv.h);
      while (px >= 0 && py >= 0 && px < lv.w && py < lv.h) {
        const o = s.occ[py * lv.w + px];
        if (o >= 0 && lv.blocks[o].color !== g.color) out.push(o);
        px -= DX[g.side];
        py -= DY[g.side];
      }
    }
  }
  return out;
}

/** Legal unit moves (all pieces, 4 directions) in the starting position. */
function legalMoves(lv: Level): number {
  const s = initState(lv);
  let legal = 0;
  for (let b = 0; b < lv.blocks.length; b++) for (let q = 0; q < 4; q++) if (canMove(s, b, DX[q], DY[q])) legal++;
  return legal;
}

function tryDense(index: number, seed: number, p: Params, r: Rng, attempt: number, budget: Budget): DenseResult {
  const { w, h } = p;
  const { walls } = buildLayoutWalls(r, w, h, index, p.walls);
  const pl = placeBlocks(r, p, w, h, walls, p.fillTarget ?? 0.5);
  if (pl.blocks.length < 4) return { fail: 'few' };
  const nc = assignColors(r, pl.blocks, p.nColors);
  const gates = placeGates(r, w, h, walls, pl.blocks, pl.occ, nc);
  if (!gates) return { fail: 'gates' };
  const arrows = assignArrows(r, p, pl.blocks, gates);
  const blocks: BlockDef[] = pl.blocks.map((b, i) => ({ color: b.color, cells: b.cells, arrow: arrows[i], ice: 0 }));
  let lv: Level = {
    version: 4,
    seed,
    index,
    w,
    h,
    walls,
    gates,
    blocks,
    start: pl.blocks.map((b) => ({ x: b.x, y: b.y })),
    witness: [],
    meta: { colors: nc, scrambleSteps: 0, immediateExits: 0, attempts: attempt + 1, fill: 0, engine: 'dense-v4' },
  };
  // Cheap pre-check on the packed board (removing pieces later only adds legal moves)
  if (p.maxLegalPerBlock !== undefined && legalMoves(lv) > lv.blocks.length * p.maxLegalPerBlock * 0.85) {
    return { fail: 'packed-mobile' };
  }
  const maxRepairs = p.maxRepairs ?? 6;
  const minKeep = Math.max(4, Math.ceil(pl.blocks.length * (p.minKeepRatio ?? 0.75)));
  const pruneAllRatio = p.pruneAllRatio ?? 0.3;
  let removed = 0;
  let sr: SearchResult | null = null;
  for (let it = 0; it <= maxRepairs; it++) {
    const imm = settle(initState(lv));
    if (imm.length > 0) {
      lv = rebuildWithout(lv, new Set(imm), null);
      removed += imm.length;
      if (lv.blocks.length < minKeep) return { fail: 'prune' };
      continue;
    }
    if (budget.left <= 0) return { fail: 'budget' };
    sr = searchLevel(lv, p.witnessCap ?? 1200, budget);
    if (sr.solved) break;
    if (sr.budgetOut) return { fail: 'budget' };
    if (sr.noProgress) {
      const lb = laneBlockers(lv);
      const victim = lb.length ? pick(r, lb) : ri(r, 0, lv.blocks.length - 1);
      lv = rebuildWithout(lv, new Set([victim]), null);
      removed++;
    } else if (sr.residual && sr.residual.length) {
      const canPruneAll =
        (sr.exhausted || it >= maxRepairs - 1 || sr.residual.length <= Math.ceil(lv.blocks.length * pruneAllRatio)) &&
        lv.blocks.length - sr.residual.length >= minKeep;
      if (canPruneAll) {
        lv = rebuildWithout(lv, new Set(sr.residual), sr.bestMoves ?? []);
        removed += sr.residual.length;
        sr = { solved: true, witness: lv.witness };
        break;
      }
      // Drop about a third of the stuck pieces per round (instead of one) so hopeless boards fail fast
      const room = lv.blocks.length - minKeep;
      if (room <= 0) return { fail: 'prune' };
      const k = Math.min(room, Math.max(1, Math.ceil(sr.residual.length / 3)));
      const pool = [...sr.residual];
      const rm = new Set<number>();
      for (let q = 0; q < k && pool.length; q++) {
        const j = ri(r, 0, pool.length - 1);
        rm.add(pool[j]);
        pool.splice(j, 1);
      }
      lv = rebuildWithout(lv, rm, null);
      removed += rm.size;
    } else return { fail: 'search' };
    if (lv.blocks.length < minKeep) return { fail: 'prune' };
  }
  if (!sr || !sr.solved || !sr.witness) return { fail: 'repairs' };
  lv.witness = sr.witness;
  if (lv.blocks.length < minKeep || !verify(lv).ok) return { fail: 'verify' };
  // Pieces that can leave without any other piece moving ("free exits"): at most maxFreeExits (default 1)
  const freeExits = countFreeExits(lv);
  if (freeExits > (p.maxFreeExits ?? 1)) return { fail: 'free' };
  // Tight boards: few legal unit moves per piece at the start
  if (p.maxLegalPerBlock !== undefined && legalMoves(lv) > lv.blocks.length * p.maxLegalPerBlock) return { fail: 'mobile' };
  // Ordering: a second piece must not follow the first one within a couple of moves
  if (p.minSecondExit && movesToExits(lv, 2, 600) < p.minSecondExit) return { fail: 'cascade' };
  let cells = 0;
  for (const b of lv.blocks) cells += b.cells.length;
  lv.meta.fill = +(cells / Math.max(1, pl.freeCells)).toFixed(2);
  lv.meta.scrambleSteps = lv.witness.length;
  lv.meta.firstExit = Math.min(firstExitLB(lv, p.firstCap ?? 800), 99);
  lv.meta.freeExits = freeExits;
  lv.meta.blocksRemoved = removed;
  return { lv, removed };
}

function applyIce(lv: Level, p: Params, r: Rng): Level {
  const N = lv.blocks.length;
  const e0 = initState(lv);
  settle(e0);
  const first: number[] = new Array(N).fill(Infinity);
  const gateFirst: number[] = new Array(lv.gates.length).fill(Infinity);
  for (const m of lv.witness) {
    if (first[m.b] === Infinity) first[m.b] = e0.exits;
    applyMove(e0, m.b, m.dx, m.dy);
    for (let q = 0; q < N; q++) {
      if (!e0.alive[q]) continue;
      const gi = canExit(e0, q);
      if (gi >= 0) {
        if (first[q] === Infinity) first[q] = e0.exits;
        if (gateFirst[gi] === Infinity) gateFirst[gi] = e0.exits;
      }
    }
    settle(e0);
  }
  const lv2: Level = JSON.parse(JSON.stringify(lv));
  for (let b = 0; b < N; b++) {
    if (r() < p.iceBlockP && first[b] >= 1 && first[b] !== Infinity) lv2.blocks[b].ice = ri(r, 1, Math.min(first[b], 6));
  }
  for (let gi = 0; gi < lv2.gates.length; gi++) {
    if (r() < p.iceGateP && gateFirst[gi] >= 1 && gateFirst[gi] !== Infinity) lv2.gates[gi].ice = ri(r, 1, Math.min(gateFirst[gi], 6));
  }
  return verify(lv2).ok ? lv2 : lv;
}

/**
 * Dense-pack + forward-solve + repair generator. Search work is capped by a deterministic node budget
 * (p.nodeBudget) so slow boards fall back to the legacy generator instead of freezing the app.
 */
export function generateDense(index: number, seed: number, pIn: Params): Level | null {
  const budget: Budget = { left: pIn.nodeBudget ?? 24000 };
  const rungs: [number, number, number][] = [
    [0, 10, 0],
    [10, 18, 0.06],
    [18, 26, 0.12],
  ];
  for (const [from, to, dFill] of rungs) {
    const p: Params = { ...pIn, fillTarget: (pIn.fillTarget ?? 0.5) - dFill };
    for (let a = from; a < to; a++) {
      if (budget.left <= 0) return null;
      const r = mulberry32((seed ^ Math.imul(index + 1, 2654435761) ^ Math.imul(a + 1, 40503)) >>> 0);
      const res = tryDense(index, seed, p, r, a, budget);
      if ('lv' in res) {
        const lv = applyIce(res.lv, p, r);
        lv.meta.attempts = a + 1;
        return lv;
      }
    }
  }
  return null;
}
