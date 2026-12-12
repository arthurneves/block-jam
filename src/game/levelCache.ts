import { GEN_VERSION, generate, paramsForLevel, verify, type Level, type Params } from '../engine';
import { getCachedLevelIdb, putCachedLevelIdb } from '../store/db';
import type { GenRequest, GenResponse } from '../worker/gen.worker';

const memoryCache = new Map<string, Level>();

function cacheKey(index: number, seed: number, suffix = 'std'): string {
  return `${seed}:${index}:v${GEN_VERSION}:${suffix}`;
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

    const mem = memoryCache.get(key);
    if (mem && verify(mem).ok) {
      return { level: mem, genMs: +(performance.now() - t0).toFixed(1), fromCache: true };
    }

    const idbLv = await getCachedLevelIdb(key);
    if (idbLv && verify(idbLv).ok) {
      memoryCache.set(key, idbLv);
      return { level: idbLv, genMs: +(performance.now() - t0).toFixed(1), fromCache: true };
    }

    const w = this.ensureWorker();
    let lv: Level;
    if (!w) {
      lv = generate(index, seed, customParams ?? paramsForLevel(index));
    } else {
      const id = this.reqId++;
      lv = await new Promise<Level>((resolve) => {
        const timer = window.setTimeout(() => {
          if (this.pending.has(id)) {
            this.pending.delete(id);
            resolve(generate(index, seed, customParams ?? paramsForLevel(index)));
          }
        }, 3000);

        this.pending.set(id, (generated) => {
          window.clearTimeout(timer);
          resolve(generated);
        });

        const req: GenRequest = { id, index, seed, customParams };
        w.postMessage(req);
      });
    }

    const v = verify(lv);
    const finalLv = v.ok ? lv : generate(index, seed, customParams ?? paramsForLevel(index));
    memoryCache.set(key, finalLv);
    if (memoryCache.size > 200) {
      const firstKey = memoryCache.keys().next().value;
      if (firstKey) memoryCache.delete(firstKey);
    }
    void putCachedLevelIdb(key, finalLv);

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
