import * as T from 'three';
import { clamp, smooth } from './curve.ts';
import { floorSpot, worldOf, type FloorSpot } from './frame.ts';
import { DOOR } from './plan.ts';

export interface Spot {
  x: number;
  y: number;
  z: number;
}

export interface Walker {
  walk(spot: Spot, radius?: number): number | null;
  inside(spot: Spot): number;
}

export interface Ramp {
  angle(): number;
  ground(x: number, z: number): number;
}

const ROOM = { right: -1.03, left: 1.47, back: -2.62, front: 1.2 };
const SEAT = { from: -0.16, to: 0.32, r: 0.33 };
const SHUT = 1.82;
const LEVEL = Math.PI / 2;
const WIDE = DOOR.wide / 2;

export class CabinWalk implements Walker {
  private readonly spot: FloorSpot = { x: 0, z: 0 };
  private readonly point = new T.Vector3();
  declare private readonly ramp: Ramp;

  constructor(ramp: Ramp) {
    this.ramp = ramp;
  }

  inside(spot: Spot): number {
    const at = floorSpot(spot.x, spot.z, this.spot);
    if (at.z < ROOM.back || at.z > ROOM.front + 0.6 || at.x < ROOM.right - 0.5) return 0;
    return 1 - smooth(1.5, 2.1, at.x);
  }

  walk(spot: Spot, radius = 0.3): number | null {
    const at = floorSpot(spot.x, spot.z, this.spot);
    const within = at.x > ROOM.right - 0.35 && at.x < DOOR.outer && at.z > ROOM.back - 0.3 && at.z < ROOM.front + 0.3;
    if (!within) return this.onRamp(spot, radius);
    if (radius > 0) {
      this.keepIn(at, radius);
      worldOf(at.x, 0, at.z, this.point);
      spot.x = this.point.x;
      spot.z = this.point.z;
    }
    return worldOf(at.x, 0, at.z, this.point).y;
  }

  private keepIn(at: FloorSpot, r: number): void {
    at.x = Math.max(at.x, ROOM.right + r);
    if (at.x > ROOM.left - r && Math.abs(at.z - DOOR.z) < WIDE) {
      this.keepInGate(at, r);
      return;
    }
    at.x = Math.min(at.x, ROOM.left - r);
    at.z = clamp(at.z, ROOM.back + r, ROOM.front - r);
    const nearest = clamp(at.z, SEAT.from, SEAT.to);
    const dz = at.z - nearest;
    const far = Math.hypot(at.x, dz);
    const least = SEAT.r + r;
    if (far >= least) return;
    if (far < 1e-5) at.x = least;
    else {
      at.x *= least / far;
      at.z = nearest + (dz * least) / far;
    }
    at.x = Math.max(at.x, ROOM.right + r);
  }

  private keepInGate(at: FloorSpot, r: number): void {
    const side = Math.sign(at.z - DOOR.z) || 1;
    const corner = DOOR.z + side * WIDE;
    const short = ROOM.left - at.x;
    const away = Math.sqrt(Math.max(0, r * r - Math.max(0, short) ** 2));
    at.z = side > 0 ? Math.min(at.z, corner - away) : Math.max(at.z, corner + away);
    if (this.ramp.angle() < LEVEL * 0.9) at.x = Math.min(at.x, SHUT - r);
  }

  private onRamp(spot: Spot, radius: number): number | null {
    const angle = this.ramp.angle();
    if (angle < LEVEL * 0.9) return null;
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    let high = 0;
    for (let i = 0; i < 3; i++) {
      const at = floorSpot(spot.x, spot.z, this.spot, high);
      high = DOOR.hinge.y + clamp((at.x - DOOR.hinge.x) / sin, 0, DOOR.leaf.long) * cos;
    }
    const { x, z } = this.spot;
    const along = (x - DOOR.hinge.x) / sin;
    if (along < -0.1 || along > DOOR.leaf.long || Math.abs(z - DOOR.z) > WIDE + (radius > 0 ? 0 : 0.02)) return null;
    const ground = this.ramp.ground(spot.x, spot.z);
    return Math.max(worldOf(x, high, z, this.point).y, ground);
  }
}

export function either(first: Walker, second: Walker): Walker {
  return {
    walk: (spot, radius) => first.walk(spot, radius) ?? second.walk(spot, radius),
    inside: (spot) => Math.max(first.inside(spot), second.inside(spot)),
  };
}

export function restingAngle(ground: Ramp['ground']): number {
  const point = new T.Vector3();
  for (let angle = LEVEL * 0.85; angle < LEVEL * 1.5; angle += 0.004) {
    let least = Infinity;
    for (const side of [-WIDE, 0, WIDE]) {
      const x = DOOR.hinge.x + Math.sin(angle) * DOOR.leaf.long;
      const y = DOOR.hinge.y + Math.cos(angle) * DOOR.leaf.long - DOOR.leaf.thick;
      worldOf(x, y, DOOR.z + side, point);
      least = Math.min(least, point.y - ground(point.x, point.z));
    }
    if (least < 0.01) return angle;
  }
  return LEVEL * 1.5;
}
