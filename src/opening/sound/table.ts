import { clamp, lerp } from '../../animal/random.ts';
import { DOOR, SHIP } from '../plan.ts';
import type { Vec3 } from '../plan.ts';
import type { Reach } from './place.ts';

export type Home = 'room' | 'world' | 'near' | 'ears';

export interface Cue {
  home: Home;
  level: number;
  tone?: boolean;
  dry?: boolean;
  reach?: Reach;
  from?: Vec3;
}

export type CueName =
  | 'chime'
  | 'latch'
  | 'pen'
  | 'bang'
  | 'panel'
  | 'spark'
  | 'release'
  | 'cloud'
  | 'touch'
  | 'impact'
  | 'ring'
  | 'buckle'
  | 'hiss'
  | 'ramp'
  | 'step'
  | 'flare'
  | 'beacon'
  | 'chirp'
  | 'unlock'
  | 'done'
  | 'music'
  | 'creak'
  | 'tick'
  | 'drop';

export type LoopName = 'hum' | 'engine' | 'wind' | 'shake' | 'alarm' | 'fire';
export type LevelName = LoopName | 'drip' | 'music' | 'inside';

export interface LoopShape {
  gain: number;
  hz: number;
  rate: number;
}

export function aboard(x: number, y: number, z: number): Vec3 {
  const along = Math.sin(SHIP.heading);
  const across = Math.cos(SHIP.heading);
  return [SHIP.x + x * across + z * along, SHIP.y + y, SHIP.z - x * along + z * across];
}

export const FIRE_AT = aboard(1.3, 0.9, -4.45);
export const HULL_AT = aboard(0, 1.4, 0);
export const DOOR_AT = aboard(DOOR.outer, 1, DOOR.z);

const ARM: Reach = { ref: 2.5, roll: 1 };
const FAR_CALL: Reach = { ref: 12, roll: 0.3 };

export const EVERYWHERE: Reach = { ref: 6, roll: 1 };
export const BLAZE: Reach = { ref: 3, roll: 0.9 };

export const CUES: Record<CueName, Cue> = {
  chime: { home: 'room', level: 0.23, tone: true },
  latch: { home: 'room', level: 0.34 },
  pen: { home: 'room', level: 0.42 },
  bang: { home: 'room', level: 1.1 },
  panel: { home: 'room', level: 0.45 },
  spark: { home: 'room', level: 0.38 },
  release: { home: 'room', level: 0.48 },
  cloud: { home: 'room', level: 0.14, tone: true },
  touch: { home: 'room', level: 0.8 },
  impact: { home: 'room', level: 1.7, dry: true },
  ring: { home: 'ears', level: 0.12, tone: true },
  buckle: { home: 'near', level: 0.48 },
  hiss: { home: 'room', level: 0.18, dry: true, reach: ARM, from: DOOR_AT },
  ramp: { home: 'room', level: 0.55, reach: ARM, from: DOOR_AT },
  step: { home: 'near', level: 0.7, reach: ARM },
  flare: { home: 'world', level: 1.5, reach: { ref: 40, roll: 0.8 } },
  beacon: { home: 'world', level: 0.6, reach: FAR_CALL, tone: true },
  chirp: { home: 'world', level: 0.6, reach: FAR_CALL, tone: true },
  unlock: { home: 'near', level: 0.34, tone: true },
  done: { home: 'near', level: 0.32, tone: true },
  music: { home: 'near', level: 0.18 },
  creak: { home: 'room', level: 0.06, reach: ARM },
  tick: { home: 'room', level: 0.26, reach: ARM },
  drop: { home: 'room', level: 0.28, reach: ARM },
};

export const LOOPS: Record<LoopName, (value: number) => LoopShape> = {
  hum: (v) => ({ gain: 0.085 * v, hz: 900 + 2600 * v, rate: 0.94 + 0.06 * v }),
  engine: (v) => ({ gain: 0.36 * v ** 1.2, hz: 90 + 620 * v ** 1.6, rate: 0.78 + 0.26 * v }),
  wind: (v) => ({ gain: 0.24 * v ** 1.7, hz: 260 + 7200 * v ** 1.7, rate: 0.8 + 0.26 * v }),
  shake: (v) => ({ gain: 0.26 * v ** 1.3, hz: 900 + 10500 * v, rate: 0.88 + 0.22 * v }),
  alarm: (v) => ({ gain: 0.17 * v, hz: 1700 + 500 * v, rate: 1 }),
  fire: (v) => ({ gain: 0.3 * v, hz: 14000, rate: 1 }),
};

export const CUE_NAMES = Object.keys(CUES) as CueName[];
export const LOOP_NAMES = Object.keys(LOOPS) as LoopName[];

export const VOICE_LEVEL = 0.48;
export const DUCKED = 0.38;

const OPEN_HZ = 19000;
const THROUGH_HULL_HZ = 1100;

export interface Walls {
  roomGain: number;
  roomHz: number;
  worldGain: number;
  worldHz: number;
}

export function walls(inside: number): Walls {
  const v = clamp(inside, 0, 1);
  return {
    roomGain: lerp(0.42, 1, v),
    roomHz: lerp(1500, OPEN_HZ, v * v),
    worldGain: lerp(1, 0.5, v),
    worldHz: OPEN_HZ * (THROUGH_HULL_HZ / OPEN_HZ) ** v,
  };
}
