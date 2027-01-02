import * as T from 'three';

export interface Hanging {
  angle: number;
  speed: number;
}

const STEP = 1 / 240;

export class Charm {
  readonly tilt = new T.Vector2();
  private readonly speed = new T.Vector2();
  declare private readonly length: number;
  private rest = 0;

  constructor(length: number) {
    this.length = length;
  }

  update(dt: number, weight: T.Vector3): void {
    this.rest += Math.min(dt, 0.1);
    while (this.rest >= STEP) {
      this.rest -= STEP;
      const { x, y } = this.tilt;
      const pull = -weight.y / this.length;
      this.speed.x += (weight.x / this.length - Math.sin(x) * pull - this.speed.x * 0.9) * STEP;
      this.speed.y += (weight.z / this.length - Math.sin(y) * pull - this.speed.y * 0.9) * STEP;
      this.tilt.addScaledVector(this.speed, STEP);
      this.limit('x');
      this.limit('y');
    }
  }

  private limit(axis: 'x' | 'y'): void {
    if (Math.abs(this.tilt[axis]) < 1.35) return;
    this.tilt[axis] = Math.sign(this.tilt[axis]) * 1.35;
    this.speed[axis] *= -0.35;
  }
}

export class Flap {
  angle = 0;
  free = false;
  private speed = 0;
  private rest = 0;
  declare private readonly hang: T.Vector3;
  declare private readonly out: T.Vector3;
  declare private readonly length: number;

  constructor(up: T.Vector3, out: T.Vector3, length: number) {
    this.hang = up.clone().negate();
    this.out = out;
    this.length = length;
  }

  update(dt: number, weight: T.Vector3): number {
    if (!this.free) return 0;
    let knock = 0;
    this.rest += Math.min(dt, 0.1);
    while (this.rest >= STEP) {
      this.rest -= STEP;
      const along = weight.dot(this.hang);
      const away = weight.dot(this.out);
      const pull = (away * Math.cos(this.angle) - along * Math.sin(this.angle)) / this.length;
      this.speed += (pull * 1.5 - this.speed * 1.6) * STEP;
      this.angle += this.speed * STEP;
      if (this.angle < 0) {
        knock = Math.max(knock, -this.speed);
        this.angle = 0;
        this.speed *= -0.25;
      }
      if (this.angle > 2.2) {
        this.angle = 2.2;
        this.speed *= -0.3;
      }
    }
    return knock;
  }
}

export class Pen {
  declare readonly at: T.Vector3;
  readonly turn = new T.Quaternion();
  readonly spin = new T.Vector3(0.35, 0.22, -0.16);
  private readonly speed = new T.Vector3(0.006, 0.004, -0.011);
  private readonly axis = new T.Vector3();
  private readonly stepTurn = new T.Quaternion();
  private readonly along = new T.Vector3();
  private readonly lying = new T.Vector3();
  private readonly down = new T.Quaternion();
  private readonly settleTurn = new T.Quaternion();
  declare private readonly half: number;
  private rest = 0;

  constructor(at: T.Vector3, half: number) {
    this.at = at.clone();
    this.half = half;
  }

  update(dt: number, weight: T.Vector3): number {
    let knock = 0;
    this.rest += Math.min(dt, 0.1);
    while (this.rest >= STEP) {
      this.rest -= STEP;
      this.speed.addScaledVector(weight, STEP);
      this.at.addScaledVector(this.speed, STEP);
      knock = Math.max(knock, this.bounce(weight.length() > 2));
      const rate = this.spin.length();
      if (rate > 1e-4) {
        this.axis.copy(this.spin).divideScalar(rate);
        this.stepTurn.setFromAxisAngle(this.axis, rate * STEP);
        this.turn.premultiply(this.stepTurn).normalize();
      }
    }
    return knock;
  }

  private bounce(heavy: boolean): number {
    const along = this.along.set(0, 1, 0).applyQuaternion(this.turn);
    const low = 0.0045 + Math.abs(along.y) * this.half;
    let knock = 0;
    if (this.at.y < low) {
      this.at.y = low;
      if (this.speed.y < 0) {
        knock = -this.speed.y;
        this.speed.y *= -0.32;
        this.spin.set(along.z, 0, -along.x).multiplyScalar(along.y * (heavy ? 9 : 1));
        this.spin.y = this.speed.x * 6;
        this.speed.x *= 0.7;
        this.speed.z *= 0.7;
      }
      if (heavy) this.settle(along);
    }
    this.wall('x', -1.02, 1.02);
    this.wall('z', -2.3, 1.12);
    return knock;
  }

  private settle(along: T.Vector3): void {
    if (Math.abs(this.speed.y) > 0.06) return;
    this.lying.set(along.x, 0, along.z).normalize();
    this.down.setFromUnitVectors(along, this.lying);
    this.settleTurn.identity().slerp(this.down, 0.05);
    this.turn.premultiply(this.settleTurn);
    this.spin.multiplyScalar(0.96);
    this.speed.x *= 0.985;
    this.speed.z *= 0.985;
  }

  private wall(axis: 'x' | 'z', low: number, high: number): void {
    if (this.at[axis] < low) {
      this.at[axis] = low;
      this.speed[axis] = Math.abs(this.speed[axis]) * 0.4;
    } else if (this.at[axis] > high) {
      this.at[axis] = high;
      this.speed[axis] = -Math.abs(this.speed[axis]) * 0.4;
    }
  }
}
