import type { Level } from '../engine';

/** Adventure levels are pre-built with this fixed seed so every device plays the exact same level N. */
export const ADVENTURE_SEED = 20261211;

export interface PrebuiltFile {
  genVersion: number;
  index: number;
  seed: number;
  level: Level;
}

export const prebuiltFileName = (index: number): string => `${String(index).padStart(4, '0')}.json`;
