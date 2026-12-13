import { GEN_VERSION, generate, paramsForLevel, verify, type Level, type Params } from '../engine';
import { ADVENTURE_SEED, prebuiltFileName, type PrebuiltFile } from '../config/prebuilt';
import { getCachedLevelIdb, putCachedLevelIdb } from '../store/db';
import type { GenRequest, GenResponse } from '../worker/gen.worker';

const memoryCache = new Map<string, Level>();

/** Heavy boards can take several seconds in the worker; only after this long do we use the fast legacy generator. */
const WORKER_TIMEOUT_MS = 25000;

function cacheKey(index: number, seed: number, suffix = 'std'): string {
  return `${seed}:${index}:v${GEN_VERSION}:${suffix}`;
}

/** Fast legacy path (no dense search) so the main thread never runs the expensive generator. */
function quickLevel(index: number, seed: number, params: Params): Level {
  return generate(index, seed, { ...params, fillTarget: undefined });
}

/** Static pre-built level (public/levels/NNNN.json). Returns null when missing or invalid. */
async function loadPrebuilt(index: number): Promise<Level | null> {
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}levels/${prebuiltFileName(index)}`);
    if (!res.ok) return null;
    const data = (await res.json()) as PrebuiltFile;
    if (data.index !== index || !data.level || !verify(data.level).ok) return null;
    return data.level;
  } catch {
    // Missing file (dev server answers with index.html), offline or parse error: generate instead
    return null;
  }
}

/** Dev server only: stores a freshly generated adventure level so it can be committed to the repository. */
async function savePrebuiltDev(index: number, level: Level): Promise<void> {
  const body: PrebuiltFile = { genVersion: GEN_VERSION, index, seed: ADVENTURE_SEED, level };
  try {
    await fetch('/__save-level', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch {
    // dev convenience only
  }
}

export interface LevelLoadMeta {
  level: Level;
  genMs: number;
  fromCache: boolean;
}

class LevelService {
  private worker: Worker | null = null;
  private reqId = 1;
  private pending = new Map<number, (lv: Level) => void>();

  private ensureWorker(): Worker | null {
    if (typeof Worker === 'undefined') return null;
    if (this.worker) return this.worker;
    try {
      this.worker = new Worker(new URL('../worker/gen.worker.ts', import.meta.url), {
        type: 'module',
      });
      this.worker.onmessage = (ev: MessageEvent<GenResponse>) => {
        const resolve = this.pending.get(ev.data.id);
        if (resolve) {
          this.pending.delete(ev.data.id);
          resolve(ev.data.level);
        }
      };
      this.worker.onerror = () => {
        // Fallback timeout resolves safely
      };
      return this.worker;
    } catch {
      return null;
    }
  }

  public async getLevelWithMeta(
    index: number,
    seed: number,
    customParams?: Params
  ): Promise<LevelLoadMeta> {
    const t0 = performance.now();
    const suffix = customParams
      ? `c:${customParams.w}x${customParams.h}:${customParams.nColors}`
      : 'std';
    const key = cacheKey(index, seed, suffix);
    const params = customParams ?? paramsForLevel(index);
    const isAdventure = !customParams && seed === ADVENTURE_SEED;

    const mem = memoryCache.get(key);
    if (mem && verify(mem).ok) {
      return { level: mem, genMs: +(performance.now() - t0).toFixed(1), fromCache: true };
    }

    // Pre-built levels are frozen and win over any generated/cached copy
    if (isAdventure) {
      const pre = await loadPrebuilt(index);
      if (pre) {
        memoryCache.set(key, pre);
        return { level: pre, genMs: +(performance.now() - t0).toFixed(1), fromCache: true };
      }
    }

    const idbLv = await getCachedLevelIdb(key);
    if (idbLv && verify(idbLv).ok) {
      memoryCache.set(key, idbLv);
      return { level: idbLv, genMs: +(performance.now() - t0).toFixed(1), fromCache: true };
    }

    const w = this.ensureWorker();
    let lv: Level;
    let usedQuickFallback = false;
    if (!w) {
      // No Worker support: generate on this thread (v4 is budgeted, so it stays bounded)
      lv = generate(index, seed, params);
    } else {
      const id = this.reqId++;
      lv = await new Promise<Level>((resolve) => {
        const timer = window.setTimeout(() => {
          if (this.pending.has(id)) {
            this.pending.delete(id);
            usedQuickFallback = true;
            resolve(quickLevel(index, seed, params));
          }
        }, WORKER_TIMEOUT_MS);

        this.pending.set(id, (generated) => {
          window.clearTimeout(timer);
          resolve(generated);
        });

        const req: GenRequest = { id, index, seed, customParams };
        w.postMessage(req);
      });
    }

    const v = verify(lv);
    const finalLv = v.ok ? lv : quickLevel(index, seed, params);

    // A quick-fallback level is NOT cached, so the next visit can still get the full v4 level from the worker.
    if (!usedQuickFallback && v.ok) {
      memoryCache.set(key, finalLv);
      if (memoryCache.size > 200) {
        const firstKey = memoryCache.keys().next().value;
        if (firstKey) memoryCache.delete(firstKey);
      }
      void putCachedLevelIdb(key, finalLv);
      if (import.meta.env.DEV && isAdventure && (index < 3 || finalLv.meta.engine === 'dense-v4')) {
        void savePrebuiltDev(index, finalLv);
      }
    }

    return {
      level: finalLv,
      genMs: +(performance.now() - t0).toFixed(1),
      fromCache: false,
    };
  }

  public async getLevel(
    index: number,
    seed: number,
    customParams?: Params
  ): Promise<Level> {
    const res = await this.getLevelWithMeta(index, seed, customParams);
    return res.level;
  }

  public pregenerateAhead(currentIndex: number, seed: number): void {
    for (let offset = 1; offset <= 3; offset++) {
      const idx = currentIndex + offset;
      const key = cacheKey(idx, seed, 'std');
      if (!memoryCache.has(key)) {
        void this.getLevel(idx, seed);
      }
    }
  }
}

export const levelService = new LevelService();
