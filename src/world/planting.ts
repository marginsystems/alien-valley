import { CROSSINGS, SPARE } from './crossings.ts';
import type { Growth, Kind, Ground, Plant, Point, Stream } from './types.ts';

type Tall = 'tree' | 'pipes' | 'crystals' | 'fan';
type Random = () => number;
type Bare = Omit<Ground, 'planted'>;

const hash = (x: number, y: number, s: number) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (a: number, b: number, v: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
function noise(x: number, y: number, s: number) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = smooth(0, 1, x - i),
    v = smooth(0, 1, y - j);
  return (
    (hash(i, j, s) * (1 - u) + hash(i + 1, j, s) * u) * (1 - v) +
    (hash(i, j + 1, s) * (1 - u) + hash(i + 1, j + 1, s) * u) * v
  );
}
const dice = (seed: number): Random => {
  let s = (seed * 7919) % 2147483647 || 1;
  for (let i = 0; i < 5; i++) s = (s * 16807) % 2147483647;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const POD: [number, number] = [3, 32];
const dry = (x: number, z: number) => smooth(30, 120, x * 0.8 + z * 0.35);

const HEROES: [kind: Tall, x: number, z: number, size: number, wide: number][] = [
  ['tree', -31, 5, 8.4, 2],
  ['tree', -33.5, 2.5, 6.6, 2],
  ['tree', -29.5, 1, 5.6, 2],
  ['tree', -34.5, 7, 5.2, 2],
  ['tree', -20, 49, 7.8, 3],
  ['tree', -25, 53, 5.8, 3],
  ['tree', -50, 27, 7.2, 3],
  ['tree', -53.5, 24, 5.4, 3],
  ['pipes', -29, 16, 2.7, 3],
  ['pipes', -31, 17.5, 1.5, 2],
  ['fan', -28, 12.5, 2.2, 3],
  ['fan', -27.5, 9, 1.5, 3],
  ['fan', -30.5, 13, 1.7, 3],
  ['pipes', -10.5, 38, 1.9, 1.5],
  ['tree', 38, 44.5, 8.4, 3],
  ['tree', 44, 45, 5.8, 3],
  ['pipes', 22, 36.5, 2.4, 2.5],
  ['pipes', 23.5, 38, 1.3, 2],
  ['fan', 25, 36, 2.1, 2.5],
  ['tree', 58, 53, 6.6, 4],
  ['tree', 63, 50, 4.9, 3],
  ['tree', 72, 78, 7.4, 6],
  ['fan', 17.5, 41, 1.5, 2],
  ['fan', 19, 43, 1.1, 2],
  ['crystals', -138, -128, 3.6, 2],
  ['crystals', -136.4, -126.6, 1.9, 0.8],
  ['crystals', -139.9, -127.2, 1.5, 0.8],
  ['crystals', -138.6, -130.2, 1.2, 0.8],
  ['crystals', -136, -129.4, 0.8, 0.8],
  ['crystals', -141.6, -129, 0.9, 1],
  ['crystals', -134.2, -125.2, 0.7, 1],
  ['crystals', -141, -124.6, 0.6, 1],
  ['crystals', -136.4, -132.6, 0.55, 1],
  ['crystals', -144, -131.5, 0.6, 1.5],
  ['crystals', -132.5, -129, 0.5, 1.5],
  ['crystals', -139.4, -133.6, 0.4, 1.5],
  ['pipes', -155, -12, 2.8, 4],
  ['pipes', -157, -10, 1.3, 5],
  ['fan', -152, -14, 2.2, 4],
  ['fan', -150, -8, 1.8, 4],
  ['crystals', -160, -14, 1.3, 4],
  ['pipes', 24, -152, 2.5, 3],
  ['pipes', 22.5, -154, 1.4, 3],
  ['tree', 14, -160, 7.6, 5],
  ['fan', 20, -164, 2.2, 3],
  ['crystals', 40, -144, 1.6, 4],
  ['tree', 121, -3, 7.2, 5],
  ['crystals', 158, 116, 1.9, 4],
  ['crystals', 156.5, 118.5, 0.9, 3],
  ['crystals', 152, -66, 1.8, 6],
  ['crystals', 150, -63, 1, 5],
  ['tree', -61, 116, 7.8, 5],
  ['fan', -56, 119, 2, 4],
  ['fan', -58, 122, 1.5, 4],
  ['tree', -134, 152, 6.8, 5],
];

const OPEN: [x: number, z: number, radius: number][] = [
  [30, -164, 15],
  [22, -152, 13],
  [-22, 24, 16],
  [-36, 32, 12],
];

function keepOut(ground: Bare) {
  const N = 256,
    taken = new Uint8Array(N * N),
    mark = (x: number, z: number, r: number, v: number) => {
      for (let j = Math.floor((z - r) / 2) + 128; j <= Math.floor((z + r) / 2) + 128; j++)
        for (let i = Math.floor((x - r) / 2) + 128; i <= Math.floor((x + r) / 2) + 128; i++)
          if (i >= 0 && j >= 0 && i < N && j < N) taken[j * N + i] |= v;
    };
  for (const road of ground.roads) for (const p of road) mark(p.x, p.z, 3.2, 1);
  const ways: [(share: number) => Point, number][] = [
    [ground.path, 240],
    [ground.roam, 900],
  ];
  for (const [way, n] of ways)
    for (let k = 0; k < n; k++) {
      const p = way(k / n);
      mark(p.x, p.z, 3.4, 2);
    }
  mark(...POD, 7, 3);
  for (const [x, z] of [
    [8, 51],
    [-1, 50],
  ])
    for (let d = -5; d < 34; d += 4) mark(x + d * 0.95, z + d * 0.31, 5, 4);
  for (const [a, b, c, d] of [...CROSSINGS, ...SPARE])
    for (let k = 0; k <= 24; k++) mark(a + ((c - a) * k) / 24, b + ((d - b) * k) / 24, 17, 4);
  for (const [x, z, r] of OPEN) mark(x, z, r, 8);
  return (x: number, z: number, v = 3) => {
    const i = Math.floor(x / 2) + 128,
      j = Math.floor(z / 2) + 128;
    return i < 0 || j < 0 || i >= N || j >= N || (taken[j * N + i] & v) > 0;
  };
}

export function plant(ground: Bare, bare: [x: number, z: number, radius: number][] = []): Growth {
  const { river, pools } = ground,
    taken = keepOut(ground),
    at: Partial<Stream> = {},
    lists: Record<Kind, Plant[]> = { tree: [], fan: [], pipes: [], reeds: [], cushion: [], tuft: [], crystals: [] };
  const slope = (x: number, z: number, r = 0.6): [number, number, number] => {
    const a = (ground.base(x + r, z) - ground.base(x - r, z)) / (2 * r),
      b = (ground.base(x, z + r) - ground.base(x, z - r)) / (2 * r);
    return [a, b, Math.hypot(a, b)];
  };
  function put(
    kind: Kind,
    x: number,
    z: number,
    size: number,
    yaw: number,
    { sink = 0, lean = 0, glow = 1, seed = hash(Math.round(x * 50), Math.round(z * 50), 5) } = {},
  ) {
    const [a, b] = lean ? slope(x, z, Math.max(0.3, size * 0.4)) : [0, 0];
    lists[kind].push([
      x,
      ground.base(x, z) - size * sink,
      z,
      size,
      Math.cos(yaw),
      Math.sin(yaw),
      seed,
      glow,
      -a * lean,
      -b * lean,
    ]);
  }
  const big: Growth['big'] = [],
    clear = (x: number, z: number, r: number) => big.every((b) => Math.hypot(b.x - x, b.z - z) > b.r + r);
  function stand(
    kind: Tall,
    x: number,
    z: number,
    size: number,
    yaw = hash(Math.round(x * 9), Math.round(z * 9), 3) * 6.28,
    force = false,
    gap = 0.6,
  ) {
    const r = { tree: 0.07, pipes: 0.28, crystals: 0.4, fan: 0.1 }[kind] * size + 0.15,
      d = ground.deep(x, z);
    if (
      !force &&
      (taken(x, z, gap < 0.3 || kind === 'crystals' ? 7 : 15) ||
        ground.room(x, z) < r + (kind !== 'crystals' ? 2.4 : gap < 0.3 ? gap : 0.75) ||
        !clear(x, z, r + (gap < 0.3 ? gap : 0.75)) ||
        slope(x, z)[2] > 0.55 ||
        d > (kind === 'tree' ? 0.05 : 0.7) ||
        ground.stone(x, z) > 0.15)
    )
      return false;
    big.push({ x, z, r, kind });
    put(kind, x, z, size, yaw, { sink: 0.02 });
    return true;
  }

  function seek(kind: Tall, x: number, z: number, size: number, wide: number, r: Random, gap?: number) {
    for (let k = 0; k < 9; k++) {
      const a = r() * 6.28,
        d = wide * Math.sqrt(r()) * (k ? 1 : 0.4);
      if (stand(kind, x + Math.cos(a) * d, z + Math.sin(a) * d, size, r() * 6.28, false, gap)) return true;
    }
    return false;
  }

  const own = dice(77),
    missed: string[] = [];
  for (const [kind, x, z, size, wide] of HEROES)
    if (![1, 2, 3.2].some((k) => seek(kind, x, z, size, wide * k, own, 0.15))) missed.push(`${kind} ${x} ${z}`);
  const r = dice(4021),
    side = (row: number, off: number): [number, number] => {
      const a = river[Math.max(0, row - 2)],
        b = river[Math.min(river.length - 1, row + 2)],
        l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      return [river[row][0] - ((b[1] - a[1]) / l) * off, river[row][1] + ((b[0] - a[0]) / l) * off];
    };
  if (river.length) {
    for (let row = 5; row < river.length - 8; row += 3 + Math.floor(r() * 5)) {
      const s = r() < 0.5 ? -1 : 1,
        kind = r(),
        out = r() ** 1.4;
      const [x, z] = side(row, s * (river[row][3] + 2.5 + out * 20));
      if (dry(x, z) > 0.5) continue;
      if (kind < 0.52) {
        const grove = r() < 0.35 ? 4 + Math.floor(r() * 4) : 1 + Math.floor(r() * 2.6),
          tall = 4.6 + r() * 3.6;
        for (let k = 0; k < grove; k++) seek('tree', x, z, tall * (k ? 0.55 + 0.4 * r() : 1), 4 + grove * 1.9, r);
      } else if (kind < 0.76) {
        const n = 1 + Math.floor(r() * 3.6),
          tall = 1.7 + r() * 1.5;
        for (let k = 0; k < n; k++) seek('pipes', x, z, tall * (k ? 0.4 + 0.4 * r() : 1), 3.5, r);
      } else for (let k = 0, n = 3 + Math.floor(r() * 4); k < n; k++) seek('fan', x, z, 1 + r() * 1.9, 3.8, r);
    }
    for (let row = 3; row < river.length - 3; row += 2) {
      const s = r() < 0.5 ? -1 : 1,
        [x, z] = side(row, s * (river[row][3] + (r() - 0.35) * 3));
      if (noise(x * 0.05, z * 0.05, 21) > 0.46) stand('fan', x, z, 0.55 + r() * 1.3, 0.3 + r() * 0.9);
    }
  }
  let shine = 0;
  for (const s of ground.solids) {
    if (
      s.r < 1.1 ||
      shine > 40 ||
      big.filter((b) => b.kind === 'crystals' && Math.hypot(b.x - s.x, b.z - s.z) < 22).length > 2 ||
      hash(Math.round(s.x), Math.round(s.z), 8) > 0.62
    )
      continue;
    const tall = 0.5 + r() * r() * 1.5;
    for (let k = 0, got = 0; k < 9 && got < 3; k++) {
      const a = Math.atan2(-0.88, -0.47) + (r() - 0.5) * 1.9,
        d = s.r + 0.35 + tall * 0.3 + r() * 0.9;
      if (
        stand(
          'crystals',
          s.x + Math.cos(a) * d,
          s.z + Math.sin(a) * d,
          tall * (got ? 0.35 + 0.35 * r() : 1),
          undefined,
          false,
          0.1,
        )
      ) {
        got++;
        shine++;
      }
    }
  }

  const few = ground.stone;
  for (let row = 1; row < river.length - 1; row++)
    for (const s of [-1, 1]) {
      const [mx, mz] = side(row, s * river[row][3]),
        rich = noise(mx * 0.09, mz * 0.09, 31),
        dim = 1 - 0.8 * dry(mx, mz);
      for (let k = 0, n = 22 * smooth(0.4, 0.72, rich) * dim * (1 - 0.7 * river[row][4]); k < n; k++) {
        const [x, z] = side(row, s * (river[row][3] + (r() - 0.62) * 3.4));
        r();
        const px = x + (r() - 0.5) * 2,
          pz = z + (r() - 0.5) * 2,
          deep = river[row][2] - ground.base(px, pz);
        if (deep > 0.42 || deep < -0.22 || taken(px, pz, 1) || few(px, pz) > 0.1) continue;
        put('reeds', px, pz, 0.55 + r() * 0.75 + Math.max(0, deep), r() * 6.28, { glow: r() < 0.5 ? 1 : 0.25 });
      }
      for (let k = 0, n = 11 * smooth(0.34, 0.7, noise(mx * 0.13, mz * 0.13, 32)) * dim; k < n; k++) {
        const [x, z] = side(row, s * (river[row][3] + 0.1 + r() ** 1.6 * 5)),
          px = x + (r() - 0.5) * 2,
          pz = z + (r() - 0.5) * 2,
          over = ground.base(px, pz) - river[row][2];
        if (over < -0.05 || over > 0.85 || taken(px, pz, 1) || few(px, pz) > 0.06) continue;
        put('cushion', px, pz, 0.16 + r() * r() * 0.55, r() * 6.28, {
          sink: 0.1,
          lean: 0.9,
          glow: r() < 0.35 ? 1 : 0.15,
        });
      }
    }
  for (const [x, z, y, w] of pools) {
    for (let k = 0, n = 9 * w * (1 - dry(x, z)); k < n; k++) {
      const a = r() * 6.28,
        d = w * (0.75 + r() * 0.8),
        px = x + Math.cos(a) * d,
        pz = z + Math.sin(a) * d,
        deep = y - ground.base(px, pz);
      if (few(px, pz) > 0.08 || taken(px, pz, 1)) continue;
      if (deep > -0.12 && deep < 0.4 && r() < 0.6)
        put('reeds', px, pz, 0.45 + r() * 0.6, r() * 6.28, { glow: r() < 0.5 ? 1 : 0.25 });
      else if (deep <= 0 && deep > -0.7)
        put('cushion', px, pz, 0.14 + r() * r() * 0.42, r() * 6.28, {
          sink: 0.1,
          lean: 0.9,
          glow: r() < 0.35 ? 1 : 0.15,
        });
    }
  }
  for (let j = -118; j < 118; j++)
    for (let i = -118; i < 118; i++) {
      const cx = i * 2,
        cz = j * 2,
        field = noise(cx * 0.035, cz * 0.035, 41) * 0.6 + noise(cx * 0.13, cz * 0.13, 42) * 0.4,
        share = smooth(0.44, 0.66, field) * (1 - 0.93 * dry(cx, cz)) + 0.03;
      for (let k = 0; k < 3; k++) {
        if (hash(i, j, 50 + k) > share * 0.62) continue;
        const x = cx + hash(i, j, 60 + k) * 2,
          z = cz + hash(i, j, 70 + k) * 2;
        if (taken(x, z, 1) || few(x, z) > 0.05 || ground.deep(x, z) > 0) continue;
        const s = ground.stream(x, z, at);
        if (s && s.away < 3 && ground.base(x, z) < s.level + 0.25) continue;
        if (slope(x, z)[2] > 0.6) continue;
        put('tuft', x, z, 0.22 + hash(i, j, 80 + k) * 0.38, hash(i, j, 90 + k) * 6.28, { lean: 0.5 });
      }
    }
  if (!bare.length) return { lists, big, missed };
  const grows = (x: number, z: number) => bare.every(([a, b, r]) => Math.hypot(x - a, z - b) > r);
  for (const kind of Object.keys(lists) as Kind[]) lists[kind] = lists[kind].filter(([x, , z]) => grows(x, z));
  return { lists, big: big.filter(({ x, z }) => grows(x, z)), missed };
}
