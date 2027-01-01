import * as T from 'three';
import { S, type Land } from './drive.ts';
import { K, REST, SEATS } from './plan.ts';
import type { Ride } from './types.ts';

const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)),
  clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v),
  STEP = 1 / 120;
const E = new T.Euler(0, 0, 0, 'YXZ'),
  Q = new T.Quaternion(),
  F = new T.Quaternion(),
  V = new T.Vector3();
type Seen = Pick<Ride, 'drive' | 'group' | 'gain'>;
class Soft {
  declare v: number;
  declare w: number;
  declare to: number;
  constructor() {
    this.v = this.w = this.to = 0;
  }
  put(v: number) {
    this.v = this.to = v;
    this.w = 0;
  }
  step(to: number, rate: number, h: number) {
    this.w += ((to - this.v) * rate * rate - this.w * 2 * rate) * h;
    this.v += this.w * h;
    return this.v;
  }
}

export class View {
  declare ground: Pick<Land, 'height'>;
  declare sway: number[];
  declare mode: number | 'chase' | null;
  declare x: Soft;
  declare y: Soft;
  declare z: Soft;
  declare turn: Soft;
  declare lift: Soft;
  declare left: number;
  declare old: Float64Array;
  constructor(ground: Pick<Land, 'height'>) {
    this.ground = ground;
    this.sway = [0, 0, 0, 0, 0, 0];
    this.mode = null;
    this.x = new Soft();
    this.y = new Soft();
    this.z = new Soft();
    this.turn = new Soft();
    this.lift = new Soft();
    this.left = 0;
    this.old = new Float64Array(5);
  }
  seat(camera: T.Camera, dt: number, ride: Seen, i: number, yaw: number, pitch: number): void {
    const s = ride.drive.seen,
      d = ride.drive;
    if (this.mode !== i) {
      this.sway.fill(0);
      this.mode = i;
    }
    const [x, y, z] = SEATS[i] ?? SEATS[0],
      w = this.sway;
    const push = [
      clamp(-d.turn * s[S.v] * 0.004, -0.03, 0.03),
      clamp(-d.vy * 0.018, -0.035, 0.035),
      clamp(-ride.gain * 0.006, -0.035, 0.035),
    ];
    for (let t = Math.min(dt, 0.1); t > 0; t -= 0.008) {
      const h = Math.min(t, 0.008);
      for (let k = 0; k < 3; k++) {
        w[k + 3] += ((push[k] - w[k]) * 90 - w[k + 3] * 13) * h;
        w[k] += w[k + 3] * h;
      }
    }
    V.set(x * K + w[0], y * K + w[1], z * K + w[2]).applyMatrix4(ride.group.matrixWorld);
    camera.position.copy(V);
    E.set(0, s[S.yaw], 0);
    F.setFromEuler(E);
    Q.copy(F).slerp(ride.group.quaternion, 0.72);
    E.set(clamp(pitch, -1.3, 1.3), Math.PI + clamp(yaw, -2.8, 2.8), 0);
    camera.quaternion.copy(Q).multiply(F.setFromEuler(E));
    camera.updateMatrixWorld();
  }
  need(tx: number, ty: number, tz: number, a: number, tilt: number, arm: number, vx: number, vz: number): number {
    const g = this.ground,
      flat = Math.cos(tilt) * arm,
      high = Math.sin(tilt) * arm;
    let need = 0;
    for (let k = 0; k < 2; k++) {
      const ox = tx + vx * k * 0.35,
        oz = tz + vz * k * 0.35;
      for (let i = 0; i < 13; i++) {
        const t = 0.32 + (0.68 * i) / 12,
          x = ox - Math.sin(a) * flat * t,
          z = oz - Math.cos(a) * flat * t,
          last = i > 9;
        let top = g.height(x, z);
        if (last) for (const [p, q] of ROUND) top = Math.max(top, g.height(x + p, z + q));
        need = Math.max(need, (top + (last ? 1.3 : 0.5) - ty) / t - high);
      }
    }
    return Math.min(need, 14);
  }
  chase(camera: T.Camera, dt: number, ride: Pick<Seen, 'drive'>, yaw: number, pitch: number): void {
    const s = ride.drive.seen,
      d = ride.drive,
      g = this.ground,
      v = s[S.v],
      h = s[S.yaw],
      y = s[S.y] - REST,
      _vx = v * Math.sin(h) + d.side * Math.cos(h),
      _vz = v * Math.cos(h) - d.side * Math.sin(h),
      arm = 14.6,
      tilt = clamp(0.235 - pitch, -0.12, 1.25),
      o = this.old,
      spot = [s[S.x] + Math.sin(h) * 1.6, y, s[S.z] + Math.cos(h) * 1.6];
    if (this.mode !== 'chase' || Math.hypot(spot[0] - o[0], spot[2] - o[2]) > 12) {
      this.mode = 'chase';
      this.x.put(spot[0]);
      this.y.put(y);
      this.z.put(spot[2]);
      this.turn.put(h);
      o.set(spot);
      this.left = 0;
      this.lift.put(this.need(spot[0], y + 2.9, spot[2], h + yaw, tilt, arm, 0, 0));
    }
    const aim = this.turn.to + wrap(h - this.turn.to),
      need = this.need(this.x.v, this.y.v + 2.9, this.z.v, this.turn.v + yaw, tilt, arm, this.x.w, this.z.w),
      n0 = this.left,
      n = Math.floor((n0 + Math.min(dt, 0.1)) / STEP + 1e-6),
      from = [o[0], o[1], o[2], this.turn.to];
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      this.x.step(from[0] + (spot[0] - from[0]) * t, 13, STEP);
      this.z.step(from[2] + (spot[2] - from[2]) * t, 13, STEP);
      this.y.step(from[1] + (spot[1] - from[1]) * t, 6.5, STEP);
      this.turn.step(from[3] + (aim - from[3]) * t, 3.6 + Math.abs(v) * 0.12, STEP);
      this.lift.step(need, need > this.lift.v ? 7 : 2.4, STEP);
    }
    this.left = Math.max(0, n0 + Math.min(dt, 0.1) - n * STEP);
    if (n) {
      o.set(spot);
      this.turn.to = aim;
    }
    const more = this.left,
      at = (w: Soft) => w.v + w.w * more,
      a = at(this.turn) + yaw,
      flat = Math.cos(tilt) * arm,
      tx = at(this.x),
      ty = at(this.y) + 2.9,
      tz = at(this.z),
      x = tx - Math.sin(a) * flat,
      z = tz - Math.cos(a) * flat,
      high = ty + Math.sin(tilt) * arm + at(this.lift);
    let low = -1e9;
    for (const [p, q] of ROUND) low = Math.max(low, g.height(x + p * 0.5, z + q * 0.5));
    const over = high - low - 0.45,
      cy = over > 0.5 ? high : low + 0.45 + 0.5 * Math.exp((over - 0.5) / 0.5);
    camera.position.set(x, cy, z);
    V.set(tx + Math.sin(a) * 2.2, ty - 0.15, tz + Math.cos(a) * 2.2);
    camera.up.set(0, 1, 0);
    camera.lookAt(V);
    camera.updateMatrixWorld();
  }
}
const ROUND = [
  [0, 0],
  [0.7, 0],
  [-0.7, 0],
  [0, 0.7],
  [0, -0.7],
];
