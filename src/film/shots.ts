import type { Form } from '../animal/types.ts';
import type { Place } from '../world/types.ts';
import type { CastLine, Pace, Shot } from './types.ts';

const A: Place = { x: -13, z: -38.5, heading: 1.1 },
  B = { x: -29.5, z: 21.5, heading: 1.1 },
  C = { x: -35.5, z: -8.5, heading: 1.1 },
  D = { x: -5.5, z: -32.5, heading: 1.1 };
const wide = { x: -14.5, z: -37, heading: 1.1 },
  rough = { x: 14, z: 24.5, heading: 1.1 },
  mounds = { x: -17.5, z: -11.5, heading: 1.1 };
const one = (lane: Place, seed: number, form: Form | null, pace: Pace, rest: Partial<CastLine> = {}): CastLine => ({
  seed,
  form,
  ...lane,
  pace,
  ...rest,
});
const herd = (seed: number, form: Form | null, ahead: number, deep: number, pace = 1.5): CastLine => ({
  seed,
  form,
  x: -17.5 + ahead * 0.891 - deep * 0.746,
  z: -34 + ahead * 0.454 + deep * 0.666,
  heading: 1.1,
  pace,
});

export const list: Record<string, Shot> = {
  face: {
    secs: 4.2,
    cast: [
      one(A, 14, null, 'walk', {
        act: [
          [0, 'walk'],
          [0.9, 0],
        ],
      }),
    ],
    camera: { on: 'head', side: [0.6, 0.85], far: [4.4, 3.3], up: 0.12, fov: 24 },
  },
  gaze: {
    secs: 3,
    cast: [
      one(A, 9, 'grazer', 'walk', {
        act: [
          [0, 'walk'],
          [0.6, 0],
        ],
      }),
    ],
    camera: { on: 'head', side: [0.75, 0.95], far: [4.0, 3.3], up: 0.12, fov: 24 },
  },
  first: {
    secs: 4.5,
    cast: [one(C, 12, 'strider', 'walk')],
    camera: { side: [0.7, 1.25], far: [3.0, 3.3], up: [0.02, 0.1], fov: 30 },
  },
  strider: {
    secs: 3.5,
    cast: [one(A, 22, null, 'top')],
    camera: { side: [1.05, 1.6], far: [3.4, 2.9], up: 0.08, fov: 26, even: true },
  },
  grazer: {
    secs: 4,
    cast: [one(B, 24, 'grazer', 'walk')],
    camera: { side: [0.95, 1.45], far: [2.6, 2.8], up: 0.08, fov: 28 },
  },
  feet: {
    secs: 3.5,
    cast: [one(rough, 24, 'grazer', 'walk')],
    camera: { on: 'feet', side: 1.25, far: 1.7, up: 0.14, fov: 26 },
  },
  gallop: {
    secs: 4.5,
    cast: [one(A, 5, 'runner', 'top')],
    camera: { side: [0.95, 1.7], far: [3.6, 3.0], up: 0.06, fov: 24, even: true },
  },
  crawler: {
    secs: 4,
    cast: [one(C, 3, 'crawler', 'trot')],
    camera: { side: [0.6, 1.25], far: [2.5, 2.8], up: [0.1, 0.28], fov: 28 },
  },
  hexer: {
    secs: 4.5,
    cast: [one(D, 2, 'hexer', 'trot')],
    camera: { side: [0.9, 1.55], far: [2.8, 3.0], up: 0.08, fov: 28 },
  },
  strand: {
    secs: 4.5,
    cast: [one(B, 8, 'strand', 'walk')],
    camera: { side: [0.75, 1.4], far: [2.7, 2.9], up: 0.08, fov: 28 },
  },
  crab: {
    secs: 4.5,
    cast: [one(C, 24, null, 'walk')],
    camera: { side: [0.45, 1.15], far: [3.2, 3.4], up: [0.08, 0.3], fov: 28 },
  },
  rough: {
    secs: 5,
    cast: [one(mounds, 29, null, 'walk')],
    camera: { side: [1.0, 1.4], far: [2.9, 3.1], up: 0.16, fov: 28 },
  },
  turn: {
    secs: 4.5,
    cast: [
      one(D, 35, null, 'trot', {
        act: [
          [-9, 'trot', undefined],
          [0.4, 'trot', 0.75],
          [3.6, 'trot', 0],
        ],
      }),
    ],
    camera: { side: [1.35, 1.0], far: [3.4, 3.2], up: 0.18, fov: 28 },
  },
  giant: {
    secs: 8,
    cast: [one(wide, 1, 'giant', 'walk'), { seed: 24, form: 'grazer', x: -10.5, z: -25.5, heading: 1.1, pace: 1.7 }],
    camera: { side: [0.85, 1.25], far: [1.8, 2.2], up: [-0.12, 0], fov: 34 },
  },
  under: {
    secs: 4.5,
    cast: [one(wide, 1, 'giant', 'walk')],
    camera: { on: 'feet', side: 1.05, far: 0.9, up: 0.06, fov: 34 },
  },
  herd: {
    secs: 9,
    cast: [
      herd(24, 'grazer', 0, 0),
      herd(3, 'crawler', 1.2, -3.2),
      herd(12, 'strider', 4.6, 1.2),
      herd(2, 'hexer', -4.6, 2.2),
      herd(8, 'strand', 0.6, 5.2),
      herd(28, null, 7.4, 5.6),
      herd(5, 'runner', -3, 8),
      herd(25, null, -7.6, -0.6),
      herd(37, null, 4, 9.5),
      herd(22, null, -8.2, 6.4),
      herd(40, null, 11, 9),
      herd(1, 'giant', -3, 25, 1.7),
      herd(22, 'giant', 14, 46, 1.6),
    ],
    camera: { side: [0.95, 1.3], far: [4.2, 4.8], up: [0.05, 0.14], fov: 34, even: true },
  },
};
export const presses = [10, 12, 14, 25, 28, 22, 46, 29, 24, 37, 38, 48, 44, 51, 35, 40];
for (const seed of presses)
  list['press' + seed] = {
    secs: 0.75,
    cast: [one(A, seed, null, 'walk', { warm: 2.3 + (seed % 7) * 0.13 })],
    camera: { side: 1.15, far: 2.8, up: 0.08, fov: 28, sway: 0 },
  };
export const order = [
  'face',
  'first',
  'strider',
  'gaze',
  'grazer',
  'feet',
  'gallop',
  'crawler',
  'hexer',
  'strand',
  'crab',
  ...presses.map((s) => 'press' + s),
  'rough',
  'turn',
  'giant',
  'under',
  'herd',
];
