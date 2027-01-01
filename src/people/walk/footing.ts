import { Vector3 } from 'three';
import type { Point } from '../../world/types.ts';
import { clamp, lerp, smooth, softPlus, wrapAngle } from './curves.ts';

export interface Spot extends Point {
  yaw: number;
}
export type Along = Vector3 & { along: number };

export const FOOTING = Object.freeze({
  beside: 0.135,
  inline: 0.07,
  sideways: 0.62,
  reach: 0.44,
  toeIn: 14 * (Math.PI / 180),
  toeOut: 75 * (Math.PI / 180),
});

export function foothold(
  spot: Spot,
  other: Spot,
  side: number,
  yaw: number,
  ideal: Point,
  leg: number,
  scale = 1,
): Spot {
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  let dx = spot.x - other.x,
    dz = spot.z - other.z;
  const fore = Math.abs(dx * s + dz * c),
    out = side * (dx * c - dz * s),
    room = lerp(FOOTING.beside, FOOTING.inline, smooth((fore / scale - 0.16) / 0.24)) * scale,
    push = softPlus(room - out, 0.015 * scale);
  spot.x += side * c * push;
  spot.z -= side * s * push;
  const max = FOOTING.reach * leg;
  dx = spot.x - ideal.x;
  dz = spot.z - ideal.z;
  const far = Math.hypot(dx, dz);
  if (far > 0.7 * max) {
    const d = max - 0.3 * max * Math.exp((0.7 * max - far) / (0.3 * max));
    spot.x = ideal.x + (dx * d) / far;
    spot.z = ideal.z + (dz * d) / far;
    dx = spot.x - other.x;
    dz = spot.z - other.z;
    const near = Math.hypot(dx, dz) || 1e-6,
      more = softPlus(FOOTING.beside * 1.2 * scale - near, 0.02 * scale) / near;
    spot.x += dx * more;
    spot.z += dz * more;
  }
  const open = side * wrapAngle(spot.yaw - other.yaw);
  spot.yaw = other.yaw + side * clamp(open, -FOOTING.toeIn, FOOTING.toeOut);
  return spot;
}

export function sidestep(stride: number, scale = 1): number {
  return Math.asin(Math.min(1, (FOOTING.sideways * scale) / Math.max(stride, 1e-3)));
}

export const LEG_SHAPE = Object.freeze<[part: string, from: number, to: number][]>([
  ['thigh', 0.072, 0.057],
  ['shin', 0.057, 0.04],
  ['foot', 0.044, 0.044],
]);
const d1 = new Vector3(),
  d2 = new Vector3(),
  r = new Vector3();
export function closest(a: Vector3, b: Vector3, c: Vector3, d: Vector3, p: Along, q: Along): number {
  d1.subVectors(b, a);
  d2.subVectors(d, c);
  r.subVectors(a, c);
  const A = d1.dot(d1),
    E = d2.dot(d2),
    f = d2.dot(r),
    C = d1.dot(r),
    B = d1.dot(d2),
    den = A * E - B * B;
  let s = den > 1e-9 ? clamp((B * f - C * E) / den, 0, 1) : 0,
    t = (B * s + f) / E;
  if (t < 0) {
    t = 0;
    s = clamp(-C / A, 0, 1);
  } else if (t > 1) {
    t = 1;
    s = clamp((B - C) / A, 0, 1);
  }
  p.copy(a).addScaledVector(d1, s);
  q.copy(c).addScaledVector(d2, t);
  p.along = s;
  q.along = t;
  return p.distanceTo(q);
}
