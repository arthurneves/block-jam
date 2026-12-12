import balance from '../config/balance.json';
import { mulberry32, type Rng } from '../engine/rng';
import type { BlockStyleId, ConfettiStyleId, SoundPackId } from '../game/palette';

export type ChestTier = 'wood' | 'silver' | 'gold' | 'daily';
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary';
export type PowerKey = 'hint' | 'hammer' | 'vacuum' | 'rocket' | 'masterKey';

export interface PityCounters {
  rare: number;
  epic: number;
  legendary: number;
}

export interface ChestRewardItem {
  kind: 'coins' | 'power' | 'collection' | 'cosmetic';
  label: string;
  rarity: Rarity;
  amount?: number;
  power?: PowerKey;
  pieceId?: string;
  duplicateCoins?: number;
  cosmeticType?: 'blockStyle' | 'confettiStyle' | 'soundPack';
  cosmeticId?: string;
}

export interface ChestRollResult {
  tier: ChestTier;
  highestRarity: Rarity;
  items: ChestRewardItem[];
  newCounters: PityCounters;
}

export const COLLECTION_PIECES: { id: string; name: string; album: string; stars: number }[] = [
  { id: 'c1', name: 'Cubo de Carvalho', album: 'Marcenaria', stars: 1 },
  { id: 'c2', name: 'Esquadro Dourado', album: 'Marcenaria', stars: 2 },
  { id: 'c3', name: 'Formão Encantado', album: 'Marcenaria', stars: 3 },
  { id: 'c4', name: 'Bala de Hortelã', album: 'Doceria', stars: 1 },
  { id: 'c5', name: 'Torre de Caramelo', album: 'Doceria', stars: 2 },
  { id: 'c6', name: 'Cristal de Gelo', album: 'Ártico', stars: 3 },
  { id: 'c7', name: 'Estrela Polar', album: 'Ártico', stars: 4 },
  { id: 'c8', name: 'Prisma Neon', album: 'Arco-íris', stars: 4 },
  { id: 'c9', name: 'Coroa do Bloco', album: 'Realeza', stars: 5 },
  { id: 'c10', name: 'Chave Ancestral', album: 'Realeza', stars: 3 },
  { id: 'c11', name: 'Bússola Solar', album: 'Deserto', stars: 2 },
  { id: 'c12', name: 'Pérola do Abismo', album: 'Oceano', stars: 5 },
];

const POWER_POOL: { key: PowerKey; label: string }[] = [
  { key: 'hint', label: 'Dica Extra' },
  { key: 'hammer', label: 'Martelo' },
  { key: 'rocket', label: 'Foguete' },
  { key: 'vacuum', label: 'Aspirador de Cor' },
  { key: 'masterKey', label: 'Chave-Mestra' },
];

const COSMETIC_POOL: {
  type: 'blockStyle' | 'confettiStyle' | 'soundPack';
  id: BlockStyleId | ConfettiStyleId | SoundPackId;
  label: string;
}[] = [
  { type: 'blockStyle', id: 'jelly', label: 'Peças Geleia' },
  { type: 'blockStyle', id: 'neon', label: 'Peças Neon' },
  { type: 'blockStyle', id: 'crystal', label: 'Peças Cristal' },
  { type: 'blockStyle', id: 'pixel', label: 'Peças Pixel' },
  { type: 'blockStyle', id: 'gold', label: 'Peças Ouro' },
  { type: 'confettiStyle', id: 'stars', label: 'Confete Estrelas' },
  { type: 'confettiStyle', id: 'petals', label: 'Confete Pétalas' },
  { type: 'confettiStyle', id: 'gold', label: 'Confete Dourado' },
  { type: 'soundPack', id: 'bell', label: 'Som Sino' },
  { type: 'soundPack', id: 'chiptune', label: 'Som Chiptune' },
  { type: 'soundPack', id: 'wood', label: 'Som Madeira' },
];

const RARITY_ORDER: Record<Rarity, number> = {
  common: 0,
  rare: 1,
  epic: 2,
  legendary: 3,
};

