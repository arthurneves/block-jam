import { DX, DY, type BlockDef, type Level, type Move, type State, type UndoStep } from './types';

function arrowAllowsGate(arrow: BlockDef['arrow'], side: number): boolean {
  if (arrow === 'H') return side === 1 || side === 3;
  if (arrow === 'V') return side === 0 || side === 2;
  return true;
}

export function getBlockCells(s: State, b: number): [number, number][] {
  return s.customCells?.[b] ?? s.lv.blocks[b].cells;
}

export function getBlockIce(s: State, b: number): number {
  return s.blockIce ? s.blockIce[b] : s.lv.blocks[b].ice;
}

export function getGateIce(s: State, gi: number): number {
  return s.gateIce ? s.gateIce[gi] : s.lv.gates[gi].ice;
}

export function isBlockWild(s: State, b: number): boolean {
  return Boolean(s.wild && s.wild[b] === 1);
}

export function initState(lv: Level): State {
  const n = lv.blocks.length;
  const s: State = {
    lv,
    x: new Int16Array(n),
    y: new Int16Array(n),
    alive: new Uint8Array(n).fill(1),
    occ: new Int16Array(lv.w * lv.h).fill(-1),
    exits: 0,
    nAlive: n,
  };
  for (let i = 0; i < n; i++) {
    s.x[i] = lv.start[i].x;
    s.y[i] = lv.start[i].y;
    stamp(s, i, i);
  }
  return s;
}

export function initPlayState(lv: Level): State {
  const s = initState(lv);
  s.wild = new Uint8Array(lv.blocks.length);
  s.blockIce = Int16Array.from(lv.blocks.map((b) => b.ice));
  s.gateIce = Int16Array.from(lv.gates.map((g) => g.ice));
  s.customCells = new Array(lv.blocks.length).fill(null);
  return s;
}

export function cloneState(s: State): State {
  return {
    lv: s.lv,
    x: s.x.slice(),
    y: s.y.slice(),
    alive: s.alive.slice(),
    occ: s.occ.slice(),
    exits: s.exits,
    nAlive: s.nAlive,
    wild: s.wild ? s.wild.slice() : undefined,
    blockIce: s.blockIce ? s.blockIce.slice() : undefined,
    gateIce: s.gateIce ? s.gateIce.slice() : undefined,
    customCells: s.customCells
      ? s.customCells.map((c) => (c ? c.map(([cx, cy]) => [cx, cy] as [number, number]) : null))
      : undefined,
  };
}

export function stamp(s: State, b: number, v: number): void {
  const cells = getBlockCells(s, b);
  for (const [cx, cy] of cells) {
    s.occ[(s.y[b] + cy) * s.lv.w + s.x[b] + cx] = v;
  }
}

export function fits(
  lv: Level,
  occ: Int16Array,
  cells: [number, number][],
  x: number,
  y: number,
  self: number
): boolean {
  for (const [cx, cy] of cells) {
    const px = x + cx;
    const py = y + cy;
    if (px < 0 || py < 0 || px >= lv.w || py >= lv.h) return false;
    const i = py * lv.w + px;
    if (lv.walls[i]) return false;
    const o = occ[i];
    if (o !== -1 && o !== self) return false;
  }
  return true;
}

export function canMove(s: State, b: number, dx: number, dy: number): boolean {
  if (!s.alive[b]) return false;
  const d = s.lv.blocks[b];
  if (getBlockIce(s, b) > s.exits) return false;
  if (d.arrow === 'H' && dy !== 0) return false;
  if (d.arrow === 'V' && dx !== 0) return false;
  return fits(s.lv, s.occ, getBlockCells(s, b), s.x[b] + dx, s.y[b] + dy, b);
}

export function exitGateAt(
  lv: Level,
  occ: Int16Array,
  exits: number,
  d: BlockDef,
  x: number,
  y: number,
  self: number,
  overrideCells?: [number, number][],
  overrideBlockIce?: number,
  gateIceArr?: Int16Array,
  isWild?: boolean
): number {
  const blockIce = overrideBlockIce ?? d.ice;
  if (blockIce > exits) return -1;
  const cells = overrideCells ?? d.cells;
  let minX = 1e9;
  let maxX = -1;
  let minY = 1e9;
  let maxY = -1;
  for (const [cx, cy] of cells) {
    minX = Math.min(minX, x + cx);
    maxX = Math.max(maxX, x + cx);
    minY = Math.min(minY, y + cy);
    maxY = Math.max(maxY, y + cy);
  }
  for (let gi = 0; gi < lv.gates.length; gi++) {
    const g = lv.gates[gi];
    const gIce = gateIceArr ? gateIceArr[gi] : g.ice;
    if ((!isWild && g.color !== d.color) || gIce > exits) continue;
    if (!arrowAllowsGate(d.arrow, g.side)) continue;
    const horizontalEdge = g.side === 0 || g.side === 2;
    const lo = horizontalEdge ? minX : minY;
    const hi = horizontalEdge ? maxX : maxY;
    if (lo < g.start || hi > g.start + g.len - 1) continue;
    let ok = true;
    for (const [cx, cy] of cells) {
      let px = x + cx + DX[g.side];
      let py = y + cy + DY[g.side];
      while (px >= 0 && py >= 0 && px < lv.w && py < lv.h) {
        const i = py * lv.w + px;
        if (lv.walls[i]) {
          ok = false;
          break;
        }
        const o = occ[i];
        if (o !== -1 && o !== self) {
          ok = false;
          break;
        }
        px += DX[g.side];
        py += DY[g.side];
      }
      if (!ok) break;
    }
    if (ok) return gi;
  }
  return -1;
}

