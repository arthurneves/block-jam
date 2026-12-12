const norm = (c: [number, number][]): [number, number][] => {
  const mx = Math.min(...c.map((p) => p[0]));
  const my = Math.min(...c.map((p) => p[1]));
  return c
    .map(([x, y]) => [x - mx, y - my] as [number, number])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);
};

const rot = (c: [number, number][]): [number, number][] =>
  norm(c.map(([x, y]) => [-y, x] as [number, number]));

const key = (c: [number, number][]): string =>
  c.map((p) => p.join(',')).join(';');

function orientations(base: [number, number][]): [number, number][][] {
  const seen = new Set<string>();
  const out: [number, number][][] = [];
  let c = norm(base);
  for (let i = 0; i < 4; i++) {
    const k = key(c);
    if (!seen.has(k)) {
      seen.add(k);
      out.push(c);
    }
    c = rot(c);
  }
  return out;
}

export const SHAPE_TIERS: [number, number][][][] = [
  [[[0, 0]]],
  [[[0, 0], [1, 0]]],
  [[[0, 0], [1, 0], [2, 0]], [[0, 0], [1, 0], [0, 1]]],
  [[[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]]],
  [
    [[0, 0], [1, 0], [2, 0], [3, 0]],
    [[0, 0], [1, 0], [2, 0], [0, 1]],
    [[0, 0], [1, 0], [2, 0], [2, 1]],
    [[1, 0], [2, 0], [0, 1], [1, 1]],
    [[0, 0], [1, 0], [1, 1], [2, 1]],
  ],
];

export const SHAPES: [number, number][][][] = SHAPE_TIERS.map((t) =>
  t.flatMap(orientations)
);
