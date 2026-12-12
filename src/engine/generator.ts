import { paramsForLevel } from './director';
import { mulberry32, pick, ri, type Rng } from './rng';
import { applyMove, canExit, canMove, exitGateAt, fits, initState, settle } from './rules';
import { SHAPES } from './shapes';
import { compactWitnessMacroCount, countFreeExits, solve } from './solver';
import { DX, DY, type BlockDef, type Gate, type Level, type Move, type Params, type Side, type State } from './types';
import { verify } from './verify';

export const GEN_VERSION = 3;

type LayoutKind = 'open' | 'corners' | 'l-shape' | 'u-shape' | 'pillar' | 'choke';

function buildLayoutWalls(r: Rng, w: number, h: number, index: number, extraWalls: number): boolean[] {
  const walls = new Array<boolean>(w * h).fill(false);
  const setWall = (x: number, y: number) => {
    if (x >= 0 && x < w && y >= 0 && y < h) walls[y * w + x] = true;
  };

  let kind: LayoutKind = 'open';
  if (index >= 4 && w >= 6 && h >= 6) {
    const pool: LayoutKind[] = ['corners', 'l-shape', 'pillar', 'u-shape', 'choke', 'open'];
    kind = pool[index % pool.length];
  } else if (index >= 3 && w >= 5 && h >= 5) {
    kind = index % 2 === 0 ? 'corners' : 'pillar';
  }

  if (kind === 'corners') {
    // Chamfered / cross-like silhouette
    const cutX = w >= 8 ? 2 : 1;
    const cutY = h >= 8 ? 2 : 1;
    for (let y = 0; y < cutY; y++) {
      for (let x = 0; x < cutX; x++) {
        setWall(x, y);
        setWall(w - 1 - x, y);
        setWall(x, h - 1 - y);
        setWall(w - 1 - x, h - 1 - y);
      }
    }
  } else if (kind === 'l-shape') {
    // Cut a rectangular notch out of one corner
    const cutW = Math.max(2, Math.floor(w * 0.35));
    const cutH = Math.max(2, Math.floor(h * 0.35));
    const corner = ri(r, 0, 3);
    for (let dy = 0; dy < cutH; dy++) {
      for (let dx = 0; dx < cutW; dx++) {
        const x = corner === 0 || corner === 2 ? dx : w - 1 - dx;
        const y = corner === 0 || corner === 1 ? dy : h - 1 - dy;
        setWall(x, y);
      }
    }
  } else if (kind === 'u-shape') {
    // Cut a notch into the middle of one border
    const side = ri(r, 0, 3);
    const notchW = Math.max(2, Math.floor((side % 2 === 0 ? w : h) * 0.34));
    const notchD = Math.max(2, Math.floor((side % 2 === 0 ? h : w) * 0.3));
    if (side === 0 || side === 2) {
      const sx = Math.floor((w - notchW) / 2);
      for (let d = 0; d < notchD; d++) {
        const y = side === 0 ? d : h - 1 - d;
        for (let x = sx; x < sx + notchW; x++) setWall(x, y);
      }
    } else {
      const sy = Math.floor((h - notchW) / 2);
      for (let d = 0; d < notchD; d++) {
        const x = side === 3 ? d : w - 1 - d;
        for (let y = sy; y < sy + notchW; y++) setWall(x, y);
      }
    }
  } else if (kind === 'pillar') {
    // Central island forcing blocks to route around the middle
    const pw = w >= 8 ? 2 : 1;
    const ph = h >= 8 ? 2 : 1;
    const sx = Math.floor((w - pw) / 2);
    const sy = Math.floor((h - ph) / 2);
    for (let y = sy; y < sy + ph; y++) {
      for (let x = sx; x < sx + pw; x++) setWall(x, y);
    }
  } else if (kind === 'choke') {
    // Two chambers connected by a central 2-3 cell passage
    const verticalDivider = w >= h;
    if (verticalDivider) {
      const mx = Math.floor(w / 2);
      const gap = Math.min(3, Math.max(2, Math.floor(h * 0.4)));
      const gapStart = Math.floor((h - gap) / 2);
      for (let y = 0; y < h; y++) {
        if (y < gapStart || y >= gapStart + gap) setWall(mx, y);
      }
    } else {
      const my = Math.floor(h / 2);
      const gap = Math.min(3, Math.max(2, Math.floor(w * 0.4)));
      const gapStart = Math.floor((w - gap) / 2);
      for (let x = 0; x < w; x++) {
        if (x < gapStart || x >= gapStart + gap) setWall(x, my);
      }
    }
  } else {
    // Open rectangle with a few interior walls
    for (let i = 0; i < extraWalls; i++) {
      const wx = w > 4 ? ri(r, 1, w - 2) : ri(r, 0, w - 1);
      const wy = h > 4 ? ri(r, 1, h - 2) : ri(r, 0, h - 1);
      setWall(wx, wy);
    }
  }

  return walls;
}

