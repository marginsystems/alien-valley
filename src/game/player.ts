import * as T from 'three';
import { clamp, lerp } from '../animal/random.ts';
import type { Circle, Place, Point } from '../world/types.ts';
import type { Home, Move } from './types.ts';
const TALL = 1.7,
  LOW = 1.02,
  R = 0.3,
  WALK = 2.3,
  RUN = 5.4,
  SNEAK = 1.15,
  STEP = 0.42,
  G = 9.81;

export interface Terrain {
  height(x: number, z: number): number;
  half: number;
  push?(p: Point, radius: number): unknown;
  deep?(x: number, z: number): number;
  base?(x: number, z: number): number;
}

export type PlayerStep =
  | { kind: 'jump' }
  | { kind: 'land'; x: number; z: number; force: number; side?: undefined }
  | { kind: 'step'; x: number; z: number; side: number; heading: number; force: number };

export class Player {
  declare ground: Terrain;
  declare pos: T.Vector3;
  declare vel: T.Vector3;
  declare yaw: number;
  declare pitch: number;
  declare eye: T.Vector3;
  declare low: number;
  declare vLow: number;
  declare air: boolean;
  declare vy: number;
  declare walked: number;
  declare sway: number;
  declare dip: number;
  declare vDip: number;
  declare breath: number;
  declare y: number;
  declare vY: number;
  declare shake: number;
  declare time: number;
  declare speed: number;
  declare crouch: number;
  declare down: number;
  declare steps: PlayerStep[];
  declare foot: number;
  declare lean: number;
  declare turn: { x: number; y: number };
  declare pod: { walk(p: T.Vector3, radius: number): number | null } | null;
  declare solids: Circle[];
  declare puff: number;
  declare tmp?: T.Vector3;
  declare dir?: T.Vector3;
  declare slow?: number;
  declare push?: Point | null;
  declare edge?: boolean;
  declare moving?: number;
  declare bob: { x: number; y: number };
  declare roll: number;
  declare nod: number;
  constructor(ground: Terrain, { x, z, heading }: Place) {
    this.ground = ground;
    this.pos = new T.Vector3(x, ground.height(x, z), z);
    this.vel = new T.Vector3();
    this.yaw = heading;
    this.pitch = 0;
    this.eye = new T.Vector3();
    this.low = 0;
    this.vLow = 0;
    this.air = false;
    this.vy = 0;
    this.walked = 0;
    this.sway = 0;
    this.dip = 0;
    this.vDip = 0;
    this.breath = 0;
    this.y = this.pos.y;
    this.vY = 0;
    this.shake = 0;
    this.time = 0;
    this.speed = 0;
    this.crouch = 0;
    this.down = 0;
    this.steps = [];
    this.foot = 1;
    this.lean = 0;
    this.turn = { x: 0, y: 0 };
    this.pod = null;
    this.solids = [];
    this.puff = 0;
  }
  place({ x, y, z, heading }: Home, pitch = 0): void {
    this.pos.set(x, y ?? this.stand(x, z, y ?? 1e3), z);
    this.y = this.pos.y;
    this.vel.set(0, 0, 0);
    this.vY = this.vy = 0;
    this.yaw = heading;
    this.pitch = pitch;
    this.air = false;
    this.look();
  }
  look(dx = 0, dy = 0): void {
    this.yaw -= dx;
    this.pitch = clamp(this.pitch - dy, -1.35, 1.35);
  }

  stand(x: number, z: number, from?: number): number;
  stand(x: number, z: number): number {
    const g = this.ground,
      p = (this.tmp ??= new T.Vector3());
    p.set(x, this.pos.y, z);
    const floor = this.pod ? this.pod.walk(p, 0) : null;
    if (floor !== null && floor !== undefined) return floor;
    let h = g.height(x, z) * 2,
      top = -1e9;
    for (let i = 0; i < 6; i++) {
      const q = g.height(x + Math.sin(i * 1.047) * 0.17, z + Math.cos(i * 1.047) * 0.17);
      h += q;
      top = Math.max(top, q);
    }
    return Math.max(h / 8, top - 0.14);
  }
  free(x: number, z: number): boolean {
    const h = this.stand(x, z),
      up = h - this.pos.y;
    return up < (this.air ? 0.1 : STEP) + (this.air ? 0 : 0.0);
  }

