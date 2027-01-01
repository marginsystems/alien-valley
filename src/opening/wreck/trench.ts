import { TRENCH } from '../plan.ts';
import { SHIP_ALONG, TRENCH_LENGTH, toTrench } from './frames.ts';
import type { Pair } from './frames.ts';
import { clamp, mix, noise, smooth } from './noise.ts';

export interface HeightGrid {
  n: number;
  cell: number;
  data: Float32Array;
}

export interface Stones {
  count: number;
  X: Float32Array;
  Y: Float32Array;
  Z: Float32Array;
  S: Float32Array;
}

export interface Ground {
  grids: HeightGrid[];
  stones?: Stones | null;
  base(x: number, z: number): number;
}

const DEPTHS: Pair[] = [
  [0, 0],
  [1.4, 0.3],
  [4, 0.55],
  [6.2, 0.22],
  [8, 0.1],
  [10, 0.34],
  [14, 0.66],
  [19, 0.88],
  [23, 1],
  [26, 0.96],
  [28.6, 0.62],
  [31, 0.42],
  [32.6, 0.16],
  [33.6, 0],
];

function depthShare(u: number): number {
  if (u <= DEPTHS[0][0]) return DEPTHS[0][1];
  for (let i = 1; i < DEPTHS.length; i++) {
    const [end, share] = DEPTHS[i];
    if (u >= end) continue;
    const [start, before] = DEPTHS[i - 1];
    return mix(before, share, smooth(start, end, u));
  }
  return DEPTHS[DEPTHS.length - 1][1];
}

export const trenchDepth = (u: number): number => TRENCH.deep * depthShare(u);

export function trenchHalf(u: number, side: number): number {
  const swell = 1 + 0.13 * noise(u * 0.45, side * 3, 5) + 0.07 * noise(u * 1.1, side * 3, 6);
  return TRENCH.half * (0.62 + 0.38 * depthShare(clamp(u, 0, 29))) * swell;
}

function cutDepth(u: number, v: number, side: number): number {
  const deep = trenchDepth(u);
  if (deep <= 0) return 0;
  const half = trenchHalf(u, side);
  const t = clamp((half - Math.abs(v)) / (half * 0.62), 0, 1);
  return deep * t * t * (3 - 2 * t) * (1 + 0.1 * noise(u * 0.8, v * 0.9, 1));
}

function wallHeight(u: number, v: number, side: number, wayOut: number): number {
  const share = u < 33 ? clamp(trenchDepth(u) / TRENCH.deep, 0, 1) ** 0.7 : 1;
  const ends = smooth(-0.5, 1.5, u) * (1 - smooth(TRENCH_LENGTH - 1, TRENCH_LENGTH + 1.5, u));
  const much = TRENCH.berm * share * ends * (1 - wayOut);
  if (much <= 0) return 0;
  const crest = u < 31.5 ? trenchHalf(u, side) + 0.42 : 2.35 + 0.1 * noise(u, 4, 2);
  const off = Math.abs(v) - crest;
  const heaps = 0.74 + 0.36 * noise(u * 0.62 + 7, side * 5, 3) + 0.22 * noise(u * 1.5, v * 1.2, 4);
  const width = off < 0 ? 0.2 : 0.62 + 0.3 * noise(u * 0.5, side * 9, 7);
  return much * heaps * Math.exp((-off * off) / width);
}

function noseHeap(x: number, z: number, v: number, shipZ: number): number {
  const ahead = shipZ - 3.75;
  const aside = (v + 0.55) / 1.9;
  const reach = ahead < 0 ? 0.55 : 1.7;
  const keepsWay = v > 0.6 ? 1 - 0.75 * smooth(0.6, 2.2, v) * smooth(3.6, 1.6, shipZ) : 1;
  const heap = Math.exp((-ahead * ahead) / reach - aside * aside) * keepsWay;
  return 0.6 * heap * (1 + 0.22 * noise(x * 1.3, z * 1.3, 8));
}

