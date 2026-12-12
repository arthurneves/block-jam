import type { Level } from '../engine';

export const DB_NAME = 'block-jam-db';
export const DB_VERSION = 2;
export const PROFILE_STORE = 'profile';
export const LEVELS_STORE = 'levels';
const MAX_CACHED_LEVELS = 200;

export interface CachedLevelRecord {
  key: string;
  level: Level;
  savedAt: number;
}

export function openAppDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(PROFILE_STORE)) {
          db.createObjectStore(PROFILE_STORE);
        }
        if (!db.objectStoreNames.contains(LEVELS_STORE)) {
          const store = db.createObjectStore(LEVELS_STORE, { keyPath: 'key' });
          store.createIndex('savedAt', 'savedAt', { unique: false });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function getCachedLevelIdb(key: string): Promise<Level | null> {
  try {
    const db = await openAppDb();
    if (!db) return null;
    const rec = await new Promise<CachedLevelRecord | null>((resolve) => {
      const tx = db.transaction(LEVELS_STORE, 'readonly');
      const req = tx.objectStore(LEVELS_STORE).get(key);
      req.onsuccess = () => resolve((req.result as CachedLevelRecord) ?? null);
      req.onerror = () => resolve(null);
    });
    db.close();
    return rec?.level ?? null;
  } catch {
    return null;
  }
}

export async function putCachedLevelIdb(key: string, level: Level): Promise<void> {
  try {
    const db = await openAppDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      const tx = db.transaction(LEVELS_STORE, 'readwrite');
      const store = tx.objectStore(LEVELS_STORE);
      store.put({ key, level, savedAt: Date.now() } satisfies CachedLevelRecord);
      const countReq = store.count();
      countReq.onsuccess = () => {
        const total = countReq.result;
        if (total > MAX_CACHED_LEVELS) {
          let toDelete = total - MAX_CACHED_LEVELS;
          const idx = store.index('savedAt');
          const curReq = idx.openCursor();
          curReq.onsuccess = () => {
            const cursor = curReq.result;
            if (cursor && toDelete > 0) {
              cursor.delete();
              toDelete--;
              cursor.continue();
            }
          };
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    db.close();
  } catch {
    // ignore storage failures
  }
}
