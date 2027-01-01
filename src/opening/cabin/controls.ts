import * as T from 'three';
import { clamp, mix, smooth } from '../curve.ts';
import { EYE, type Vec3 } from '../plan.ts';
import { BLACK_OUT, STAND, WAKE } from '../story.ts';
import type { ScreenState } from './screens.ts';
import { Charm } from './swing.ts';

export type Pivots = Record<
  'yoke' | 'throttle' | 'pressure' | 'compass' | 'current' | 'breakers' | 'lead' | 'driver',
  Vec3
>;

const dial = new T.Vector3(0, 0.6, -0.8);
const along = new T.Vector3(0, 0, 1);
const across = new T.Vector3(1, 0, 0);

export function shoulder(eye: T.Vector3, sight: T.Vector3, screen: ScreenState): number {
  const [x, y, z] = EYE.seat;
  const distance = Math.max(Math.abs(eye.z - z), Math.abs(eye.y - y));
  const side = Math.abs(eye.x - x);
  if (side >= 0.34 || distance >= 0.24) return eye.x;
  const yaw = Math.atan2(sight.x, sight.z);
  const turn = smooth(1.46, 2.32, Math.abs(yaw)) * smooth(0.08, 0.32, Math.abs(sight.x));
  const seated = screen.speed === 0 ? smooth(STAND + 0.3, STAND - 0.5, screen.time) : 1;
  const lean = turn * seated * smooth(0.24, 0.15, distance) * smooth(0.34, 0.21, side);
  return mix(eye.x, x + Math.sign(yaw) * 0.33, lean);
}

class Hinge {
  readonly transform = new T.Matrix4();
  declare private readonly at: T.Vector3;
  declare private readonly back: T.Matrix4;

  constructor(at: Vec3) {
    this.at = new T.Vector3(...at);
    this.back = new T.Matrix4().makeTranslation(-at[0], -at[1], -at[2]);
  }

  swing(axis: T.Vector3, angle: number, stroke = 0): void {
    this.transform.makeRotationAxis(axis, angle).setPosition(this.at).multiply(this.back);
    this.transform.elements[14] += stroke;
  }
}

export class Controls {
  declare readonly matrices: T.Matrix4[];
  declare readonly spark: T.Vector3;
  declare private readonly tip: T.Vector3;
  private readonly hang = new Charm(0.38);
  private readonly rotation = new T.Euler();
  declare private readonly yoke: Hinge;
  declare private readonly throttle: Hinge;
  declare private readonly pressure: Hinge;
  declare private readonly compass: Hinge;
  declare private readonly current: Hinge;
  declare private readonly socket: T.Vector3;
  declare private readonly back: T.Matrix4;
  declare private readonly pull: T.Vector3;
  private readonly breakers = new T.Matrix4();
  private readonly lead = new T.Matrix4();
  private readonly driver = new T.Matrix4();
  private elapsed = -1;
  private distance = 0;
  private speed = 0;
  private bank = 0;
  private load = 0;

  constructor(pivots: Pivots) {
    this.yoke = new Hinge(pivots.yoke);
    this.throttle = new Hinge(pivots.throttle);
    this.pressure = new Hinge(pivots.pressure);
    this.compass = new Hinge(pivots.compass);
    this.current = new Hinge(pivots.current);
    this.socket = new T.Vector3(...pivots.lead);
    this.tip = this.socket.clone().add(new T.Vector3(0, -0.01, -0.454));
    this.spark = this.tip.clone();
    this.back = new T.Matrix4().makeTranslation(this.socket.clone().negate());
    this.pull = new T.Vector3(...pivots.breakers);
    const transforms = {
      yoke: this.yoke.transform,
      throttle: this.throttle.transform,
      pressure: this.pressure.transform,
      compass: this.compass.transform,
      current: this.current.transform,
      breakers: this.breakers,
      lead: this.lead,
      driver: this.driver,
    };
    this.matrices = (Object.keys(pivots) as (keyof Pivots)[]).map((key) => transforms[key]);
  }

  trip(): void {
    if (this.elapsed < 0) this.elapsed = 0;
  }

  update(dt: number, screen: ScreenState, weight: T.Vector3): void {
    const h = Math.min(dt, 0.1);
    const blackout = screen.time >= BLACK_OUT && screen.time < WAKE;
    if (this.elapsed < 0 && screen.speed === 0 && (blackout || screen.time > 60)) this.elapsed = 5;
    const broken = this.elapsed >= 0;
    if (broken) this.elapsed += h;
    const t = Math.max(0, this.elapsed);
    const kick = Math.sin(t * 22) * Math.exp(-t * 3);
    const running = smooth(0, 60, screen.speed);
    this.bank += (screen.roll - this.bank) * (1 - Math.exp(-h * 6));
    this.load += (screen.power - this.load) * (1 - Math.exp(-h * 9));
    const roll = -this.bank * 0.56 + 0.09 * kick;
    const stroke = 0.026 * Math.tanh((screen.pitch - 0.2) * 5 - weight.z * 0.07);
    this.yoke.swing(along, clamp(roll, -0.36, 0.36), stroke);
    this.throttle.swing(across, -0.4 + 0.76 * running * (0.34 + (0.66 * screen.speed) / 7600) + 0.04 * kick);
    this.pressure.swing(dial, 2.22 - running * (2.68 + screen.heat * 1.2) + kick * 0.63);
    this.compass.swing(dial, screen.heading + 0.3 * this.bank + kick * 0.24);
    this.current.swing(dial, 2.2 - this.load * (3.29 - screen.heat * 0.6) + kick * 0.5);
    const pop = 0.013 * smooth(0, 0.11, t);
    this.breakers.makeTranslation(this.pull.x * pop, this.pull.y * pop, this.pull.z * pop);
    if (!broken) return;
    this.hang.update(h, weight);
    const down = smooth(0.035, 0.63, t);
    const lean = clamp(this.hang.tilt.x * 0.32, -0.36, 0.36);
    const sag = clamp(this.hang.tilt.y * 0.34, -0.3, 0.54);
    this.rotation.set((-Math.PI / 2 - sag) * down, 0, lean * down, 'ZXY');
    this.lead.makeRotationFromEuler(this.rotation).setPosition(this.socket).multiply(this.back);
    this.spark.copy(this.tip).applyMatrix4(this.lead);
    const n = Math.max(1, Math.ceil(h * 120));
    for (let i = 0; i < n; i++) {
      this.speed += ((weight.x - 4 * this.speed) * h) / n;
      this.distance += (this.speed * h) / n;
      if (Math.abs(this.distance) > 0.086) {
        this.distance = Math.sign(this.distance) * 0.086;
        this.speed *= -0.23;
      }
    }
    this.driver.makeTranslation(this.distance, 0, 0);
  }
}