export function carve(x: number, z: number): number {
  const [u, v] = toTrench(x, z);
  if (u < -2 || u > TRENCH_LENGTH + 5 || Math.abs(v) > 7.5) return 0;
  const side = v < 0 ? -1 : 1;
  const shipZ = u - SHIP_ALONG;
  const wayOut = v > 0 ? smooth(-2.9, -1.5, shipZ) : 0;
  const change = wallHeight(u, v, side, wayOut) - cutDepth(u, v, side) + noseHeap(x, z, v, shipZ);
  if (change <= 0) return change;
  const inside = smooth(1.95, 1.55, Math.abs(v)) * smooth(3.3, 2.8, shipZ) * smooth(-4, -3, shipZ);
  return change * (1 - inside);
}

const FIELD = { x: 100, z: -40, wide: 110, long: 70 };

const CURVE = Float64Array.from({ length: 32 }, (_, i) => {
  const f = (i >> 2) / 8;
  const weights = [
    f * (-0.5 + f * (1 - 0.5 * f)),
    1 + f * f * (1.5 * f - 2.5),
    f * (0.5 + f * (2 - 1.5 * f)),
    f * f * (0.5 * f - 0.5),
  ];
  return weights[i & 3];
});

type FineField = (i: number, j: number) => number;

function carvedField(): Float64Array {
  const field = new Float64Array(FIELD.wide * FIELD.long);
  for (let j = 0; j < FIELD.long; j++) {
    for (let i = 0; i < FIELD.wide; i++) {
      field[j * FIELD.wide + i] = carve((FIELD.x + i) / 2, (FIELD.z + j) / 2);
    }
  }
  return field;
}

function between(field: Float64Array): FineField {
  return (i, j) => {
    const column = (i >> 3) - FIELD.x;
    const row = (j >> 3) - FIELD.z;
    if (column < 1 || row < 1 || column > FIELD.wide - 3 || row > FIELD.long - 3) return 0;
    const u = (i & 7) * 4;
    const w = (j & 7) * 4;
    let height = 0;
    for (let q = 0; q < 4; q++) {
      const k = (row + q - 1) * FIELD.wide + column;
      const line =
        field[k - 1] * CURVE[u] + field[k] * CURVE[u + 1] + field[k + 1] * CURVE[u + 2] + field[k + 2] * CURVE[u + 3];
      height += CURVE[w + q] * line;
    }
    return height;
  };
}

const nearTrench = (x: number, z: number): boolean => x > 52 && x < 103 && z > -19 && z < 13;

function moveStones(stones: Stones, raise: FineField): void {
  for (let k = 0; k < stones.count; k++) {
    const x = stones.X[k];
    const z = stones.Z[k];
    if (!nearTrench(x, z)) continue;
    const moved = raise(Math.round(x * 16), Math.round(z * 16));
    const [u, v] = toTrench(x, z);
    const ploughed = u > 0.5 && u < TRENCH_LENGTH && Math.abs(v) < trenchHalf(u, v < 0 ? -1 : 1) + 0.3;
    const underShip = Math.abs(v) < 2.2 && u > 27;
    if (underShip || (ploughed && (stones.S[k] > 0.05 || moved < -0.1))) stones.S[k] = 0;
    else stones.Y[k] += moved;
  }
}

export function shapeGround(ground: Ground): void {
  const [fine, coarse] = ground.grids;
  const field = carvedField();
  const raise = between(field);
  const middle = coarse.n / 2;
  for (let j = 0; j < FIELD.long; j++) {
    for (let i = 0; i < FIELD.wide; i++) {
      coarse.data[(FIELD.z + j + middle) * coarse.n + FIELD.x + i + middle] += field[j * FIELD.wide + i];
    }
  }
  const half = fine.n / 2;
  for (let j = FIELD.z * 8; j < (FIELD.z + FIELD.long) * 8; j++) {
    for (let i = FIELD.x * 8; i < half; i++) fine.data[(j + half) * fine.n + i + half] += raise(i, j);
  }
  if (ground.stones) moveStones(ground.stones, raise);
}
