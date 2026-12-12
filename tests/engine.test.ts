import { describe, expect, it } from 'vitest';
import {
  applyHammerOnBlock,
  applyMasterKey,
  applyMove,
  applyRocketCell,
  applyVacuumColor,
  canExit,
  canExitAtBorder,
  canMove,
  createSnapshot,
  exitBlockAtBorder,
  generate,
  initPlayState,
  initState,
  mulberry32,
  restoreSnapshot,
  settle,
  verify,
  type Level,
} from '../src/engine';
import { createChestRng, rollChest } from '../src/meta/chests';
import { dailyLevelIndex, dailySeedForDate } from '../src/meta/daily';
import { applyCoinSpend, calculateStars, calculateWinCoins, decideVictoryChest } from '../src/meta/economy';
import {
  CURRENT_SCHEMA_VERSION,
  exportProfileBackup,
  migrateProfile,
  parseProfileBackup,
} from '../src/store/save';

function simpleBoard(overrides: Partial<Level>): Level {
  return {
    version: 2,
    seed: 1,
    index: 1,
    w: 5,
    h: 5,
    walls: new Array(25).fill(false),
    gates: [],
    blocks: [],
    start: [],
    witness: [],
    meta: { colors: 1, scrambleSteps: 0, immediateExits: 0, attempts: 1, fill: 0.08 },
    ...overrides,
  };
}

