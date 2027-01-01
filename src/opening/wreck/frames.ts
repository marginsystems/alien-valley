import { SHIP, TRENCH } from '../plan.ts';
import type { Vec3 } from '../plan.ts';

export type Pair = [number, number];

const cosHeading = Math.cos(SHIP.heading);
const sinHeading = Math.sin(SHIP.heading);
const cosPitch = Math.cos(SHIP.pitch);
const sinPitch = Math.sin(SHIP.pitch);
const cosRoll = Math.cos(SHIP.roll);
const sinRoll = Math.sin(SHIP.roll);

const RIGHT: Vec3 = [
  cosHeading * cosRoll + sinHeading * sinPitch * sinRoll,
  cosPitch * sinRoll,
  cosHeading * sinPitch * sinRoll - sinHeading * cosRoll,
];
const UP: Vec3 = [
  sinHeading * sinPitch * cosRoll - cosHeading * sinRoll,
  cosPitch * cosRoll,
  sinHeading * sinRoll + cosHeading * sinPitch * cosRoll,
];
const AHEAD: Vec3 = [sinHeading * cosPitch, -sinPitch, cosHeading * cosPitch];

const dot = (a: Vec3, b: Vec3): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export function toWorld(x: number, y: number, z: number): Vec3 {
  return [
    SHIP.x + RIGHT[0] * x + UP[0] * y + AHEAD[0] * z,
    SHIP.y + RIGHT[1] * x + UP[1] * y + AHEAD[1] * z,
    SHIP.z + RIGHT[2] * x + UP[2] * y + AHEAD[2] * z,
  ];
}

export function toShip(x: number, y: number, z: number): Vec3 {
  const offset: Vec3 = [x - SHIP.x, y - SHIP.y, z - SHIP.z];
  return [dot(offset, RIGHT), dot(offset, UP), dot(offset, AHEAD)];
}

export const TRENCH_LENGTH = Math.hypot(TRENCH.to.x - TRENCH.from.x, TRENCH.to.z - TRENCH.from.z);
const alongX = (TRENCH.to.x - TRENCH.from.x) / TRENCH_LENGTH;
const alongZ = (TRENCH.to.z - TRENCH.from.z) / TRENCH_LENGTH;

export const TRENCH_HEADING = Math.atan2(alongX, alongZ);

export function toTrench(x: number, z: number): Pair {
  const dx = x - TRENCH.from.x;
  const dz = z - TRENCH.from.z;
  return [dx * alongX + dz * alongZ, dx * alongZ - dz * alongX];
}

export function fromTrench(u: number, v: number): Pair {
  return [TRENCH.from.x + alongX * u + alongZ * v, TRENCH.from.z + alongZ * u - alongX * v];
}

export const SHIP_ALONG = toTrench(SHIP.x, SHIP.z)[0];
