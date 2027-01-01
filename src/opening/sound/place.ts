import { clamp } from '../../animal/random.ts';
import type { Vec3 } from '../plan.ts';

export interface Listener {
  x: number;
  y: number;
  z: number;
  heading: number;
}

export interface Reach {
  ref: number;
  roll: number;
}

export interface Placement {
  far: number;
  pan: number;
  gain: number;
  hz: number;
  late: number;
}

const SPEED_OF_SOUND = 340;
const NO_SIDE_WITHIN = 0.8;
const WIDEST_PAN = 0.92;
const OPEN_HZ = 17000;
const DULLEST_HZ = 1500;
const AIR_DULLS = 0.04;
const HEAD_DULLS = 0.6;
const HEAD_SOFTENS = 0.18;

export function placed([x, y, z]: Vec3, ear: Listener, { ref, roll }: Reach): Placement {
  const dx = x - ear.x;
  const dy = y - ear.y;
  const dz = z - ear.z;
  const flat = Math.hypot(dx, dz);
  const far = Math.hypot(flat, dy);
  const sin = Math.sin(ear.heading);
  const cos = Math.cos(ear.heading);
  const sided = flat > 1e-4 ? 1 / (flat + NO_SIDE_WITHIN) : 0;
  const left = (dx * cos - dz * sin) * sided;
  const back = Math.max(0, -(dx * sin + dz * cos) * sided);
  return {
    far,
    pan: clamp(-left * WIDEST_PAN, -1, 1),
    gain: (ref / (ref + roll * Math.max(0, far - ref))) * (1 - HEAD_SOFTENS * back),
    hz: clamp(OPEN_HZ / (1 + far * AIR_DULLS), DULLEST_HZ, OPEN_HZ) * (1 - HEAD_DULLS * back),
    late: far / SPEED_OF_SOUND,
  };
}
