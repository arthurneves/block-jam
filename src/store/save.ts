import balance from '../config/balance.json';
import type { BlockStyleId, ConfettiStyleId, SoundPackId } from '../game/palette';
import type { ChestTier, PityCounters, PowerKey } from '../meta/chests';
import { openAppDb, PROFILE_STORE } from './db';

export const CURRENT_SCHEMA_VERSION = 2;

export interface LevelProgressRecord {
  stars: number;
  bestMoves: number;
  noPowers: boolean;
}

export interface PlayerSettings {
  sound: boolean;
  music: boolean;
  reducedMotion: boolean;
  colorblind: boolean;
  dominantHand: 'right' | 'left';
  blockStyle: BlockStyleId;
  confettiStyle: ConfettiStyleId;
  soundPack: SoundPackId;
}

export interface SaveProfile {
  schemaVersion: number;
  profileSeed: number;
  highestLevel: number;
  coins: number;
  powers: Record<PowerKey, number>;
  progress: Record<number, LevelProgressRecord>;
  unlockedWorlds: number[];
  chestQueue: ChestTier[];
  chestsOpened: number;
  pity: PityCounters;
  winStreak: number;
  collection: string[];
  unlockedCosmetics: {
    blockStyle: BlockStyleId[];
    confettiStyle: ConfettiStyleId[];
    soundPack: SoundPackId[];
  };
  dailyCompleted: string[];
  dailyStreak: number;
  lastDailyDate: string | null;
  lastBackupAt: number;
  settings: PlayerSettings;
}

const STORAGE_KEY = 'block_jam_save_v1';
const STORAGE_BACKUP_KEY = 'block_jam_save_backup';

export function createInitialProfile(): SaveProfile {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    profileSeed: 20261211,
    highestLevel: 1,
    coins: 100,
    powers: {
      hint: balance.powers.hint.initialStock,
      hammer: balance.powers.hammer.initialStock,
      vacuum: balance.powers.vacuum.initialStock,
      rocket: balance.powers.rocket.initialStock,
      masterKey: balance.powers.masterKey.initialStock,
    },
    progress: {},
    unlockedWorlds: [1],
    chestQueue: [],
    chestsOpened: 0,
    pity: { rare: 0, epic: 0, legendary: 0 },
    winStreak: 0,
    collection: [],
    unlockedCosmetics: {
      blockStyle: ['wood'],
      confettiStyle: ['classic'],
      soundPack: ['marimba'],
    },
    dailyCompleted: [],
    dailyStreak: 0,
    lastDailyDate: null,
    lastBackupAt: Date.now(),
    settings: {
      sound: true,
      music: false,
      reducedMotion:
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
      colorblind: true,
      dominantHand: 'right',
      blockStyle: 'wood',
      confettiStyle: 'classic',
      soundPack: 'marimba',
    },
  };
}

/** Migrates any saved profile from schema v1 (or partial) to CURRENT_SCHEMA_VERSION without losing progress. */
export function migrateProfile(raw: unknown): SaveProfile {
  const def = createInitialProfile();
  if (!raw || typeof raw !== 'object') return def;
  const p = raw as Partial<SaveProfile>;

  const migrated: SaveProfile = {
    ...def,
    ...p,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    coins: Math.max(0, Number(p.coins ?? def.coins)),
    highestLevel: Math.max(1, Number(p.highestLevel ?? def.highestLevel)),
    powers: {
      hint: Math.max(0, Number(p.powers?.hint ?? def.powers.hint)),
      hammer: Math.max(0, Number(p.powers?.hammer ?? def.powers.hammer)),
      vacuum: Math.max(0, Number(p.powers?.vacuum ?? def.powers.vacuum)),
      rocket: Math.max(0, Number(p.powers?.rocket ?? def.powers.rocket)),
      masterKey: Math.max(0, Number(p.powers?.masterKey ?? def.powers.masterKey)),
    },
    pity: {
      rare: Math.max(0, Number(p.pity?.rare ?? 0)),
      epic: Math.max(0, Number(p.pity?.epic ?? 0)),
      legendary: Math.max(0, Number(p.pity?.legendary ?? 0)),
    },
    progress: p.progress && typeof p.progress === 'object' ? { ...p.progress } : {},
    unlockedWorlds: Array.isArray(p.unlockedWorlds) && p.unlockedWorlds.length > 0 ? p.unlockedWorlds : [1],
    chestQueue: Array.isArray(p.chestQueue) ? p.chestQueue : [],
    collection: Array.isArray(p.collection) ? p.collection : [],
    dailyCompleted: Array.isArray(p.dailyCompleted) ? p.dailyCompleted : [],
    unlockedCosmetics: {
      blockStyle: p.unlockedCosmetics?.blockStyle ?? def.unlockedCosmetics.blockStyle,
      confettiStyle: p.unlockedCosmetics?.confettiStyle ?? def.unlockedCosmetics.confettiStyle,
      soundPack: p.unlockedCosmetics?.soundPack ?? def.unlockedCosmetics.soundPack,
    },
    settings: { ...def.settings, ...(p.settings ?? {}) },
  };
  return migrated;
}

