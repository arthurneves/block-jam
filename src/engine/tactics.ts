import { applyMove, initState, settle } from './rules';
import { DX, DY, type Level, type State } from './types';

export interface TacticReport {
  index: number;
  blocks: number;
  colors: number;
  /** Pairs of colors whose pieces sit in each other's gate lane at the start (mutual block). */
  locks: number;
  /** Longer cycles (3 or more colors) in the lane-blocking graph. */
  cycles: number;
  /** Longest chain of colors where each one is blocked by the next (edges). */
  chain: number;
  /** Moves of the witness where a piece goes farther from its own gate before leaving. */
  retreats: number;
  /** Pieces and gates that carry ice. */
  ice: number;
  /** Moves in the witness once consecutive moves of the same piece are merged. */
  macros: number;
}

const mouth = (side: number, i: number, w: number, h: number): [number, number] =>
  side % 2 === 0 ? [i, side === 0 ? 0 : h - 1] : [side === 3 ? 0 : w - 1, i];

/** Color c depends on color d when a d-piece sits in the lane in front of c's gate at the start. */
function laneGraph(lv: Level): Map<number, Set<number>> {
  const s = initState(lv);
  const g = new Map<number, Set<number>>();
  for (const gate of lv.gates) {
    const deps = g.get(gate.color) ?? new Set<number>();
    for (let i = gate.start; i < gate.start + gate.len; i++) {
      let [px, py] = mouth(gate.side, i, lv.w, lv.h);
      while (px >= 0 && py >= 0 && px < lv.w && py < lv.h) {
        const o = s.occ[py * lv.w + px];
        if (o >= 0 && lv.blocks[o].color !== gate.color) deps.add(lv.blocks[o].color);
        px -= DX[gate.side];
        py -= DY[gate.side];
      }
    }
    g.set(gate.color, deps);
  }
  return g;
}

function analyseGraph(g: Map<number, Set<number>>): { locks: number; cycles: number; chain: number } {
  const nodes = [...g.keys()];
  let locks = 0;
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      if (g.get(nodes[i])?.has(nodes[j]) && g.get(nodes[j])?.has(nodes[i])) locks++;
    }
  }
  let chain = 0;
  const longest = (cur: number, path: number[]): void => {
    if (path.length - 1 > chain) chain = path.length - 1;
    for (const nx of g.get(cur) ?? []) {
      if (!path.includes(nx)) longest(nx, [...path, nx]);
    }
  };
  for (const n of nodes) longest(n, [n]);
  let cycles = 0;
  const loops = (start: number, cur: number, path: number[]): void => {
    for (const nx of g.get(cur) ?? []) {
      if (nx === start && path.length >= 3) cycles++;
      else if (nx > start && !path.includes(nx)) loops(start, nx, [...path, nx]);
    }
  };
  for (const n of nodes) loops(n, n, [n]);
  return { locks, cycles, chain };
}

function countWitness(lv: Level): { retreats: number; macros: number } {
  const gateOf = new Map(lv.gates.map((g) => [g.color, g]));
  const dist = (s: State, b: number): number => {
    const g = gateOf.get(lv.blocks[b].color);
    if (!g) return 0;
    const [ax, ay] = mouth(g.side, g.start + (g.len - 1) / 2, lv.w, lv.h);
    return Math.abs(s.x[b] - ax) + Math.abs(s.y[b] - ay);
  };
  const s = initState(lv);
  settle(s);
  const w = lv.witness;
  let retreats = 0;
  let macros = 0;
  let i = 0;
  while (i < w.length) {
    const b = w[i].b;
    if (!s.alive[b]) {
      i++;
      continue;
    }
    const before = dist(s, b);
    macros++;
    while (i < w.length && w[i].b === b && s.alive[b]) {
      applyMove(s, b, w[i].dx, w[i].dy);
      settle(s);
      i++;
    }
    if (s.alive[b] && dist(s, b) > before) retreats++;
  }
  return { retreats, macros };
}

export function analyseTactics(lv: Level): TacticReport {
  const { locks, cycles, chain } = analyseGraph(laneGraph(lv));
  const { retreats, macros } = countWitness(lv);
  let ice = 0;
  for (const b of lv.blocks) if (b.ice > 0) ice++;
  for (const g of lv.gates) if (g.ice > 0) ice++;
  return {
    index: lv.index,
    blocks: lv.blocks.length,
    colors: lv.gates.length,
    locks,
    cycles,
    chain,
    retreats,
    ice,
    macros,
  };
}
