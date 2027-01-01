import * as T from 'three';
import { clamp, mix, smooth } from './curve.ts';
import { SHIP, TRENCH } from './plan.ts';
import { SWAP, TOUCH } from './story.ts';

export interface Pose {
  at: T.Vector3;
  turn: T.Quaternion;
}

export type GroundHeight = (x: number, z: number) => number;

const ALONG = { x: SHIP.x - TRENCH.from.x, z: SHIP.z - TRENCH.from.z };
const SLIDE = Math.hypot(ALONG.x, ALONG.z);
const WAY = { x: ALONG.x / SLIDE, z: ALONG.z / SLIDE };
const START_SPEED = 128;
const TOUCH_SPEED = 66;
const START_HEIGHT = 150;
const BELLY = 0.75;
const BRAKING = (TOUCH_SPEED * TOUCH_SPEED) / (2 * SLIDE);
const SLOWING = (START_SPEED - TOUCH_SPEED) / (TOUCH - SWAP);

export const STOP = TOUCH + TOUCH_SPEED / BRAKING;

export function runAt(time: number): number {
  if (time < TOUCH) {
    const before = TOUCH - time;
    return -(TOUCH_SPEED * before + 0.5 * SLOWING * before * before);
  }
  const since = Math.min(time, STOP) - TOUCH;
  return TOUCH_SPEED * since - 0.5 * BRAKING * since * since;
}

export function heightAt(time: number): number {
  const k = clamp((TOUCH - time) / (TOUCH - SWAP), 0, 1.2);
  return START_HEIGHT * (0.12 * k + 0.88 * k * k);
}

export class FlightPath {
  private readonly euler = new T.Euler(0, 0, 0, 'YXZ');
  declare private readonly ground: GroundHeight;

  constructor(ground: GroundHeight) {
    this.ground = ground;
  }

  pose(time: number, out: Pose): Pose {
    const left = SLIDE - runAt(time);
    const x = SHIP.x - WAY.x * left;
    const z = SHIP.z - WAY.z * left;
    const settled = smooth(SLIDE * 0.5, 0, left);
    const level = this.ground(TRENCH.from.x, TRENCH.from.z) + BELLY;
    const y = time < TOUCH ? level + heightAt(time) : mix(this.ground(x, z) + BELLY, SHIP.y, settled);
    const flying = 1 - smooth(TOUCH - 1.4, TOUCH, time);
    const bank = Math.sin((time - SWAP) * 1.45) * 0.1 * flying;
    const dive = mix(0.33, 0.05, smooth(SWAP - 0.5, TOUCH, time));
    const lying = smooth(TOUCH, STOP, time);
    this.euler.set(mix(dive, SHIP.pitch, lying), SHIP.heading + bank * 0.3, mix(bank, SHIP.roll, lying));
    out.at.set(x, y, z);
    out.turn.setFromEuler(this.euler);
    return out;
  }
}