export async function loadProfile(): Promise<SaveProfile> {
  try {
    const db = await openAppDb();
    if (db) {
      const val = await new Promise<SaveProfile | null>((resolve) => {
        const tx = db.transaction(PROFILE_STORE, 'readonly');
        const store = tx.objectStore(PROFILE_STORE);
        const req = store.get('main');
        req.onsuccess = () => resolve((req.result as SaveProfile) ?? null);
        req.onerror = () => resolve(null);
      });
      if (val && typeof val.schemaVersion === 'number' && val.schemaVersion >= 1) {
        db.close();
        return migrateProfile(val);
      }
      const prevVal = await new Promise<SaveProfile | null>((resolve) => {
        const tx = db.transaction(PROFILE_STORE, 'readonly');
        const req = tx.objectStore(PROFILE_STORE).get('prev');
        req.onsuccess = () => resolve((req.result as SaveProfile) ?? null);
        req.onerror = () => resolve(null);
      });
      db.close();
      if (prevVal && typeof prevVal.schemaVersion === 'number' && prevVal.schemaVersion >= 1) {
        return migrateProfile(prevVal);
      }
    }
  } catch {
    // fallback to localStorage
  }

  for (const key of [STORAGE_KEY, STORAGE_BACKUP_KEY]) {
    try {
      const raw = localStorage.getItem(key);
      if (raw) {
        const parsed = JSON.parse(raw) as SaveProfile;
        if (parsed && typeof parsed.schemaVersion === 'number' && parsed.schemaVersion >= 1) {
          return migrateProfile(parsed);
        }
      }
    } catch {
      // try backup slot
    }
  }
  return createInitialProfile();
}

export async function saveProfile(profile: SaveProfile): Promise<void> {
  const normalized = migrateProfile(profile);
  const serialized = JSON.stringify(normalized);
  try {
    const existing = localStorage.getItem(STORAGE_KEY);
    if (existing) localStorage.setItem(STORAGE_BACKUP_KEY, existing);
    localStorage.setItem(STORAGE_KEY, serialized);
  } catch {
    // ignore quota errors
  }

  try {
    const db = await openAppDb();
    if (db) {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(PROFILE_STORE, 'readwrite');
        const store = tx.objectStore(PROFILE_STORE);
        const getReq = store.get('main');
        getReq.onsuccess = () => {
          if (getReq.result) {
            store.put(getReq.result, 'prev');
          }
          store.put(normalized, 'main');
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
      db.close();
    }
  } catch {
    // ignore
  }
}

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

export async function checkPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persisted) return false;
  try {
    return await navigator.storage.persisted();
  } catch {
    return false;
  }
}

export function exportProfileBackup(profile: SaveProfile): string {
  const payload = {
    app: 'block-jam',
    schemaVersion: profile.schemaVersion,
    exportedAt: new Date().toISOString(),
    profile,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseProfileBackup(jsonText: string): SaveProfile | null {
  try {
    const parsed = JSON.parse(jsonText) as {
      app?: string;
      schemaVersion?: number;
      profile?: SaveProfile;
    };
    if (
      parsed?.app !== 'block-jam' ||
      typeof parsed?.schemaVersion !== 'number' ||
      parsed.schemaVersion < 1 ||
      !parsed.profile
    ) {
      return null;
    }
    return migrateProfile(parsed.profile);
  } catch {
    return null;
  }
}
