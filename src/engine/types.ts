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