function mkGates(r: Rng, p: Params, w: number, h: number, walls: boolean[]): Gate[] | null {
  const used: boolean[][] = [
    new Array(w).fill(false),
    new Array(h).fill(false),
    new Array(w).fill(false),
    new Array(h).fill(false),
  ];
  const gates: Gate[] = [];

  for (let c = 0; c < p.nColors; c++) {
    // Strictly prefer 1 gate per color (p.gatesPerColor is [1, 1])
    const count = ri(r, p.gatesPerColor[0], p.gatesPerColor[1]);
    for (let k = 0; k < count; k++) {
      let placed = false;
      for (let tries = 0; tries < 64 && !placed; tries++) {
        const side = ri(r, 0, 3) as Side;
        const edgeLen = side % 2 === 0 ? w : h;
        const minLen =
          w >= 8 && k === 0
            ? Math.min(2, edgeLen - 1)
            : p.shapeTier >= 3 && k === 0 && edgeLen >= 6
              ? 2
              : 1;
        const maxLen = Math.min(w >= 9 ? 3 : 3, edgeLen - 1);
        const len = ri(r, Math.min(minLen, maxLen), maxLen);
        const start = ri(r, 0, edgeLen - len);
        let free = true;
        for (let i = start; i < start + len; i++) {
          if (used[side][i]) {
            free = false;
            break;
          }
          // Ensure the gate mouth (depth 0 and depth 1) is not blocked by layout walls
          const x0 = side % 2 === 0 ? i : side === 3 ? 0 : w - 1;
          const y0 = side % 2 === 0 ? (side === 0 ? 0 : h - 1) : i;
          const x1 = x0 - DX[side];
          const y1 = y0 - DY[side];
          if (walls[y0 * w + x0] || (x1 >= 0 && x1 < w && y1 >= 0 && y1 < h && walls[y1 * w + x1])) {
            free = false;
            break;
          }
        }
        if (!free) continue;
        for (let i = start; i < start + len; i++) used[side][i] = true;
        gates.push({ side, start, len, color: c, ice: 0 });
        placed = true;
      }
      if (!placed && k === 0) return null;
    }
  }
  return gates;
}

function shapeFitsGate(cells: [number, number][], g: Gate): boolean {
  let maxX = 0;
  let maxY = 0;
  for (let i = 0; i < cells.length; i++) {
    if (cells[i][0] > maxX) maxX = cells[i][0];
    if (cells[i][1] > maxY) maxY = cells[i][1];
  }
  return (g.side % 2 === 0 ? maxX + 1 : maxY + 1) <= g.len;
}

function gateAnchor(g: Gate, w: number, h: number): [number, number] {
  const mid = g.start + (g.len - 1) * 0.5;
  if (g.side === 0) return [mid, 0];
  if (g.side === 2) return [mid, h - 1];
  if (g.side === 3) return [0, mid];
  return [w - 1, mid];
}