  update(dt: number, want: Move): void {
    const n = Math.max(1, Math.ceil(dt * 70));
    this.steps.length = 0;
    this.time += dt;
    for (let i = 0; i < n; i++) this.tick(dt / n, want);
    this.look();
    this.compose(dt);
  }
  tick(dt: number, want: Move): void {
    const { pos, vel } = this,
      l = Math.hypot(want.x, want.z),
      k = l > 1 ? 1 / l : 1,
      ok = this.down <= 0;
    const goalLow = want.crouch || this.down > 0 ? 1 : 0;
    this.vLow += (130 * (goalLow - this.low) - 21 * this.vLow) * dt;
    this.low += this.vLow * dt;
    this.crouch = clamp(this.low, 0, 1);
    this.down = Math.max(0, this.down - dt);
    const top =
        (want.crouch ? SNEAK : want.run && want.z > 0.1 ? RUN : WALK) *
        (want.z < -0.1 ? 0.75 : 1) *
        (this.slow ?? 1) *
        (1 - 0.55 * Math.min(1, Math.max(0, (this.ground.deep?.(pos.x, pos.z) ?? 0) - 0.12) / 0.8)),
      s = Math.sin(this.yaw),
      c = Math.cos(this.yaw);
    const gx = ok ? (s * want.z - c * want.x) * k * top : 0,
      gz = ok ? (c * want.z + s * want.x) * k * top : 0;
    const grip = this.air ? 1.2 : l ? (top > 3 ? 5.5 : 8) : 9,
      m = 1 - Math.exp(-grip * dt);
    vel.x += (gx - vel.x) * m;
    vel.z += (gz - vel.z) * m;
    if (this.push) {
      vel.x += this.push.x;
      vel.z += this.push.z;
      this.push = null;
    }
    if (want.jump && !this.air && ok && !want.crouch) {
      this.vy = 3.7;
      this.air = true;
      this.steps.push({ kind: 'jump' });
    }
    const dx = vel.x * dt,
      dz = vel.z * dt;
    const far = Math.hypot(dx, dz),
      ox = pos.x,
      oz = pos.z;
    if (far > 1e-6) {
      const ux = dx / far,
        uz = dz / far,
        reach = far + R;
      let done = false;
      for (const a of [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35]) {
        const e = Math.sin(a),
          f = Math.cos(a),
          x = ux * f + uz * e,
          z = uz * f - ux * e;
        if (!this.free(pos.x + x * reach, pos.z + z * reach) || !this.free(pos.x + x * far, pos.z + z * far)) continue;
        pos.x += x * far * f;
        pos.z += z * far * f;
        done = true;
        break;
      }
      if (!done) {
        vel.x *= 0.5;
        vel.z *= 0.5;
      }
    }
    const edge = this.ground.half - 1.5;
    this.edge = Math.max(Math.abs(pos.x), Math.abs(pos.z)) > edge - 0.05;
    pos.x = clamp(pos.x, -edge, edge);
    pos.z = clamp(pos.z, -edge, edge);
    for (const o of this.solids) {
      const x = pos.x - o.x,
        z = pos.z - o.z,
        d = Math.hypot(x, z),
        r = o.r + R;
      if (d < r && d > 1e-4) {
        pos.x = o.x + (x / d) * r;
        pos.z = o.z + (z / d) * r;
      }
    }
    this.ground.push?.(pos, R);
    if (this.pod) this.pod.walk(pos, R);
    const mx = (pos.x - ox) / dt,
      mz = (pos.z - oz) / dt,
      went = Math.hypot(mx, mz);
    if (went < Math.hypot(vel.x, vel.z)) {
      vel.x = lerp(vel.x, mx, 0.4);
      vel.z = lerp(vel.z, mz, 0.4);
    }
    this.speed = went;
    const h = this.stand(pos.x, pos.z);
    if (this.air) {
      this.vy -= G * dt;
      pos.y += this.vy * dt;
      if (pos.y <= h && this.vy < 0) {
        const hard = -this.vy;
        pos.y = h;
        this.air = false;
        this.vDip -= hard * 0.32;
        this.steps.push({ kind: 'land', x: pos.x, z: pos.z, force: clamp(hard / 5, 0.3, 1) });
        this.vy = 0;
      }
    } else if (pos.y - h > 0.55) {
      this.air = true;
      this.vy = 0;
    } else pos.y = h;
    if (!this.air && went > 0.25) {
      const long = lerp(0.62, 1.16, clamp((went - 1) / 4.4, 0, 1)) * (this.crouch > 0.5 ? 0.8 : 1),
        was = this.walked;
      this.walked += (went * dt) / long;
      if (Math.floor(was) !== Math.floor(this.walked)) {
        this.foot = -this.foot;
        const wx = mx / went,
          wz = mz / went;
        this.steps.push({
          kind: 'step',
          x: pos.x - wz * -this.foot * 0.11 + wx * 0.1,
          z: pos.z - wx * this.foot * 0.11 + wz * 0.1,
          side: this.foot,
          heading: Math.atan2(wx, wz),
          force: clamp(0.3 + went * 0.09, 0.3, 0.8) * (this.crouch > 0.5 ? 0.45 : 1),
        });
      }
    }
    const e = this.air ? 0 : 1;
    this.moving = lerp(this.moving ?? 0, clamp(went / WALK, 0, 1.6) * e, 1 - Math.exp(-7 * dt));
    this.puff = clamp(this.puff + (went > 3.6 ? dt * 0.12 : -dt * 0.07), 0, 1);
    this.breath += dt * lerp(0.24, 0.62, this.puff);
    const w = 13;
    this.vY += (w * w * (pos.y - this.y) - 1.9 * w * this.vY) * dt;
    this.y += this.vY * dt;
    if (this.air) {
      this.y = lerp(this.y, pos.y, 0.3);
      this.vY = this.vy;
    }
    this.vDip += (-190 * this.dip - 17 * this.vDip) * dt;
    this.dip += this.vDip * dt;
    this.shake = Math.max(0, this.shake - dt * 1.4);
  }
  compose(_dt: number): void {
    const m = this.moving ?? 0,
      p = this.walked * Math.PI,
      run = clamp((this.speed - 3) / 2, 0, 1),
      q = this.shake * this.shake,
      t = this.time;
    this.bob = {
      x: Math.sin(p) * 0.017 * m * (1 + run * 0.5),
      y: -Math.abs(Math.sin(p)) * 0.03 * m * (1 + run * 0.4) + 0.015 * m,
    };
    const s = Math.sin(this.yaw),
      c = Math.cos(this.yaw),
      tall = lerp(TALL, LOW, this.crouch) - (this.down > 0 ? 0.35 * clamp(this.down * 2, 0, 1) : 0);
    this.eye.set(
      this.pos.x - c * this.bob.x,
      this.y + tall + this.bob.y + this.dip + Math.sin(this.breath * Math.PI * 2) * 0.004 * (1 + this.puff * 2),
      this.pos.z + s * this.bob.x,
    );
    const wet = this.ground.deep?.(this.pos.x, this.pos.z) ?? 0;
    if (wet > 0) {
      const bed = this.ground.base?.(this.pos.x, this.pos.z) ?? this.ground.height(this.pos.x, this.pos.z);
      this.eye.y = Math.max(this.eye.y, bed + wet + 0.2);
    }
    this.roll =
      Math.sin(p) * 0.0035 * m +
      (Math.sin(t * 31) + Math.sin(t * 23.7)) * 0.012 * q +
      (this.down > 0 ? 0.22 * Math.sin(clamp(this.down / 1.6, 0, 1) * Math.PI) : 0);
    this.nod = (Math.sin(t * 27.1) + Math.sin(t * 37.3)) * 0.009 * q;
  }
  aim(camera: T.Camera): void {
    camera.position.copy(this.eye);
    camera.rotation.set(0, 0, 0);
    camera.rotation.order = 'YXZ';
    camera.rotation.y = this.yaw + Math.PI;
    camera.rotation.x = this.pitch + this.nod;
    camera.rotation.z = this.roll;
    camera.updateMatrixWorld();
  }
  get forward(): T.Vector3 {
    const c = Math.cos(this.pitch);
    return (this.dir ??= new T.Vector3()).set(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c);
  }
}