function rollRarity(counters: PityCounters, rng: Rng, boost = 0): { rarity: Rarity; next: PityCounters } {
  const next: PityCounters = {
    rare: counters.rare + 1,
    epic: counters.epic + 1,
    legendary: counters.legendary + 1,
  };

  const r = rng();
  const legHit = next.legendary >= balance.rarity.legendaryPity || r < balance.rarity.legendaryBase + boost * 0.02;
  if (legHit) {
    next.legendary = 0;
    next.epic = 0;
    next.rare = 0;
    return { rarity: 'legendary', next };
  }

  const epicHit = next.epic >= balance.rarity.epicPity || r < balance.rarity.epicBase + boost * 0.06;
  if (epicHit) {
    next.epic = 0;
    next.rare = 0;
    return { rarity: 'epic', next };
  }

  const rareHit = next.rare >= balance.rarity.rarePity || r < balance.rarity.rareBase + boost * 0.15;
  if (rareHit) {
    next.rare = 0;
    return { rarity: 'rare', next };
  }

  return { rarity: 'common', next };
}

export function createChestRng(profileSeed: number, chestsOpened: number): Rng {
  return mulberry32((profileSeed ^ Math.imul(chestsOpened + 1, 2654435761)) >>> 0);
}

export function rollChest(
  tier: ChestTier,
  counters: PityCounters,
  rng: Rng,
  ownedCollection: string[] = []
): ChestRollResult {
  const cfg = balance.chests[tier];
  const boost = tier === 'gold' ? 2 : tier === 'silver' || tier === 'daily' ? 1 : 0;
  const { rarity, next } = rollRarity(counters, rng, boost);

  const items: ChestRewardItem[] = [];
  let highest: Rarity = rarity;

  // Coins
  const coins =
    cfg.coinsMin + Math.floor(rng() * (cfg.coinsMax - cfg.coinsMin + 1));
  const bonusMult = rarity === 'legendary' ? 2 : rarity === 'epic' ? 1.5 : 1;
  items.push({
    kind: 'coins',
    label: `${Math.round(coins * bonusMult)} Moedas`,
    rarity: 'common',
    amount: Math.round(coins * bonusMult),
  });

  // Powers
  const powerCount = 'powerCount' in cfg ? (cfg.powerCount as number) : 1;
  if (rng() < cfg.powerChance) {
    for (let i = 0; i < powerCount; i++) {
      const p = POWER_POOL[Math.floor(rng() * POWER_POOL.length)];
      items.push({
        kind: 'power',
        label: p.label,
        rarity: p.key === 'masterKey' || p.key === 'vacuum' ? 'rare' : 'common',
        power: p.key,
        amount: 1,
      });
    }
  }

  // Collection piece
  if (rng() < cfg.collectionChance) {
    const piece = COLLECTION_PIECES[Math.floor(rng() * COLLECTION_PIECES.length)];
    const isDup = ownedCollection.includes(piece.id);
    const pieceRarity: Rarity =
      piece.stars >= 5 ? 'legendary' : piece.stars === 4 ? 'epic' : piece.stars >= 2 ? 'rare' : 'common';
    if (RARITY_ORDER[pieceRarity] > RARITY_ORDER[highest]) highest = pieceRarity;
    items.push({
      kind: 'collection',
      label: isDup ? `${piece.name} (Repetida +35 moedas)` : piece.name,
      rarity: pieceRarity,
      pieceId: piece.id,
      duplicateCoins: isDup ? 35 : 0,
    });
  }

  // Cosmetic bonus
  if (rng() < cfg.cosmeticChance || rarity === 'legendary') {
    const cos = COSMETIC_POOL[Math.floor(rng() * COSMETIC_POOL.length)];
    if (RARITY_ORDER['epic'] > RARITY_ORDER[highest]) highest = 'epic';
    items.push({
      kind: 'cosmetic',
      label: cos.label,
      rarity: 'epic',
      cosmeticType: cos.type,
      cosmeticId: cos.id,
    });
  }

  return {
    tier,
    highestRarity: highest,
    items,
    newCounters: next,
  };
}
