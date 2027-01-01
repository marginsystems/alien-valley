import type { PathRow } from './paths.ts';

export interface Cam {
  round?: number;
  far?: number;
  high?: number;
  aim?: number;
  fov?: number;
  fixed?: boolean | null;
  side?: number;
}
export interface Role {
  path?: string | PathRow[];
  x?: number;
  z?: number;
  dx?: number;
  dz?: number;
  heading?: number;
  look?: number;
}
export interface View {
  actors: Role[];
  at?: number;
  cam?: Cam;
  cams?: Cam[];
  strip?: { n: number; every: number; cols: number };
  w?: number;
  h?: number;
  radius?: number;
  beside?: 'pod' | 'animal';
  slope?: number;
}

const side = { round: 90, far: 3.4, high: 1.0, aim: 0.95, fov: 40 },
  small = { w: 232, h: 400 };
export const VIEWS: Record<string, View> = {
  four: {
    actors: [{ path: 'stand' }],
    at: 1.5,
    cams: [0, 90, 180, 270].map((round) => ({ round: round + 12, far: 2.6, high: 1.35, aim: 1.0, fov: 46 })),
    w: 560,
    h: 1000,
  },
  bust: {
    actors: [{ path: 'stand' }],
    at: 1.5,
    cams: [
      { round: 25, far: 1.5, high: 1.62, aim: 1.52, fov: 42 },
      { round: 205, far: 1.7, high: 1.6, aim: 1.4, fov: 42 },
    ],
    w: 900,
    h: 900,
  },
  pit: {
    actors: [{ path: [[9, {}, { scan: true, pitch: 0.06 }]] }],
    at: 1.5,
    cams: [
      { round: -70, far: 0.95, high: 1.35, aim: 1.32, fov: 44 },
      { round: -35, far: 0.95, high: 1.3, aim: 1.3, fov: 44 },
    ],
    w: 900,
    h: 900,
  },
  hip: {
    actors: [{ path: 'walk' }],
    at: 2.5,
    cams: [
      { round: 80, far: 1.1, high: 1.0, aim: 0.95, fov: 44 },
      { round: 120, far: 1.1, high: 1.1, aim: 0.95, fov: 44 },
    ],
    w: 900,
    h: 900,
  },
  visor: {
    actors: [{ path: 'stand' }],
    at: 1.5,
    cams: [-50, -15, 20, 55].map((round) => ({ round, far: 0.85, high: 1.75, aim: 1.72, fov: 40 })),
    w: 700,
    h: 700,
  },
  legs: {
    actors: [{ path: 'stand' }],
    at: 1.5,
    cams: [
      { round: 30, far: 1.6, high: 0.75, aim: 0.4, fov: 42 },
      { round: 120, far: 1.6, high: 0.75, aim: 0.45, fov: 42 },
    ],
    w: 800,
    h: 900,
  },
  walk: { actors: [{ path: 'walk' }], at: 2.4, cam: side, strip: { n: 16, every: 1 / 15, cols: 8 }, ...small },
  walkfront: {
    actors: [{ path: 'walk' }],
    at: 2.4,
    cam: { ...side, round: 20 },
    strip: { n: 16, every: 1 / 15, cols: 8 },
    ...small,
  },
  run: {
    actors: [{ path: 'run' }],
    at: 2.6,
    cam: { ...side, far: 3.8 },
    strip: { n: 16, every: 1 / 20, cols: 8 },
    ...small,
  },
  runback: {
    actors: [{ path: 'run' }],
    at: 2.6,
    cam: { ...side, round: 205, far: 3.8 },
    strip: { n: 16, every: 1 / 20, cols: 8 },
    ...small,
  },
  begin: { actors: [{ path: 'walk' }], at: 0.4, cam: side, strip: { n: 16, every: 1 / 12, cols: 8 }, ...small },
  end: {
    actors: [{ path: 'run' }],
    at: 5.35,
    cam: { ...side, far: 3.8 },
    strip: { n: 16, every: 1 / 12, cols: 8 },
    ...small,
  },
  sharp: {
    actors: [{ path: 'sharp' }],
    at: 1.9,
    cam: { round: 130, far: 4.2, high: 1.5, aim: 0.95, fov: 40 },
    strip: { n: 16, every: 1 / 12, cols: 8 },
    ...small,
  },
  look: {
    actors: [{ path: 'look' }],
    at: 0.6,
    cam: { fixed: true, round: 20, far: 3.4, high: 1.2, aim: 0.95, fov: 40 },
    strip: { n: 24, every: 0.2, cols: 8 },
    ...small,
  },
  crouch: { actors: [{ path: 'crouch' }], at: 0.5, cam: side, strip: { n: 16, every: 0.16, cols: 8 }, ...small },
  jump: {
    actors: [{ path: 'jump' }],
    at: 3.4,
    cam: { ...side, far: 3.9 },
    strip: { n: 16, every: 1 / 14, cols: 8 },
    ...small,
  },
  leap: {
    actors: [{ path: 'jump' }],
    at: 6.05,
    cam: { ...side, far: 4.2 },
    strip: { n: 16, every: 1 / 14, cols: 8 },
    ...small,
  },
  turns: {
    actors: [
      {
        path: [
          [1, {}],
          [1, {}, { turn: 1.57 }],
          [1.2, {}],
          [1, {}, { turn: -3.1 }],
          [2, {}],
        ],
      },
    ],
    at: 0.9,
    cam: { fixed: true, round: 20, far: 3.0, high: 1.0, aim: 0.8, fov: 40 },
    strip: { n: 24, every: 0.22, cols: 8 },
    w: 260,
    h: 380,
  },
  sides: {
    actors: [{ path: 'sides' }],
    at: 1.2,
    cam: { round: 15, far: 3.8, high: 1.2, aim: 0.95, fov: 40 },
    strip: { n: 32, every: 0.16, cols: 8 },
    ...small,
  },
  scan: {
    actors: [{ path: [[9, {}, { scan: true, pitch: 0.06 }]] }],
    at: 1.5,
    cams: [
      { round: 35, far: 2.0, high: 1.5, aim: 1.2, fov: 44 },
      { round: -70, far: 2.0, high: 1.5, aim: 1.25, fov: 44 },
      { round: 160, far: 2.0, high: 1.7, aim: 1.25, fov: 44 },
    ],
    w: 700,
    h: 900,
  },
  low: {
    actors: [{ path: [[9, { crouch: true }]] }],
    at: 1.5,
    cams: [
      { round: 40, far: 2.4, high: 1.1, aim: 0.65, fov: 44 },
      { round: 110, far: 2.4, high: 1.1, aim: 0.65, fov: 44 },
      { round: 200, far: 2.4, high: 1.2, aim: 0.65, fov: 44 },
    ],
    w: 700,
    h: 800,
  },
  seat: {
    actors: [{ path: [[9, {}, { seat: 1.25 }]] }],
    at: 1.5,
    cams: [
      { round: 40, far: 2.4, high: 1.4, aim: 0.8, fov: 44 },
      { round: 95, far: 2.4, high: 1.3, aim: 0.8, fov: 44 },
    ],
    w: 700,
    h: 800,
  },
  colours: {
    actors: [0, 1, 2, 3, 4].map((i) => ({ path: 'stand', look: i, dx: (i - 2) * -0.95 })),
    at: 1.4,
    cam: { round: 0, far: 5.2, high: 1.5, aim: 0.95, fov: 40, side: -1.9 },
    w: 1500,
    h: 760,
  },
  slope: {
    actors: [{ path: 'walk' }],
    slope: 0.38,
    at: 1.2,
    cam: { ...side, far: 3.8 },
    strip: { n: 16, every: 1 / 12, cols: 8 },
    ...small,
  },
  pod: {
    actors: [
      { path: 'stand', dx: -2.2, dz: 3, look: 1 },
      { path: 'walk', dx: -3.2, dz: 0.6 },
    ],
    beside: 'pod',
    at: 1.6,
    cam: { round: 150, far: 9, high: 2.2, aim: 1.4, fov: 46, side: 1.5 },
    w: 1280,
    h: 720,
  },
  animal: {
    actors: [
      { path: [[9, {}, { scan: true }]], heading: 1.25 },
      { path: 'stand', dx: 1.2, dz: 2.2, look: 3 },
    ],
    beside: 'animal',
    at: 1.6,
    cam: { round: -75, far: 7, high: 1.6, aim: 1.1, fov: 46, side: 0 },
    w: 1280,
    h: 720,
  },
  middle: {
    actors: [{ path: 'walk' }],
    at: 2.2,
    cam: { round: 80, far: 12, high: 1.4, aim: 0.95, fov: 11.5 },
    strip: { n: 8, every: 1 / 10, cols: 8 },
    ...small,
  },
  away: {
    actors: [{ path: 'run' }],
    at: 2.2,
    cam: { round: 80, far: 34, high: 2.4, aim: 0.95, fov: 4.2 },
    strip: { n: 16, every: 1 / 14, cols: 8 },
    ...small,
  },
  far: {
    actors: [{ path: 'walk' }, { path: 'run', dx: 3 }],
    at: 2.6,
    cams: [
      { round: 40, far: 20, high: 1.7, aim: 1, fov: 60 },
      { round: 40, far: 60, high: 1.7, aim: 1, fov: 60 },
    ],
    w: 960,
    h: 540,
  },
};
