import { ri, type Rng } from './rng';

export type LayoutKind = 'open' | 'corners' | 'l-shape' | 'u-shape' | 'pillar';

/** Board silhouettes made of wall cells. 'choke' was removed: it made most dense boards unsolvable. */
export function buildLayoutWalls(
  r: Rng,
  w: number,
  h: number,
  index: number,
  extraWalls: number
): { walls: boolean[]; kind: LayoutKind } {
  const walls = new Array<boolean>(w * h).fill(false);
  const setWall = (x: number, y: number): void => {
    if (x >= 0 && x < w && y >= 0 && y < h) walls[y * w + x] = true;
  };

  let kind: LayoutKind = 'open';
  if (index >= 4 && w >= 6 && h >= 6) {
    const pool: LayoutKind[] = ['corners', 'l-shape', 'pillar', 'u-shape', 'open', 'pillar'];
    kind = pool[index % pool.length];
  } else if (index >= 3 && w >= 5 && h >= 5) {
    kind = index % 2 === 0 ? 'corners' : 'pillar';
  }

  if (kind === 'corners') {
    const cutX = w >= 8 ? 2 : 1;
    const cutY = h >= 8 ? 2 : 1;
    for (let y = 0; y < cutY; y++) {
      for (let x = 0; x < cutX; x++) {
        setWall(x, y);
        setWall(w - 1 - x, y);
        setWall(x, h - 1 - y);
        setWall(w - 1 - x, h - 1 - y);
      }
    }
  } else if (kind === 'l-shape') {
    const cutW = Math.max(2, Math.floor(w * 0.35));
    const cutH = Math.max(2, Math.floor(h * 0.35));
    const corner = ri(r, 0, 3);
    for (let dy = 0; dy < cutH; dy++) {
      for (let dx = 0; dx < cutW; dx++) {
        setWall(corner === 0 || corner === 2 ? dx : w - 1 - dx, corner === 0 || corner === 1 ? dy : h - 1 - dy);
      }
    }
  } else if (kind === 'u-shape') {
    const side = ri(r, 0, 3);
    const notchW = Math.max(2, Math.floor((side % 2 === 0 ? w : h) * 0.34));
    const notchD = Math.max(2, Math.floor((side % 2 === 0 ? h : w) * 0.3));
    if (side === 0 || side === 2) {
      const sx = Math.floor((w - notchW) / 2);
      for (let d = 0; d < notchD; d++) {
        const y = side === 0 ? d : h - 1 - d;
        for (let x = sx; x < sx + notchW; x++) setWall(x, y);
      }
    } else {
      const sy = Math.floor((h - notchW) / 2);
      for (let d = 0; d < notchD; d++) {
        const x = side === 3 ? d : w - 1 - d;
        for (let y = sy; y < sy + notchW; y++) setWall(x, y);
      }
    }
  } else if (kind === 'pillar') {
    const pw = w >= 8 ? 2 : 1;
    const ph = h >= 8 ? 2 : 1;
    const sx = Math.floor((w - pw) / 2);
    const sy = Math.floor((h - ph) / 2);
    for (let y = sy; y < sy + ph; y++) for (let x = sx; x < sx + pw; x++) setWall(x, y);
  } else {
    for (let i = 0; i < extraWalls; i++) {
      setWall(w > 4 ? ri(r, 1, w - 2) : ri(r, 0, w - 1), h > 4 ? ri(r, 1, h - 2) : ri(r, 0, h - 1));
    }
  }
  return { walls, kind };
}
