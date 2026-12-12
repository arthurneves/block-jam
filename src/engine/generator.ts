import { paramsForLevel } from './director';
import { mulberry32, pick, ri, type Rng } from './rng';
import { applyMove, canExit, canMove, exitGateAt, fits, initState, settle } from './rules';
import { SHAPES } from './shapes';
import { compactWitnessMacroCount, solve } from './solver';
import { DX, DY, type BlockDef, type Gate, type Level, type Move, type Params, type Side, type State } from './types';
import { verify } from './verify';

export const GEN_VERSION = 2;

function mkGates(r: Rng, p: Params, w: number, h: number): Gate[] | null {
  const used: boolean[][] = [
    new Array(w).fill(false),
    new Array(h).fill(false),
    new Array(w).fill(false),
    new Array(h).fill(false),
  ];
  const gates: Gate[] = [];
  // T1: wider gate perimeter budget on large boards so dense blocks keep clear exit lanes
  const budget = (w >= 8 ? 0.72 : 0.48) * 2 * (w + h);

  for (let c = 0; c < p.nColors; c++) {
    let total = 0;
    for (const g of gates) total += g.len;
    const count = total > budget ? 1 : ri(r, p.gatesPerColor[0], p.gatesPerColor[1]);
    for (let k = 0; k < count; k++) {
      let placed = false;
      for (let tries = 0; tries < 48 && !placed; tries++) {
        const side = ri(r, 0, 3) as Side;
        const edgeLen = side % 2 === 0 ? w : h;
        const minLen =
          w >= 8 && k === 0
            ? Math.min(2, edgeLen - 1)
            : p.shapeTier >= 3 && k === 0 && edgeLen >= 6
              ? 2
              : 1;
        const maxLen = Math.min(w >= 9 ? 4 : 3, edgeLen - 1);
        const len = ri(r, Math.min(minLen, maxLen), maxLen);
        const start = ri(r, 0, edgeLen - len);
        let free = true;
        for (let i = start; i < start + len; i++) {
          if (used[side][i]) {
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
  const gates = mkGates(r, p, w, h);
  if (!gates) return null;

  const walls = new Array(w * h).fill(false);
  for (let i = 0; i < p.walls; i++) {
    const wx = w > 4 ? ri(r, 1, w - 2) : ri(r, 0, w - 1);
    const wy = h > 4 ? ri(r, 1, h - 2) : ri(r, 0, h - 1);
    walls[wy * w + wx] = true;
  }
  // Keep gate mouth corridors (depth 0..2) free of walls so dense boards keep open mouths
  for (const g of gates) {
    const depthMax = w >= 8 ? 3 : 2;
    for (let i = 0; i < g.len; i++) {
      for (let d = 0; d < depthMax; d++) {
        const wx = g.side % 2 === 0 ? g.start + i : g.side === 3 ? d : w - 1 - d;
        const wy = g.side % 2 === 0 ? (g.side === 0 ? d : h - 1 - d) : g.start + i;
        if (wx >= 0 && wx < w && wy >= 0 && wy < h) {
          walls[wy * w + wx] = false;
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
    // T1: pack larger 3-4 cell shapes first while board has room, smaller 2-3 cell shapes last
    let tier: number;
    if (p.nBlocks >= 15) {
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
  for (const g of gates) gatesByColor[g.color]?.push(g);

  // T3: incremental check after moving only block `moved` — only `moved` itself or
  // the first blocker in each cardinal ray from `moved`'s vacated cells could gain an exit.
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

  // T2: directed clearing along target gate lanes (up to 4 cells deep, 2-step push aside)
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
              // Try nudging one immediate neighbor blocking occB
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

  const shuffle = (steps: number) => {
    if (live.length === 0) return 0;
    let done = 0;
    let guard = 0;
    const maxGuard = steps * 12;
    while (done < steps && guard++ < maxGuard) {
      const b = live[Math.floor(r() * live.length)];
      const dir = ri(r, 0, 3);
      if (tryStep(b, DX[dir], DY[dir])) done++;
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
        shuffle(Math.max(4, Math.round(p.shuffle * 0.25)));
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
    const stepBudget =
      N >= 12 && b < N - 6
        ? Math.max(5, Math.round(p.shuffle * 0.35))
        : Math.max(8, Math.round(p.shuffle * 0.75));
    shuffle(stepBudget);
    if (anyCapableFull()) return null;
  }

  // Enforce minimum block count proportional to target nBlocks so levels aren't sparse
  const minInserted =
    attempt < 18
      ? Math.max(Math.min(4, p.nBlocks), Math.ceil(p.nBlocks * 0.8))
      : Math.max(Math.min(3, p.nBlocks), Math.ceil(p.nBlocks * 0.65));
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
  const minFill = p.nBlocks >= 15 ? 0.52 : p.nBlocks >= 8 ? 0.42 : 0.3;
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

  // T4: quality gate using compacted witness before bounded solver
  const compacted = compactWitnessMacroCount(lv.witness);
  const extraReq =
    p.minExtra > 0 ? Math.max(2, Math.round(inserted * p.minExtra * 0.45)) : 0;
  const minMacroTarget = inserted + extraReq;
  if (p.minExtra > 0 && compacted < minMacroTarget) {
    return null;
  }

  // Keep solver budget tight so gate stays < 30% of generation time on dense boards
  const solverBudget = inserted >= 15 ? 36 : 90;
  const sr = solve(lv, solverBudget);
  if (p.minExtra > 0 && sr.solved && sr.macroMoves < minMacroTarget) {
    return null;
  }

  if (sr.solved) {
    lv.meta.par = Math.max(inserted, sr.macroMoves);
    lv.meta.parIsEstimate = false;
  } else {
    lv.meta.par = Math.max(inserted, Math.min(compacted, Math.ceil(inserted * 2.2)));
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
    { from: 0, to: 10, p },
    { from: 10, to: 18, p: { ...p, minExtra: p.minExtra * 0.5 } },
    {
      from: 18,
      to: 26,
      p: { ...p, minExtra: 0, nBlocks: Math.max(4, Math.round(p.nBlocks * 0.85)) },
    },
    {
      from: 26,
      to: 34,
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