describe('Block Jam pure rules engine (docs/08 §3 + border-exit)', () => {
  it('generates and verifies levels 1..30 deterministically with zero failures', () => {
    for (let idx = 1; idx <= 30; idx++) {
      const a = generate(idx, 20261211);
      const b = generate(idx, 20261211);
      expect(verify(a).ok).toBe(true);
      expect(a).toEqual(b);
    }
  });

  it('AC-GEN-03 & AC-GEN-04: handles extreme seeds without throwing and keeps levels 1-2 gentle', () => {
    for (const seed of [0, -1, 0xffffffff, 123456789]) {
      const lv1 = generate(1, seed);
      const lv2 = generate(2, seed);
      expect(verify(lv1).ok).toBe(true);
      expect(verify(lv2).ok).toBe(true);
      expect(lv1.meta.par).toBeLessThanOrEqual(lv1.blocks.length + 1);
      expect(lv2.meta.par).toBeLessThanOrEqual(lv2.blocks.length + 1);
    }
  });

  it('1. 1x1 block in open gate lane exits under settle()', () => {
    const lv = simpleBoard({
      gates: [{ side: 0, start: 2, len: 1, color: 0, ice: 0 }],
      blocks: [{ color: 0, cells: [[0, 0]], arrow: '', ice: 0 }],
      start: [{ x: 2, y: 0 }],
    });
    const s = initState(lv);
    expect(canExit(s, 0)).toBe(0);
    expect(settle(s)).toEqual([0]);
    expect(s.nAlive).toBe(0);
  });

  it('Border-exit rule: block 1-2 cells away from gate does NOT exit until flush at border', () => {
    const lv = simpleBoard({
      gates: [{ side: 0, start: 2, len: 1, color: 0, ice: 0 }],
      blocks: [{ color: 0, cells: [[0, 0]], arrow: '', ice: 0 }],
      start: [{ x: 2, y: 2 }],
    });
    const s = initPlayState(lv);
    expect(canExitAtBorder(s, 0)).toBe(-1);
    expect(exitBlockAtBorder(s, 0)).toBe(-1);
    applyMove(s, 0, 0, -1);
    expect(canExitAtBorder(s, 0)).toBe(-1);
    expect(exitBlockAtBorder(s, 0)).toBe(-1);
    applyMove(s, 0, 0, -1);
    expect(canExitAtBorder(s, 0)).toBe(0);
    expect(exitBlockAtBorder(s, 0)).toBe(0);
    expect(s.nAlive).toBe(0);
  });

  it('2. domino width 2 cannot exit through gate length 1', () => {
    const lv = simpleBoard({
      gates: [{ side: 0, start: 1, len: 1, color: 0, ice: 0 }],
      blocks: [{ color: 0, cells: [[0, 0], [1, 0]], arrow: '', ice: 0 }],
      start: [{ x: 1, y: 0 }],
    });
    const s = initState(lv);
    expect(canExit(s, 0)).toBe(-1);
    expect(canExitAtBorder(s, 0)).toBe(-1);
  });

  it('3. arrow H block forbids vertical movement', () => {
    const lv = simpleBoard({
      gates: [{ side: 0, start: 0, len: 2, color: 0, ice: 0 }],
      blocks: [{ color: 0, cells: [[0, 0], [1, 0]], arrow: 'H', ice: 0 }],
      start: [{ x: 2, y: 2 }],
    });
    const s = initState(lv);
    expect(canMove(s, 0, 1, 0)).toBe(true);
    expect(canMove(s, 0, 0, -1)).toBe(false);
    expect(canMove(s, 0, 0, 1)).toBe(false);
  });

  it('4 & 8. iced block with N=2 cannot move/exit until 2 exits occur', () => {
    const lv = simpleBoard({
      gates: [{ side: 0, start: 0, len: 1, color: 0, ice: 0 }],
      blocks: [{ color: 0, cells: [[0, 0]], arrow: '', ice: 2 }],
      start: [{ x: 0, y: 1 }],
    });
    const s = initState(lv);
    expect(canMove(s, 0, 0, -1)).toBe(false);
    expect(canExitAtBorder(s, 0)).toBe(-1);
    s.exits = 2;
    expect(canMove(s, 0, 0, -1)).toBe(true);
  });

  it('5 & 6. deterministic cascade exits and exact undo restoration (200-step loop)', () => {
    const lv = simpleBoard({
      gates: [
        { side: 0, start: 0, len: 1, color: 0, ice: 0 },
        { side: 0, start: 2, len: 1, color: 1, ice: 0 },
      ],
      blocks: [
        { color: 0, cells: [[0, 0]], arrow: '', ice: 0 },
        { color: 1, cells: [[0, 0]], arrow: '', ice: 0 },
      ],
      start: [
        { x: 1, y: 2 },
        { x: 2, y: 2 },
      ],
    });
    const s = initPlayState(lv);
    const snap = createSnapshot(s);
    for (let step = 0; step < 200; step++) {
      applyMove(s, 0, -1, 0);
      settle(s);
      expect(s.nAlive).toBe(0);
      restoreSnapshot(s, snap);
      expect(s.nAlive).toBe(2);
      expect(s.x[0]).toBe(1);
      expect(s.exits).toBe(0);
    }
  });

  it('AC-06: powers (hammer, vacuum, rocket, masterKey) update PlayState cleanly', () => {
    const lv = simpleBoard({
      gates: [{ side: 0, start: 0, len: 1, color: 1, ice: 0 }],
      blocks: [
        { color: 0, cells: [[0, 0], [1, 0]], arrow: '', ice: 1 },
        { color: 0, cells: [[0, 0]], arrow: '', ice: 0 },
      ],
      start: [{ x: 0, y: 0 }, { x: 3, y: 3 }],
    });
    const s = initPlayState(lv);
    expect(applyHammerOnBlock(s, 0)?.kind).toBe('thaw');
    expect(s.blockIce?.[0]).toBe(0);
    expect(applyMasterKey(s, 0)).toEqual([]);
    expect(canExitAtBorder(s, 0)).toBe(-1); // 2-wide cannot exit 1-wide gate
    expect(applyRocketCell(s, 0, 1, 0)?.destroyedBlock).toBe(false);
    expect(canExitAtBorder(s, 0)).toBe(0); // now 1-wide wild block fits gate 0!
    expect(applyVacuumColor(s, 0)).toEqual([0, 1]);
    expect(s.nAlive).toBe(0);
  });

  it('7. out-of-bounds step and wall collision are rejected', () => {
    const walls = new Array(25).fill(false);
    walls[1 * 5 + 1] = true;
    const lv = simpleBoard({
      walls,
      gates: [{ side: 0, start: 2, len: 1, color: 0, ice: 0 }],
      blocks: [{ color: 0, cells: [[0, 0]], arrow: '', ice: 0 }],
      start: [{ x: 0, y: 1 }],
    });
    const s = initState(lv);
    expect(canMove(s, 0, -1, 0)).toBe(false);
    expect(canMove(s, 0, 1, 0)).toBe(false);
  });

  it('9. iced gate with N=3 stays closed until 3 exits occur', () => {
    const lv = simpleBoard({
      gates: [{ side: 0, start: 2, len: 1, color: 0, ice: 3 }],
      blocks: [{ color: 0, cells: [[0, 0]], arrow: '', ice: 0 }],
      start: [{ x: 2, y: 0 }],
    });
    const s = initState(lv);
    expect(canExitAtBorder(s, 0)).toBe(-1);
    s.exits = 2;
    expect(canExitAtBorder(s, 0)).toBe(-1);
    s.exits = 3;
    expect(canExitAtBorder(s, 0)).toBe(0);
  });

  it('10. verify() rejects illegal witness move and incomplete witness', () => {
    const lvIllegal = simpleBoard({
      gates: [{ side: 0, start: 0, len: 1, color: 0, ice: 0 }],
      blocks: [{ color: 0, cells: [[0, 0]], arrow: '', ice: 0 }],
      start: [{ x: 0, y: 0 }],
      witness: [{ b: 0, dx: -1, dy: 0 }],
    });
    expect(verify(lvIllegal).ok).toBe(false);

    const lvIncomplete = simpleBoard({
      gates: [{ side: 0, start: 0, len: 1, color: 0, ice: 0 }],
      blocks: [{ color: 0, cells: [[0, 0]], arrow: '', ice: 0 }],
      start: [{ x: 3, y: 3 }],
      witness: [{ b: 0, dx: -1, dy: 0 }],
    });
    expect(verify(lvIncomplete).ok).toBe(false);
  });
});

