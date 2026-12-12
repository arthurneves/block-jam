import {
  compactWitnessMacroCount,
  generate,
  paramsForLevel,
  solve,
  verify,
  type Level,
  type Params,
} from '../engine';

export interface GenRequest {
  id: number;
  index: number;
  seed: number;
  mode?: 'campaign' | 'daily' | 'zen';
  params?: Params;
  customParams?: Params;
}

export interface GenResponse {
  id: number;
  level: Level;
  par: number;
  parIsEstimate: boolean;
}

self.onmessage = (event: MessageEvent<GenRequest>) => {
  const { id, index, seed, params, customParams } = event.data;
  const effectiveParams = params ?? customParams ?? paramsForLevel(index);
  let level = generate(index, seed, effectiveParams);
  if (!verify(level).ok) {
    level = generate(index, (seed + 1) >>> 0, effectiveParams);
  }
  let par = level.meta.par;
  let parIsEstimate = Boolean(level.meta.parIsEstimate);
  if (par === undefined) {
    const sr = solve(level, 350);
    if (sr.solved) {
      par = Math.max(level.blocks.length, sr.macroMoves);
      parIsEstimate = false;
    } else {
      const compacted = compactWitnessMacroCount(level.witness);
      par = Math.max(
        level.blocks.length,
        Math.min(compacted || level.blocks.length * 2, Math.ceil(level.blocks.length * 2.2))
      );
      parIsEstimate = true;
    }
    level.meta.par = par;
    level.meta.parIsEstimate = parIsEstimate;
  }
  const resp: GenResponse = { id, level, par, parIsEstimate };
  self.postMessage(resp);
};
