import * as T from 'three';
import { SHIP } from './plan.ts';

export const LYING = new T.Quaternion().setFromEuler(new T.Euler(SHIP.pitch, SHIP.heading, SHIP.roll, 'YXZ'));
export const PLACE = new T.Matrix4().compose(new T.Vector3(SHIP.x, SHIP.y, SHIP.z), LYING, new T.Vector3(1, 1, 1));

const AXES = [new T.Vector3(), new T.Vector3(), new T.Vector3()] as const;
PLACE.extractBasis(AXES[0], AXES[1], AXES[2]);
export const [LEFT, UP, AHEAD] = AXES;

const spread = LEFT.x * AHEAD.z - LEFT.z * AHEAD.x;

export interface FloorSpot {
  x: number;
  z: number;
}

export function floorSpot(x: number, z: number, out: FloorSpot, high = 0): FloorSpot {
  const dx = x - SHIP.x - UP.x * high;
  const dz = z - SHIP.z - UP.z * high;
  out.x = (dx * AHEAD.z - dz * AHEAD.x) / spread;
  out.z = (LEFT.x * dz - LEFT.z * dx) / spread;
  return out;
}

export function worldOf(x: number, y: number, z: number, out: T.Vector3): T.Vector3 {
  return out.set(x, y, z).applyMatrix4(PLACE);
}