describe('Chest Pity & Economy (100,000 simulated draws)', () => {
  it('enforces rare<=8, epic<=25, legendary<=80 across 100,000 draws and keeps deterministic RNG', () => {
    let counters = { rare: 0, epic: 0, legendary: 0 };
    const rng = createChestRng(20261211, 0);
    const counts = { common: 0, rare: 0, epic: 0, legendary: 0 };

    for (let i = 0; i < 100000; i++) {
      const res = rollChest('wood', counters, rng, []);
      counters = res.newCounters;
      counts[res.highestRarity]++;
      expect(counters.rare).toBeLessThan(8);
      expect(counters.epic).toBeLessThan(25);
      expect(counters.legendary).toBeLessThan(80);
    }

    expect(counts.rare).toBeGreaterThan(5000);
    expect(counts.epic).toBeGreaterThan(2000);
    expect(counts.legendary).toBeGreaterThanOrEqual(1250);

    const r1 = rollChest('silver', { rare: 0, epic: 0, legendary: 0 }, mulberry32(99), []);
    const r2 = rollChest('silver', { rare: 0, epic: 0, legendary: 0 }, mulberry32(99), []);
    expect(r1).toEqual(r2);
  });

  it('prevents negative coin balance and awards correct chest tiers', () => {
    expect(applyCoinSpend(50, 120)).toEqual({ ok: false, coins: 50 });
    expect(applyCoinSpend(150, 120)).toEqual({ ok: true, coins: 30 });
    expect(calculateStars(5, 5)).toBe(3);
    expect(calculateWinCoins(10, 3, false).bossBonus).toBeGreaterThan(0);
    expect(decideVictoryChest(10, 1, 3)).toBe('gold');
    expect(decideVictoryChest(5, 1, 2)).toBe('silver');
    expect(decideVictoryChest(4, 3, 3)).toBe('silver');
    expect(decideVictoryChest(4, 1, 2)).toBe('wood');
  });

  it('produces identical daily seed & level index for the same date', () => {
    expect(dailySeedForDate('2026-12-12')).toBe(dailySeedForDate('2026-12-12'));
    expect(dailyLevelIndex('2026-12-12')).toBe(dailyLevelIndex('2026-12-12'));
    expect(dailySeedForDate('2026-12-12')).not.toBe(dailySeedForDate('2026-12-13'));
  });

  it('migrates v1 save profile to v2 and roundtrips export/import backup cleanly', () => {
    const v1 = {
      schemaVersion: 1,
      profileSeed: 999,
      highestLevel: 14,
      coins: 420,
      progress: { 1: { stars: 3, bestMoves: 3, noPowers: true } },
    };
    const migrated = migrateProfile(v1);
    expect(migrated.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    expect(migrated.highestLevel).toBe(14);
    expect(migrated.coins).toBe(420);
    expect(migrated.progress[1].stars).toBe(3);

    const exported = exportProfileBackup(migrated);
    const restored = parseProfileBackup(exported);
    expect(restored).not.toBeNull();
    expect(restored?.coins).toBe(420);
    expect(restored?.progress[1]).toEqual({ stars: 3, bestMoves: 3, noPowers: true });
  });
});