export const canExit = (s: State, b: number): number =>
  s.alive[b]
    ? exitGateAt(
        s.lv,
        s.occ,
        s.exits,
        s.lv.blocks[b],
        s.x[b],
        s.y[b],
        b,
        s.customCells?.[b] ?? undefined,
        s.blockIce ? s.blockIce[b] : undefined,
        s.gateIce,
        isBlockWild(s, b)
      )
    : -1;

/** True when every cell of block `b` has an empty straight path (no wall, no other piece) to the board edge in direction `side`. */
function pathClear(s: State, b: number, cells: [number, number][], side: number): boolean {
  const { w, h, walls } = s.lv;
  for (const [cx, cy] of cells) {
    let px = s.x[b] + cx + DX[side];
    let py = s.y[b] + cy + DY[side];
    while (px >= 0 && py >= 0 && px < w && py < h) {
      const i = py * w + px;
      if (walls[i]) return false;
      const o = s.occ[i];
      if (o !== -1 && o !== b) return false;
      px += DX[side];
      py += DY[side];
    }
  }
  return true;
}

/** Checks whether block `b` is flush against the board edge of a matching open gate with a clear path for every cell. */
export function canExitAtBorder(s: State, b: number): number {
  if (!s.alive[b]) return -1;
  const d = s.lv.blocks[b];
  if (getBlockIce(s, b) > s.exits) return -1;
  const cells = getBlockCells(s, b);
  const x = s.x[b];
  const y = s.y[b];
  let minX = 1e9;
  let maxX = -1;
  let minY = 1e9;
  let maxY = -1;
  for (let i = 0; i < cells.length; i++) {
    const px = x + cells[i][0];
    const py = y + cells[i][1];
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const wild = isBlockWild(s, b);
  for (let gi = 0; gi < s.lv.gates.length; gi++) {
    const g = s.lv.gates[gi];
    if ((!wild && g.color !== d.color) || getGateIce(s, gi) > s.exits) continue;
    if (!arrowAllowsGate(d.arrow, g.side)) continue;
    const horizontalEdge = g.side === 0 || g.side === 2;
    const lo = horizontalEdge ? minX : minY;
    const hi = horizontalEdge ? maxX : maxY;
    if (lo < g.start || hi > g.start + g.len - 1) continue;
    const flush =
      (g.side === 0 && minY === 0) ||
      (g.side === 1 && maxX === s.lv.w - 1) ||
      (g.side === 2 && maxY === s.lv.h - 1) ||
      (g.side === 3 && minX === 0);
    if (flush && pathClear(s, b, cells, g.side)) return gi;
  }
  return -1;
}

/** Exits block `b` only if it is flush at a matching open border gate. Returns gate index or -1. */
export function exitBlockAtBorder(s: State, b: number): number {
  const gi = canExitAtBorder(s, b);
  if (gi < 0) return -1;
  stamp(s, b, -1);
  s.alive[b] = 0;
  s.nAlive--;
  s.exits++;
  return gi;
}

export function applyMove(s: State, b: number, dx: number, dy: number): void {
  stamp(s, b, -1);
  s.x[b] += dx;
  s.y[b] += dy;
  stamp(s, b, b);
}

/** Auto-exit cascade used by solver & deterministic level verify(). Returns exited block ids. */
export function settle(s: State): number[] {
  const out: number[] = [];
  for (let again = true; again; ) {
    again = false;
    for (let b = 0; b < s.alive.length; b++) {
      if (s.alive[b] && canExit(s, b) >= 0) {
        stamp(s, b, -1);
        s.alive[b] = 0;
        s.nAlive--;
        s.exits++;
        out.push(b);
        again = true;
      }
    }
  }
  return out;
}

/** Snapshot-based undo helper: restores exact state after moves + exits. */
export function createSnapshot(s: State, moves: Move[] = [], usedPower = false): UndoStep {
  return {
    moves,
    exited: [],
    prevExits: s.exits,
    prevNAlive: s.nAlive,
    prevX: s.x.slice(),
    prevY: s.y.slice(),
    prevAlive: s.alive.slice(),
    prevOcc: s.occ.slice(),
    prevBlockIce: s.blockIce ? s.blockIce.slice() : undefined,
    prevGateIce: s.gateIce ? s.gateIce.slice() : undefined,
    prevWild: s.wild ? s.wild.slice() : undefined,
    prevCustomCells: s.customCells
      ? s.customCells.map((c) => (c ? c.map(([cx, cy]) => [cx, cy] as [number, number]) : null))
      : undefined,
    usedPower,
  };
}

export function restoreSnapshot(s: State, snap: UndoStep): void {
  if (snap.prevX) s.x.set(snap.prevX);
  if (snap.prevY) s.y.set(snap.prevY);
  if (snap.prevAlive) s.alive.set(snap.prevAlive);
  if (snap.prevOcc) s.occ.set(snap.prevOcc);
  s.exits = snap.prevExits;
  s.nAlive = snap.prevNAlive;
  if (s.blockIce && snap.prevBlockIce) s.blockIce.set(snap.prevBlockIce);
  if (s.gateIce && snap.prevGateIce) s.gateIce.set(snap.prevGateIce);
  if (s.wild && snap.prevWild) s.wild.set(snap.prevWild);
  if (s.customCells && snap.prevCustomCells) {
    s.customCells = snap.prevCustomCells.map((c) =>
      c ? c.map(([cx, cy]) => [cx, cy] as [number, number]) : null
    );
  }
}

export function blockHasReachableGate(s: State, b: number): boolean {
  if (!s.alive[b]) return false;
  const d = s.lv.blocks[b];
  if (isBlockWild(s, b)) return s.lv.gates.some((g) => arrowAllowsGate(d.arrow, g.side));
  const cells = getBlockCells(s, b);
  const color = d.color;
  const extX = Math.max(...cells.map((c) => c[0])) - Math.min(...cells.map((c) => c[0])) + 1;
  const extY = Math.max(...cells.map((c) => c[1])) - Math.min(...cells.map((c) => c[1])) + 1;
  return s.lv.gates.some((g) => {
    if (g.color !== color) return false;
    if (!arrowAllowsGate(d.arrow, g.side)) return false;
    const req = g.side % 2 === 0 ? extX : extY;
    return req <= g.len;
  });
}

// ---------- Power effects (operate cleanly on PlayState without auto-exiting unrelated blocks) ----------
export function applyHammerOnBlock(s: State, b: number): { kind: 'thaw' | 'destroy'; exited: number[] } | null {
  if (!s.alive[b]) return null;
  const curIce = getBlockIce(s, b);
  if (curIce > s.exits && s.blockIce) {
    s.blockIce[b] = Math.max(0, curIce - 1);
    return { kind: 'thaw', exited: [] };
  }
  stamp(s, b, -1);
  s.alive[b] = 0;
  s.nAlive--;
  s.exits++;
  return { kind: 'destroy', exited: [b] };
}

export function applyHammerOnGate(s: State, gi: number): number[] | null {
  if (!s.gateIce) return null;
  if (s.gateIce[gi] <= s.exits) return null;
  s.gateIce[gi] = Math.max(0, s.gateIce[gi] - 1);
  return [];
}

export function applyVacuumColor(s: State, color: number): number[] {
  const removed: number[] = [];
  for (let b = 0; b < s.alive.length; b++) {
    if (s.alive[b] && s.lv.blocks[b].color === color) {
      stamp(s, b, -1);
      s.alive[b] = 0;
      s.nAlive--;
      s.exits++;
      removed.push(b);
    }
  }
  return removed;
}

export function applyRocketCell(s: State, b: number, relX: number, relY: number): { destroyedBlock: boolean; exited: number[] } | null {
  if (!s.alive[b] || !s.customCells) return null;
  const cells = getBlockCells(s, b);
  const idx = cells.findIndex(([cx, cy]) => cx === relX && cy === relY);
  if (idx === -1) return null;
  if (cells.length <= 1) {
    stamp(s, b, -1);
    s.alive[b] = 0;
    s.nAlive--;
    s.exits++;
    return { destroyedBlock: true, exited: [b] };
  }
  stamp(s, b, -1);
  const nextCells = cells.filter((_, i) => i !== idx);
  s.customCells[b] = nextCells;
  stamp(s, b, b);
  return { destroyedBlock: false, exited: [] };
}

export function applyMasterKey(s: State, b: number): number[] | null {
  if (!s.alive[b] || !s.wild) return null;
  if (s.wild[b] === 1) return null;
  s.wild[b] = 1;
  return [];
}
