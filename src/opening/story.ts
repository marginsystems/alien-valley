import { curve } from './curve.ts';

export const BANG = 14.6;
export const SWAP = 25.7;
export const TOUCH = 30.5;
export const IMPACT = 31.1;
export const BLACK_OUT = 31.35;
export const WAKE = 34;
export const STAND = 38.8;
export const UNLOCK = 40.5;
export const RAMP = 41.5;
export const DOWN = 43.9;

export type StoryCue =
  | 'chime'
  | 'latch'
  | 'bang'
  | 'panel'
  | 'spark'
  | 'pod away'
  | 'crawler away'
  | 'cloud'
  | 'touch'
  | 'impact'
  | 'ring'
  | 'buckle'
  | 'hiss'
  | 'ramp';

export type StoryLine =
  'wake' | 'view' | 'heat' | 'bang' | 'lost' | 'drop' | 'brace' | 'count' | 'alive' | 'air' | 'soft';

export const CUES: readonly (readonly [at: number, cue: StoryCue])[] = [
  [0.1, 'chime'],
  [9.2, 'latch'],
  [BANG, 'bang'],
  [BANG + 0.35, 'spark'],
  [BANG + 0.9, 'panel'],
  [BANG + 2.3, 'spark'],
  [BANG + 5.2, 'spark'],
  [23.6, 'pod away'],
  [24.7, 'crawler away'],
  [25.0, 'cloud'],
  [28.4, 'spark'],
  [TOUCH, 'touch'],
  [IMPACT, 'impact'],
  [BLACK_OUT, 'ring'],
  [WAKE + 1.6, 'spark'],
  [STAND, 'buckle'],
  [UNLOCK, 'hiss'],
  [RAMP, 'ramp'],
];

export const LINES: readonly (readonly [at: number, line: StoryLine])[] = [
  [0.9, 'wake'],
  [5.3, 'view'],
  [10.2, 'heat'],
  [16.2, 'bang'],
  [18.2, 'lost'],
  [22.0, 'drop'],
  [26.5, 'brace'],
  [28.5, 'count'],
  [WAKE + 0.6, 'alive'],
  [37.5, 'air'],
  [DOWN + 1.4, 'soft'],
];

export interface Beat {
  day: number;
  emergency: number;
  alarm: number;
  screens: number;
  noise: number;
  doorLamp: number;
  high: number;
  speed: number;
  heading: number;
  pitch: number;
  roll: number;
  heat: number;
  cloud: number;
  shake: number;
  weight: number;
  drag: number;
  engine: number;
  wind: number;
  hum: number;
  music: number;
}

type Curves = { [name in keyof Beat]: (time: number) => number };

