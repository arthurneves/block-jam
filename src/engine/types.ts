export type Side = 0 | 1 | 2 | 3; // N, E, S, W

export const DX = [0, 1, 0, -1] as const;
export const DY = [-1, 0, 1, 0] as const;

export interface Gate {
  side: Side;
  start: number;
  len: number;
  color: number;
  ice: number;
}

export interface BlockDef {
  color: number;
  cells: [number, number][];
  arrow: '' | 'H' | 'V';
  ice: number;
}

export interface Move {
  b: number;
  dx: number;
  dy: number;
}

export interface LevelMeta {
  colors: number;
  scrambleSteps: number;
  immediateExits: number;
  attempts: number;
  fill: number;
  par?: number;
  parIsEstimate?: boolean;
  /** Generator that produced the level ('dense-v4' | undefined for legacy). */
  engine?: string;
  /** Verified LOWER BOUND on unit moves before any block can exit (capped BFS, 99 = very deep). Informational. */
  firstExit?: number;
  /** Pieces that could leave without any other piece moving at the start. */
  freeExits?: number;
  /** Blocks removed by the repair loop of the dense generator. */
  blocksRemoved?: number;
}

export interface Level {
  version: number;
  seed: number;
  index: number;
  w: number;
  h: number;
  walls: boolean[];
  gates: Gate[];
  blocks: BlockDef[];
  start: { x: number; y: number }[];
  witness: Move[];
  meta: LevelMeta;
}

export interface State {
  lv: Level;
  x: Int16Array;
  y: Int16Array;
  alive: Uint8Array;
  occ: Int16Array;
  exits: number;
  nAlive: number;
  wild?: Uint8Array;
  blockIce?: Int16Array;
  gateIce?: Int16Array;
  customCells?: ([number, number][] | null)[];
}

export interface UndoStep {
  moves: Move[];
  exited: { b: number; x: number; y: number }[];
  prevExits: number;
  prevNAlive: number;
  prevBlockIce?: Int16Array;
  prevGateIce?: Int16Array;
  prevWild?: Uint8Array;
  prevCustomCells?: ([number, number][] | null)[];
  prevAlive?: Uint8Array;
  prevOcc?: Int16Array;
  prevX?: Int16Array;
  prevY?: Int16Array;
  usedPower?: boolean;
}

export interface Params {
  w: number;
  h: number;
  nBlocks: number;
  nColors: number;
  shapeTier: number;
  walls: number;
  gatesPerColor: [number, number];
  shuffle: number;
  minExtra: number;
  arrowP: number;
  iceBlockP: number;
  iceGateP: number;
  minDist: number;
  // --- dense-pack generator (v4). When fillTarget is undefined the legacy generator is used. ---
  /** Target share of free cells covered by blocks BEFORE the repair loop (final fill is a bit lower). */
  fillTarget?: number;
  minBlocks?: number;
  maxBlocks?: number;
  /** @deprecated unused since v4.1 (first-exit depth is only informational). */
  minFirstExit?: number;
  /** Max pieces that may leave at the start without any other piece moving (default 1). */
  maxFreeExits?: number;
  /** Max legal unit moves per piece at the start (tight boards). */
  maxLegalPerBlock?: number;
  /** Min unit moves before a second piece can leave (heuristic upper bound; capped search). */
  minSecondExit?: number;
  /** Deterministic cap of search expansions per generate() call; when exhausted the legacy generator is used. */
  nodeBudget?: number;
  /** When the stuck pieces are at most this share of the board they are dropped at once (default 0.3). */
  pruneAllRatio?: number;
  /** Repair loop may drop at most (1 - minKeepRatio) of the packed blocks. */
  minKeepRatio?: number;
  maxRepairs?: number;
  witnessCap?: number;
  firstCap?: number;
}

export interface VerifyResult {
  ok: boolean;
  reason?: string;
  unitMoves: number;
  immediateExits: number;
}

export interface SolveResult {
  solved: boolean;
  macroMoves: number;
  nodes: number;
}