export function FALLBACK_LEVEL(index: number, seed: number): Level {
  return {
    version: GEN_VERSION,
    seed,
    index,
    w: 5,
    h: 5,
    walls: new Array(25).fill(false),
    gates: [
      { side: 0, start: 0, len: 1, color: 0, ice: 0 },
      { side: 2, start: 4, len: 1, color: 1, ice: 0 },
    ],
    blocks: [
      { color: 0, cells: [[0, 0]], arrow: '', ice: 0 },
      { color: 1, cells: [[0, 0]], arrow: '', ice: 0 },
    ],
    start: [
      { x: 2, y: 2 },
      { x: 3, y: 2 },
    ],
    witness: [
      { b: 0, dx: -1, dy: 0 },
      { b: 0, dx: -1, dy: 0 },
      { b: 1, dx: 1, dy: 0 },
    ],
    meta: {
      colors: 2,
      scrambleSteps: 0,
      immediateExits: 0,
      attempts: 90,
      fill: 0.08,
      par: 2,
      parIsEstimate: false,
    },
  };
}

function tryGenerate(
  index: number,
  seed: number,
  p: Params,
  r: Rng,
  attempt: number
): Level | null {
  const { w, h } = p;
  const walls = buildLayoutWalls(r, w, h, index, p.walls);
  const gates = mkGates(r, p, w, h, walls);
  if (!gates) return null;

  // Precompute gate anchors and mouth corridor cells for directed scrambling
  const gateAnchors = gates.map((g) => gateAnchor(g, w, h));
  const otherGateMouth = new Int8Array(w * h).fill(-1);
  for (let gi = 0; gi < gates.length; gi++) {
    const g = gates[gi];
    for (let i = 0; i < g.len; i++) {
      for (let d = 0; d < 2; d++) {
        const mx = g.side % 2 === 0 ? g.start + i : g.side === 3 ? d : w - 1 - d;
        const my = g.side % 2 === 0 ? (g.side === 0 ? d : h - 1 - d) : g.start + i;
        if (mx >= 0 && mx < w && my >= 0 && my < h) {
          otherGateMouth[my * w + mx] = g.color;
        }
      }
    }
  }

  const blocks: BlockDef[] = [];
  const bag: number[] = [];
  for (let guard = 0; blocks.length < p.nBlocks && guard < p.nBlocks * 24; guard++) {
    if (!bag.length) {
      const a = [...Array(p.nColors).keys()];
      for (let i = a.length - 1; i > 0; i--) {
        const j = ri(r, 0, i);
        [a[i], a[j]] = [a[j], a[i]];
      }
      bag.push(...a);
    }
    const color = bag[0];
    let tier: number;
    if (p.nBlocks >= 14) {
      if (blocks.length < Math.floor(p.nBlocks * 0.55)) {
        tier = ri(r, 2, p.shapeTier);
      } else {
        tier = ri(r, 1, Math.min(3, p.shapeTier));
      }
    } else {
      tier = ri(r, Math.max(0, p.shapeTier - 2), p.shapeTier);
    }
    const cells = pick(r, SHAPES[tier]) as [number, number][];
    const usable = gates.filter((g) => g.color === color && shapeFitsGate(cells, g));
    if (!usable.length) {
      if (r() < 0.4) bag.shift();
      continue;
    }
    // Top/Bottom gates (side 0 or 2) require vertical ('V') movement; Left/Right gates (side 1 or 3) require horizontal ('H') movement
    const arrow: '' | 'H' | 'V' =
      r() < p.arrowP && cells.length > 1
        ? pick(r, usable).side % 2 === 0
          ? 'V'
          : 'H'
        : '';
    blocks.push({ color, cells, arrow, ice: 0 });
    bag.shift();
  }

  const N = blocks.length;
  if (N < Math.min(3, p.nBlocks)) return null;

  const start = blocks.map(() => ({ x: 0, y: 0 }));
  const base: Level = {
    version: GEN_VERSION,
    seed,
    index,
    w,
    h,
    walls,
    gates,
    blocks,
    start,
    witness: [],
    meta: {
      colors: p.nColors,
      scrambleSteps: 0,
      immediateExits: 0,
      attempts: attempt + 1,
      fill: 0,
    },
  };
  const st: State = {
    lv: base,
    x: new Int16Array(N),
    y: new Int16Array(N),
    alive: new Uint8Array(N),
    occ: new Int16Array(w * h).fill(-1),
    exits: 0,
    nAlive: 0,
  };
  const timeline: ({ t: 'm'; m: Move } | { t: 'i' })[] = [];
  const live: number[] = [];

  const gatesByColor: Gate[][] = Array.from({ length: p.nColors }, () => []);
  const gateIndicesByColor: number[][] = Array.from({ length: p.nColors }, () => []);
  for (let gi = 0; gi < gates.length; gi++) {
    gatesByColor[gates[gi].color]?.push(gates[gi]);
    gateIndicesByColor[gates[gi].color]?.push(gi);
  }

  const distToOwnGate = (b: number, x: number, y: number): number => {
    const gIdxs = gateIndicesByColor[blocks[b].color];
    if (!gIdxs || !gIdxs.length) return 0;
    let best = 1e9;
    for (let i = 0; i < gIdxs.length; i++) {
      const [gx, gy] = gateAnchors[gIdxs[i]];
      const d = Math.abs(x - gx) + Math.abs(y - gy);
      if (d < best) best = d;
    }
    return best;
  };

  const blocksOtherGate = (b: number, x: number, y: number): boolean => {
    const color = blocks[b].color;
    const cells = blocks[b].cells;
    for (let i = 0; i < cells.length; i++) {
      const px = x + cells[i][0];
      const py = y + cells[i][1];
      const mc = otherGateMouth[py * w + px];
      if (mc >= 0 && mc !== color) return true;
    }
    return false;
  };

  const candSet = new Int32Array(N);
  let candStamp = 1;
  const hasExitAfterMove = (moved: number, oldX: number, oldY: number): boolean => {
    if (canExit(st, moved) >= 0) return true;
    candStamp++;
    candSet[moved] = candStamp;
    const cells = blocks[moved].cells;
    for (let i = 0; i < cells.length; i++) {
      const cx = oldX + cells[i][0];
      const cy = oldY + cells[i][1];
      if (st.occ[cy * w + cx] !== -1) continue;
      for (let dir = 0; dir < 4; dir++) {
        const ddx = DX[dir];
        const ddy = DY[dir];
        let nx = cx + ddx;
        let ny = cy + ddy;
        while (nx >= 0 && nx < w && ny >= 0 && ny < h) {
          const idx = ny * w + nx;
          if (walls[idx]) break;
          const hit = st.occ[idx];
          if (hit >= 0) {
            if (candSet[hit] !== candStamp) {
              candSet[hit] = candStamp;
              if (canExit(st, hit) >= 0) return true;
            }
            break;
          }
          nx += ddx;
          ny += ddy;
        }
      }
    }
    return false;
  };

  const anyCapableFull = (): boolean => {
    for (let i = 0; i < live.length; i++) {
      if (canExit(st, live[i]) >= 0) return true;
    }
    return false;
  };

  const tryStep = (b: number, dx: number, dy: number): boolean => {
    if (!canMove(st, b, dx, dy)) return false;
    const oldX = st.x[b];
    const oldY = st.y[b];
    applyMove(st, b, dx, dy);
    if (hasExitAfterMove(b, oldX, oldY)) {
      applyMove(st, b, -dx, -dy);
      return false;
    }
    timeline.push({ t: 'm', m: { b, dx, dy } });
    return true;
  };

  // Directed step: picks the valid move that pushes `b` away from its own gate or blocks another color's gate
  const tryDirectedStep = (b: number, biasAway: number): boolean => {
    const oldX = st.x[b];
    const oldY = st.y[b];
    const curDist = distToOwnGate(b, oldX, oldY);
    let bestDir = -1;
    let bestScore = -1e9;

    for (let dir = 0; dir < 4; dir++) {
      const dx = DX[dir];
      const dy = DY[dir];
      if (!canMove(st, b, dx, dy)) continue;
      applyMove(st, b, dx, dy);
      const createsExit = hasExitAfterMove(b, oldX, oldY);
      applyMove(st, b, -dx, -dy);
      if (createsExit) continue;

      const nx = oldX + dx;
      const ny = oldY + dy;
      const newDist = distToOwnGate(b, nx, ny);
      let score = (newDist - curDist) * biasAway + r() * 1.4;
      if (blocksOtherGate(b, nx, ny)) score += 1.8;
      if (score > bestScore) {
        bestScore = score;
        bestDir = dir;
      }
    }

    if (bestDir < 0) return false;
    return tryStep(b, DX[bestDir], DY[bestDir]);
  };

  const clearMouths = (usableGates: Gate[]) => {
    const movedThisPass = new Set<number>();
    for (const g of usableGates) {
      const inDx = -DX[g.side];
      const inDy = -DY[g.side];
      const perpDx = inDy;
      const perpDy = -inDx;
      const maxDepth = Math.min(4, g.side % 2 === 0 ? h : w);
      for (let i = 0; i < g.len; i++) {
        for (let d = 0; d < maxDepth; d++) {
          const mx = g.side % 2 === 0 ? g.start + i : g.side === 3 ? d : w - 1 - d;
          const my = g.side % 2 === 0 ? (g.side === 0 ? d : h - 1 - d) : g.start + i;
          const occB = st.occ[my * w + mx];
          if (occB >= 0 && !movedThisPass.has(occB)) {
            movedThisPass.add(occB);
            const dirs: [number, number][] = [
              [perpDx, perpDy],
              [-perpDx, -perpDy],
              [inDx, inDy],
            ];
            let moved = false;
            for (const [ddx, ddy] of dirs) {
              if (tryStep(occB, ddx, ddy)) {
                tryStep(occB, ddx, ddy);
                moved = true;
                break;
              }
            }
            if (!moved) {
              for (const [ddx, ddy] of dirs) {
                for (const [cx, cy] of blocks[occB].cells) {
                  const nx = st.x[occB] + cx + ddx;
                  const ny = st.y[occB] + cy + ddy;
                  if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                    const nb = st.occ[ny * w + nx];
                    if (nb >= 0 && nb !== occB) {
                      if (
                        tryStep(nb, ddx, ddy) ||
                        tryStep(nb, ddy, -ddx) ||
                        tryStep(nb, -ddy, ddx)
                      ) {
                        if (tryStep(occB, ddx, ddy)) {
                          moved = true;
                          break;
                        }
                      }
                    }
                  }
                }
                if (moved) break;
              }
            }
          }
        }
      }
    }
  };

  const shuffle = (steps: number, biasAway = 2.6) => {
    if (live.length === 0) return 0;
    let done = 0;
    let guard = 0;
    const maxGuard = steps * 10;
    while (done < steps && guard++ < maxGuard) {
      const b = live[Math.floor(r() * live.length)];
      if (tryDirectedStep(b, biasAway)) done++;
    }
    return done;
  };

  let inserted = 0;
  const seenXY = new Uint8Array(w * h);
  let seenStamp = 0;

  for (let b = 0; b < N; b++) {
    const d = blocks[b];
    const usableGates = (gatesByColor[d.color] ?? []).filter(
      (g) =>
        shapeFitsGate(d.cells, g) &&
        (d.arrow === '' || (d.arrow === 'V' ? g.side % 2 === 0 : g.side % 2 === 1))
    );
    const cands: [number, number, number][] = [];

    const findMouthCands = () => {
      cands.length = 0;
      seenStamp++;
      if (seenStamp > 250) {
        seenXY.fill(0);
        seenStamp = 1;
      }
      for (const g of usableGates) {
        const horiz = g.side === 0 || g.side === 2;
        const maxD = horiz ? h : w;
        for (let depth = 0; depth < maxD; depth++) {
          for (let offset = 0; offset < g.len; offset++) {
            const x = horiz ? g.start + offset : g.side === 3 ? depth : w - 1 - depth;
            const y = horiz ? (g.side === 0 ? depth : h - 1 - depth) : g.start + offset;
            const k = y * w + x;
            if (seenXY[k] === seenStamp) continue;
            seenXY[k] = seenStamp;
            if (!fits(base, st.occ, d.cells, x, y, -2)) continue;
            if (exitGateAt(base, st.occ, 0, d, x, y, -2) < 0) continue;
            for (let dir = 0; dir < 4; dir++) {
              if (d.arrow === 'H' && DY[dir] !== 0) continue;
              if (d.arrow === 'V' && DX[dir] !== 0) continue;
              const nx = x + DX[dir];
              const ny = y + DY[dir];
              if (
                fits(base, st.occ, d.cells, nx, ny, -2) &&
                exitGateAt(base, st.occ, 0, d, nx, ny, -2) < 0
              ) {
                cands.push([x, y, dir]);
                break;
              }
            }
          }
        }
      }
    };

    for (let tries = 0; tries < 12 && !cands.length; tries++) {
      findMouthCands();
      if (!cands.length) {
        clearMouths(usableGates);
        shuffle(Math.max(4, Math.round(p.shuffle * 0.25)), 1.5);
      }
    }
    if (!cands.length) continue;

    const [px, py, fd] = pick(r, cands);
    st.x[b] = px;
    st.y[b] = py;
    st.alive[b] = 1;
    st.nAlive++;
    live.push(b);
    for (const [cx, cy] of blocks[b].cells) st.occ[(py + cy) * w + px + cx] = b;
    timeline.push({ t: 'i' });
    inserted++;
    applyMove(st, b, DX[fd], DY[fd]);
    timeline.push({ t: 'm', m: { b, dx: DX[fd], dy: DY[fd] } });
    // Immediately push the newly inserted block deeper into the board away from its gate
    for (let push = 0; push < 3; push++) {
      if (!tryDirectedStep(b, 3.5)) break;
    }
    const stepBudget =
      N >= 12 && b < N - 6
        ? Math.max(6, Math.round(p.shuffle * 0.35))
        : Math.max(10, Math.round(p.shuffle * 0.75));
    shuffle(stepBudget, 2.6);
    if (anyCapableFull()) return null;
  }

  // Final post-scramble pass: push the last-inserted blocks away from their gates and tangle the board
  for (let i = Math.max(0, live.length - 5); i < live.length; i++) {
    for (let push = 0; push < 4; push++) {
      if (!tryDirectedStep(live[i], 3.8)) break;
    }
  }
  shuffle(Math.max(16, Math.round(p.shuffle * 1.1)), 2.8);
  if (anyCapableFull()) return null;

  // Enforce minimum block count proportional to target nBlocks so levels aren't sparse
  const minInserted =
    attempt < 18
      ? Math.max(Math.min(4, p.nBlocks), Math.ceil(p.nBlocks * 0.75))
      : Math.max(Math.min(3, p.nBlocks), Math.ceil(p.nBlocks * 0.6));
  if (inserted < minInserted) return null;

  const compactIdx = new Int16Array(N).fill(-1);
  const finalBlocks: BlockDef[] = [];
  const finalStart: { x: number; y: number }[] = [];
  for (let b = 0; b < N; b++) {
    if (st.alive[b]) {
      compactIdx[b] = finalBlocks.length;
      finalBlocks.push(blocks[b]);
      finalStart.push({ x: st.x[b], y: st.y[b] });
    }
  }

  const freeCells = Math.max(1, w * h - walls.filter(Boolean).length);
  let cellsFilled = 0;
  for (const b of finalBlocks) cellsFilled += b.cells.length;
  const fillRatio = +(cellsFilled / freeCells).toFixed(2);
  const minFill = p.nBlocks >= 15 ? 0.52 : p.nBlocks >= 8 ? 0.44 : 0.32;
  if (fillRatio < minFill && attempt < 18) return null;

  const witness: Move[] = [];
  for (let i = timeline.length - 1; i >= 0; i--) {
    const e = timeline[i];
    if (e.t === 'm') {
      const nb = compactIdx[e.m.b];
      if (nb >= 0) witness.push({ b: nb, dx: -e.m.dx, dy: -e.m.dy });
    }
  }
  const lv0: Level = {
    ...base,
    blocks: finalBlocks,
    start: finalStart,
    witness,
    meta: { ...base.meta, scrambleSteps: witness.length, fill: fillRatio },
  };
  if (!verify(lv0).ok) return null;

  {
    const e0 = initState(lv0);
    settle(e0);
    const first = new Array(inserted).fill(Infinity);
    const gateFirst = new Array(gates.length).fill(Infinity);
    for (const m of witness) {
      if (first[m.b] === Infinity) first[m.b] = e0.exits;
      applyMove(e0, m.b, m.dx, m.dy);
      for (let q = 0; q < inserted; q++) {
        if (e0.alive[q]) {
          const gi = canExit(e0, q);
          if (gi >= 0) {
            if (first[q] === Infinity) first[q] = e0.exits;
            if (gateFirst[gi] === Infinity) gateFirst[gi] = e0.exits;
          }
        }
      }
      settle(e0);
    }
    for (let b = 0; b < inserted; b++) {
      if (r() < p.iceBlockP && first[b] >= 1 && first[b] !== Infinity) {
        finalBlocks[b].ice = ri(r, 1, Math.min(first[b], 6));
      }
    }
    for (let gi = 0; gi < gates.length; gi++) {
      if (r() < p.iceGateP && gateFirst[gi] >= 1 && gateFirst[gi] !== Infinity) {
        gates[gi].ice = ri(r, 1, Math.min(gateFirst[gi], 6));
      }
    }
  }

  const lv: Level = lv0;
  const v = verify(lv);
  if (!v.ok) return null;
  lv.meta.immediateExits = v.immediateExits;
  if (p.minDist >= 1 && v.immediateExits > 0) return null;

  // Reject trivial levels where blocks can be dragged straight out without moving blockers
  const freeExits = countFreeExits(lv);
  if (index >= 8 && attempt < 22 && freeExits > 0) return null;
  if (index >= 4 && index < 8 && attempt < 18 && freeExits > 1) return null;

  // T4: quality gate using compacted witness before bounded solver
  const compacted = compactWitnessMacroCount(lv.witness);
  const extraReq =
    p.minExtra > 0 ? Math.max(3, Math.round(inserted * p.minExtra * 0.55)) : 0;
  const minMacroTarget = inserted + extraReq;
  if (p.minExtra > 0 && compacted < minMacroTarget) {
    return null;
  }

  const solverBudget = inserted >= 15 ? 48 : 110;
  const sr = solve(lv, solverBudget);
  if (p.minExtra > 0 && sr.solved && sr.macroMoves < minMacroTarget) {
    return null;
  }

  if (sr.solved) {
    lv.meta.par = Math.max(inserted, sr.macroMoves);
    lv.meta.parIsEstimate = false;
  } else {
    lv.meta.par = Math.max(inserted, Math.min(compacted, Math.ceil(inserted * 2.4)));
    lv.meta.parIsEstimate = true;
  }

  return lv;
}

export function generate(
  index: number,
  seed: number,
  p: Params = paramsForLevel(index)
): Level {
  const rungs: { from: number; to: number; p: Params }[] = [
    { from: 0, to: 14, p },
    { from: 14, to: 22, p: { ...p, minExtra: p.minExtra * 0.5 } },
    {
      from: 22,
      to: 30,
      p: { ...p, minExtra: 0, nBlocks: Math.max(4, Math.round(p.nBlocks * 0.85)) },
    },
    {
      from: 30,
      to: 38,
      p: { ...p, minExtra: 0, nBlocks: Math.max(4, Math.round(p.nBlocks * 0.7)) },
    },
  ];
  for (const rung of rungs) {
    for (let attempt = rung.from; attempt < rung.to; attempt++) {
      const r = mulberry32(
        (seed ^ Math.imul(index + 1, 2654435761) ^ Math.imul(attempt + 1, 40503)) >>>
          0
      );
      const lv = tryGenerate(index, seed, rung.p, r, attempt);
      if (lv && verify(lv).ok) return lv;
    }
  }
  return FALLBACK_LEVEL(index, seed);
}