const CURVES: Curves = {
  day: curve([
    [0, 1],
    [BANG, 1],
    [BANG + 0.06, 0.15],
    [BANG + 0.3, 0.8],
    [BANG + 0.45, 0.1],
    [BANG + 0.9, 0.62],
    [BANG + 1.5, 0.3],
    [24, 0.24],
    [28.3, 0.24],
    [28.5, 0],
    [WAKE + 1.9, 0],
    [WAKE + 2, 0.11],
    [WAKE + 2.12, 0.02],
    [WAKE + 2.6, 0.02],
    [WAKE + 2.7, 0.1],
    [60, 0.1],
  ]),
  emergency: curve([
    [0, 0.55],
    [BANG, 0.55],
    [BANG + 1.4, 1],
    [IMPACT, 1],
    [BLACK_OUT, 0.15],
    [WAKE, 0.5],
    [WAKE + 2, 0.85],
    [60, 0.85],
  ]),
  alarm: curve([
    [0, 0],
    [BANG + 0.9, 0],
    [BANG + 1.3, 1],
    [IMPACT, 1],
    [BLACK_OUT, 0],
    [60, 0],
  ]),
  screens: curve([
    [0, 1],
    [BANG, 1],
    [BANG + 0.1, 0.2],
    [BANG + 0.7, 1],
    [IMPACT, 1],
    [BLACK_OUT, 0],
    [WAKE + 1, 0.05],
    [WAKE + 3, 0.5],
    [60, 0.5],
  ]),
  noise: curve([
    [0, 0],
    [12, 0.05],
    [BANG, 0.1],
    [BANG + 0.1, 1],
    [BANG + 1.6, 0.25],
    [27, 0.35],
    [IMPACT, 1],
    [WAKE + 2, 0.9],
    [WAKE + 5, 0.3],
    [60, 0.18],
  ]),
  doorLamp: curve([
    [0, 0],
    [UNLOCK - 1.4, 0],
    [UNLOCK - 1.2, 1],
    [60, 1],
  ]),
  high: curve([
    [0, 120],
    [6, 112],
    [12, 74],
    [BANG, 52],
    [20, 21],
    [24, 9],
    [SWAP, 6.2],
    [60, 6],
  ]),
  speed: curve([
    [0, 7600],
    [10, 7350],
    [BANG, 5400],
    [20, 2100],
    [SWAP, 320],
    [TOUCH, 62],
    [IMPACT + 0.6, 0],
    [60, 0],
  ]),
  heading: curve([
    [0, 0.34],
    [8, 0.16],
    [BANG, 0.06],
    [BANG + 1.2, -0.5],
    [18, -0.72],
    [22, -1.28],
    [25, -1.48],
    [60, -1.48],
  ]),
  pitch: curve([
    [0, 0.3],
    [6, 0.37],
    [12, 0.24],
    [BANG, 0.1],
    [BANG + 0.8, 0.34],
    [17.5, 0.02],
    [21, 0.22],
    [25, 0.33],
    [60, 0.33],
  ]),
  roll: curve([
    [0, 0.14],
    [8, 0.02],
    [BANG, -0.03],
    [BANG + 1, 0.62],
    [17.6, -0.36],
    [19.6, 0.24],
    [22, -0.1],
    [25, 0],
    [60, 0],
  ]),
  heat: curve([
    [0, 0],
    [7.2, 0],
    [11, 0.42],
    [BANG, 0.86],
    [17, 0.95],
    [19.8, 0.5],
    [22, 0.08],
    [23.6, 0],
    [60, 0],
  ]),
  cloud: curve([
    [0, 0],
    [23.6, 0],
    [25.3, 1],
    [26.05, 1],
    [27.2, 0],
    [60, 0],
  ]),
  shake: curve([
    [0, 0],
    [7.5, 0.02],
    [11, 0.2],
    [BANG - 0.1, 0.38],
    [BANG, 1],
    [BANG + 1.2, 0.6],
    [17, 0.62],
    [20, 0.5],
    [23, 0.34],
    [26, 0.42],
    [TOUCH - 0.05, 0.5],
    [TOUCH, 1.5],
    [IMPACT, 2.4],
    [BLACK_OUT + 0.4, 0],
    [60, 0],
  ]),
  weight: curve([
    [0, 0.002],
    [7.6, 0.002],
    [9.4, 0.18],
    [12, 1.05],
    [BANG, 1.5],
    [17, 1.9],
    [21, 1.25],
    [25, 1],
    [60, 1],
  ]),
  drag: curve([
    [0, 0],
    [8, 0],
    [12, 0.45],
    [BANG, 0.8],
    [18, 0.75],
    [22, 0.25],
    [TOUCH - 0.1, 0.12],
    [TOUCH + 0.1, 1.6],
    [IMPACT, 3.4],
    [BLACK_OUT + 0.5, 0],
    [60, 0],
  ]),
  engine: curve([
    [0, 0.16],
    [8, 0.2],
    [BANG, 0.42],
    [BANG + 0.1, 0.9],
    [BANG + 1.5, 0.45],
    [22, 0.4],
    [26, 0.85],
    [TOUCH, 1],
    [IMPACT, 0.4],
    [BLACK_OUT, 0],
    [60, 0],
  ]),
  wind: curve([
    [0, 0],
    [7.4, 0],
    [12, 0.5],
    [BANG, 0.72],
    [17, 0.95],
    [21, 0.7],
    [25.2, 0.62],
    [TOUCH, 0.8],
    [IMPACT, 0.3],
    [BLACK_OUT, 0],
    [60, 0],
  ]),
  hum: curve([
    [0, 1],
    [BANG, 1],
    [BANG + 0.1, 0.2],
    [BANG + 1, 0.6],
    [IMPACT, 0.5],
    [BLACK_OUT, 0],
    [WAKE + 2, 0.12],
    [60, 0.1],
  ]),
  music: curve([
    [0, 0.8],
    [9, 0.75],
    [BANG - 0.4, 0.45],
    [BANG, 0],
    [RAMP, 0],
    [DOWN + 1, 0.9],
    [60, 1],
  ]),
};

const NAMES = Object.keys(CURVES) as (keyof Beat)[];

export function beat(time: number): Beat {
  const out = {} as Beat;
  for (const name of NAMES) out[name] = CURVES[name](time);
  return out;
}

export function due<Name>(
  list: readonly (readonly [at: number, name: Name])[],
  before: number,
  now: number,
): { name: Name; late: number }[] {
  return list.filter(([at]) => at > before && at <= now).map(([at, name]) => ({ name, late: now - at }));
}
