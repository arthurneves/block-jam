import balance from '../config/balance.json';
import type { ChestTier } from './chests';

export function calculateStars(moves: number, par: number): 1 | 2 | 3 {
  const p = Math.max(1, par);
  if (moves <= Math.ceil(1.15 * p)) return 3;
  if (moves <= Math.ceil(1.5 * p)) return 2;
  return 1;
}

export function calculateWinCoins(
  levelIndex: number,
  stars: 1 | 2 | 3,
  usedPower: boolean
): { total: number; base: number; starBonus: number; noPowersBonus: number; bossBonus: number } {
  const base = balance.coins.winBase;
  const starBonus = stars * balance.coins.perStar;
  const noPowersBonus = usedPower ? 0 : balance.coins.noPowersBonus;
  const bossBonus = levelIndex % 10 === 0 ? balance.coins.bossBonus : 0;
  return {
    total: base + starBonus + noPowersBonus + bossBonus,
    base,
    starBonus,
    noPowersBonus,
    bossBonus,
  };
}

export function decideVictoryChest(
  levelIndex: number,
  winStreak: number,
  stars: number
): ChestTier {
  if (levelIndex % 10 === 0) return 'gold';
  if (levelIndex % 5 === 0) return 'silver';
  if (stars === 3 && winStreak > 0 && winStreak % 3 === 0) return 'silver';
  return 'wood';
}

export function applyCoinSpend(
  currentCoins: number,
  price: number
): { ok: boolean; coins: number } {
  if (price < 0 || currentCoins < price) {
    return { ok: false, coins: Math.max(0, currentCoins) };
  }
  return { ok: true, coins: currentCoins - price };
}
