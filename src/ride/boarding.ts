import * as T from 'three';
import { smooth } from '../animal/random.ts';
import { grips, onRails, type Grip } from './hands.ts';
import { K, LADDER } from './plan.ts';
import type { Ride } from './types.ts';

const BEGIN = 0.12,
  TOP = 1.68,
  END = 1.92;
const down = new T.Euler(0, 0, 0, 'YXZ');
export class Boarding {
  declare ride: Pick<Ride, 'group' | 'light'>;
  declare side: number;
  declare inward: boolean;
  declare time: number;
  declare hands: Grip[];
  declare start: T.Vector3;
  declare facing: T.Quaternion;
  constructor(ride: Pick<Ride, 'group' | 'light'>, side: number, inward: boolean, camera: T.Camera) {
    this.ride = ride;
    this.side = side;
    this.inward = inward;
    this.time = inward ? 0 : TOP - 0.001;
    this.hands = grips();
    this.start = camera.position.clone();
    this.facing = camera.quaternion.clone();
  }
  step(dt: number): boolean {
    this.time += this.inward ? dt : -dt;
    return this.time < 0 || this.time > END;
  }
  get atSeat(): boolean {
    return this.time >= TOP;
  }
  get ladder(): boolean {
    return this.time >= BEGIN && this.time < TOP;
  }
  get shutter(): number {
    return Math.max(
      1 - smooth(0.023, 0.12, Math.abs(this.time - BEGIN)),
      1 - smooth(0.046, 0.21, Math.abs(this.time - TOP)),
    );
  }
  pose(camera: T.PerspectiveCamera): void {
    if (!this.ladder) {
      if (this.inward && this.time < BEGIN) {
        camera.position.copy(this.start);
        camera.quaternion.copy(this.facing);
        camera.updateMatrixWorld();
      }
      return;
    }
    const { side, ride } = this;
    const t = (this.time - BEGIN) / (TOP - BEGIN),
      phase = Math.PI * (5.4 * t + 0.2);
    const lift = -0.97 + 2.55 * t - 0.043 * Math.sin(phase * 2);
    const span = 2 * Math.tan((camera.fov * Math.PI) / 360) * camera.aspect;
    const away = LADDER.x + Math.max(0.636, Math.min(1.64, 1.02 / span)) + 0.041 * Math.cos(phase * 2);
    camera.position.set(side * away * K, lift * K, 0.036 * Math.sin(phase)).applyMatrix4(ride.group.matrixWorld);
    const pitch = (this.inward ? 0.09 - 0.32 * t : -0.55 + 0.36 * t) + 0.021 * Math.sin(2 * phase);
    down.set(pitch, Math.PI - (side * Math.PI) / 2 + 0.032 * Math.cos(phase), 0.035 * Math.sin(phase));
    camera.quaternion.setFromEuler(down).premultiply(ride.group.quaternion);
    camera.updateMatrixWorld();
    onRails(this.hands, side, t);
  }
}
