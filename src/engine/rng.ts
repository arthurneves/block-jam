export type Rng = () => number;

export function mulberry32(a: number): Rng {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ri = (r: Rng, a: number, b: number): number =>
  a + Math.floor(r() * (b - a + 1));

export const pick = <T,>(r: Rng, arr: T[]): T =>
  arr[Math.floor(r() * arr.length)];
