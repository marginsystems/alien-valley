import { BELT, HULL, K, PACE, RANGES, SQUASH, STEER, TYRE, UNITS, WHEEL, hubX, type Unit } from './plan.ts';
import type { Circle } from '../world/types.ts';
import type { RideWant } from './types.ts';

export interface Land {
  height(x: number, z: number): number;
  half?: number;
  solids?: Circle[];
  room?(x: number, z: number): number;
  stone?(x: number, z: number): number;
}

export interface Feel {
  load: number;
  pump: number;
  gravel: number;
  hit: number;
  slip: number;
  brake: number;
}

export interface Pedals {
  drive: number;
  steer: number;
  brake: boolean;
  boost: boolean;
  gear?: number;
}

export const STEP = 1 / 120;
const PARKED = 0.6;
const G = 9.81,
  N = UNITS.length,
  clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const LONG = 2 * WHEEL.z * K,
  BEND = (Math.tan(STEER.front) - Math.tan(STEER.rear)) / LONG;
const IP = 13,
  IR = 5,
  STIFF = 5.2,
  W = Math.sqrt(G * STIFF);
const WIDE = (WHEEL.x + WHEEL.half) * K,
  NOSE = HULL.front * K,
  TAIL = HULL.back * K;
const RIM = [-0.92, -0.7, -0.46, -0.23, 0, 0.23, 0.46, 0.7, 0.92].map((s) => [
  s * TYRE * K,
  (1 - Math.sqrt(1 - s * s)) * TYRE * K,
]);
const SHOE = [
  [-1.22, 0.16],
  [-0.86, 0],
  [-0.43, 0],
  [0, 0],
  [0.43, 0],
  [0.86, 0],
  [1.22, 0.16],
].map(([z, d]) => [z * K, d * K]);
const KEELS = [
  [0, -2.42, 6.1],
  [0, -2.42, -6.1],
  [0, 0.05, 3],
  [0, 0.05, 0],
  [0, 0.05, -3],
  [1.5, 0.05, 7.4],
  [-1.5, 0.05, 7.4],
  [1.5, 0.05, -7.4],
  [-1.5, 0.05, -7.4],
].map((p) => p.map((v) => v * K));
export const S = {
  x: 0,
  y: 1,
  z: 2,
  yaw: 3,
  pitch: 4,
  roll: 5,
  steer: 6,
  v: 7,
  hub: 8,
  tilt: 16,
  spin: 24,
  left: 32,
  right: 33,
  squash: 34,
  size: 42,
};

export class Drive {
  declare ground: Land;
  declare now: Float64Array;
  declare old: Float64Array;
  declare seen: Float64Array;
  declare vy: number;
  declare vp: number;
  declare vr: number;
  declare turn: number;
  declare side: number;
  declare push: number;
  declare time: number;
  declare left: number;
  declare hubV: Float64Array;
  declare pressed: Float64Array;
  declare under: Float64Array;
  declare load: Float64Array;
  declare flat: Float64Array;
  declare on: Uint8Array;
  declare fore: Float64Array;
  declare across: Float64Array;
  declare px: Float64Array;
  declare pz: Float64Array;
  declare slopeLong: number;
  declare slopeSide: number;
  declare feel: Feel;
  declare want: Pedals;
  declare quiet: number;
  declare blocked: number;
  declare parked: number;
  declare stoodX: number;
  declare stoodZ: number;
  declare wx: number;
  declare wy: number;
  declare wz: number;
  declare sole?: Float64Array;
  declare lean: number;
  declare scrape: number;
  declare feet: number;
  declare along?: number;
  constructor(ground: Land, { x = 0, z = 0, heading = 0 } = {}) {
    this.ground = ground;
    this.now = new Float64Array(S.size);
    this.old = new Float64Array(S.size);
    this.seen = new Float64Array(S.size);
    this.vy = 0;
    this.vp = 0;
    this.vr = 0;
    this.turn = 0;
    this.side = 0;
    this.push = 0;
    this.time = 0;
    this.left = 0;
    this.hubV = new Float64Array(N);
    this.pressed = new Float64Array(N);
    this.under = new Float64Array(N);
    this.load = new Float64Array(N);
    this.flat = new Float64Array(N).fill(1);
    this.on = new Uint8Array(N);
    this.fore = new Float64Array(N);
    this.across = new Float64Array(N);
    this.px = new Float64Array(N);
    this.pz = new Float64Array(N);
    this.slopeLong = 0;
    this.slopeSide = 0;
    this.feel = { load: 0, pump: 0, gravel: 0, hit: 0, slip: 0, brake: 0 };
    this.want = { drive: 0, steer: 0, brake: true, boost: false };
    this.quiet = 0;
    this.blocked = 0;
    this.parked = this.stoodX = this.stoodZ = 0;
    this.place(x, z, heading);
  }
  place(x: number, z: number, heading = 0): this {
    const s = this.now;
    s.fill(0);
    s[S.x] = x;
    s[S.z] = z;
    s[S.yaw] = heading;
    this.vy = this.vp = this.vr = this.turn = this.side = this.push = this.slopeLong = this.slopeSide = 0;
    this.left = 0;
    this.hubV.fill(0);
    this.pressed.fill(0);
    for (let i = 0; i < 3; i++) {
      let h = 0;
      const at: number[] = [];
      for (const u of UNITS) {
        this.where(u, u.x * K, u.rest * K);
        const c = this.reach(u, this.px[u.i], this.pz[u.i], heading);
        at.push(c - u.rest * K + (u.wheel ? -SQUASH * K : 0));
        if (u.wheel) h += at[u.i] / 4;
      }
      s[S.y] = h;
      s[S.pitch] = -Math.atan2((at[0] + at[1] - at[6] - at[7]) / 2, LONG);
      s[S.roll] = Math.atan2((at[0] + at[6] - at[1] - at[7]) / 2, 2 * WHEEL.x * K);
      for (const u of UNITS) {
        s[S.hub + u.i] = this.under[u.i] = this.reach(u, this.px[u.i], this.pz[u.i], heading);
        this.on[u.i] = 1;
      }
    }
    for (let i = 0; i < 360; i++) this.springs(0, 0, true);
    this.vy = this.vp = this.vr = 0;
    this.old.set(s);
    this.seen.set(s);
    this.feel.hit = this.feel.pump = 0;
    this.quiet = 0;
    return this;
  }
  world(x: number, y: number, z: number): void {
    const s = this.now,
      cp = Math.cos(s[S.pitch]),
      sp = Math.sin(s[S.pitch]),
      cr = Math.cos(s[S.roll]),
      sr = Math.sin(s[S.roll]),
      cy = Math.cos(s[S.yaw]),
      sy = Math.sin(s[S.yaw]);
    const a = x * cr - y * sr,
      b = x * sr + y * cr,
      c = b * sp + z * cp;
    this.wx = s[S.x] + a * cy + c * sy;
    this.wy = s[S.y] + b * cp - z * sp;
    this.wz = s[S.z] - a * sy + c * cy;
  }
  where(u: Unit, x: number, y: number): void {
    this.world(x, y, u.z * K);
    this.px[u.i] = this.wx;
    this.pz[u.i] = this.wz;
  }
  reach(u: Unit, x: number, z: number, yaw: number): number {
    const g = this.ground,
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    let best = -1e9;
    if (u.wheel) {
      const w = WHEEL.half * 0.62 * K;
      for (const [d, drop] of RIM) {
        const a = x + s * d,
          b = z + c * d;
        best = Math.max(best, g.height(a + c * w, b - s * w) - drop, g.height(a - c * w, b + s * w) - drop);
      }
      return best + TYRE * K;
    }
    const w = BELT.half * 0.6 * K,
      h = (this.sole ??= new Float64Array(SHOE.length));
    for (let i = 0; i < SHOE.length; i++) {
      const d = SHOE[i][0],
        a = x + s * d,
        b = z + c * d;
      h[i] = Math.max(g.height(a + c * w, b - s * w), g.height(a - c * w, b + s * w)) - SHOE[i][1];
    }
    const f = Math.max(h[5], h[6]),
      r = Math.max(h[0], h[1]),
      span = BELT.span * K;
    this.lean = clamp(Math.atan2(f - r, 2 * span), -0.48, 0.48);
    const t = Math.tan(this.lean);
    for (let i = 0; i < SHOE.length; i++) best = Math.max(best, h[i] - t * clamp(SHOE[i][0], -span, span));
    return best + BELT.r * K;
  }

  springs(along: number, across: number, still = false): void {
    const s = this.now,
      dt = STEP;
    let up = 0,
      tp = 0,
      tr = 0,
      pump = 0,
      feet = 0;
    const cy = Math.cos(s[S.yaw]),
      sy = Math.sin(s[S.yaw]);
    for (const u of UNITS) {
      const i = u.i,
        hub = S.hub + i,
        turned = s[S.yaw] + (u.wheel ? s[S.steer] * (u.end > 0 ? STEER.front : STEER.rear) : 0);
      this.world(u.x * K, 0, u.z * K);
      const cos = Math.max(0.6, Math.cos(s[S.pitch]) * Math.cos(s[S.roll])),
        local = (s[hub] - this.wy) / cos / K,
        x = u.wheel ? u.side * hubX(clamp(local, WHEEL.low, WHEEL.top)) : u.x;
      if (this.parked < PARKED) this.where(u, x * K, clamp(local, u.low, u.top) * K);
      const reach = still
          ? this.reach(u, this.px[i], this.pz[i], turned)
          : Math.min(this.reach(u, this.px[i], this.pz[i], turned), this.under[i] + 6 * dt),
        soft = u.wheel ? SQUASH * K * this.flat[i] : 0,
        floor = reach - soft;
      this.world(x * K, u.rest * K, u.z * K);
      const rest = this.wy,
        low = rest + (u.low - u.rest) * K * cos;
      const was = s[hub];
      this.hubV[i] -= 26 * dt;
      let y = was + this.hubV[i] * dt;
      const touch = y <= floor + 0.004;
      if (y <= floor) y = floor;
      if (y < low) y = low;
      this.hubV[i] = clamp((y - was) / dt, -9, 9);
      s[hub] = y;
      this.on[i] = touch && y > low - 1e-6 && floor >= low - 1e-4 ? 1 : 0;
      this.under[i] = reach;
      if (!u.wheel) {
        const own = this.on[i] ? this.lean : clamp(-s[S.pitch], -0.48, 0.48);
        s[S.tilt + i] += (own - s[S.tilt + i]) * Math.min(1, dt * 26);
      }
      const c = (y - rest) / cos,
        rate = clamp((c - this.pressed[i]) / dt, -4, 4);
      this.pressed[i] = c;
      pump += Math.abs(rate) * u.share;
      let f = 0;
      if (this.on[i]) {
        f = c < 0 ? 1 / (1 - STIFF * c * 1.15) : 1 + STIFF * c + 28 * c * c;
        f = Math.max(0, f * G + clamp(rate, -2.4, 1.5) * 2 * W * (rate > 0 ? 0.32 : 0.59)) * u.share;
        feet++;
      }
      this.load[i] += (f / (G * u.share) - this.load[i]) * Math.min(1, dt * 40);
      this.flat[i] += (clamp(this.load[i], 0, 1.25) - this.flat[i]) * dt * 9;
      s[S.squash + i] = u.wheel ? clamp(reach - y, 0, 0.13 * K) : 0;
      const dx = this.px[i] - s[S.x],
        dz = this.pz[i] - s[S.z],
        left = dx * cy - dz * sy,
        fore = dx * sy + dz * cy;
      up += f;
      tp -= fore * f;
      tr += left * f;
      this.fore[i] = fore;
      this.across[i] = left;
    }
    for (let pass = 0; pass < 3; pass++)
      for (const u of UNITS) {
        const i = u.i;
        this.world(u.x * K, u.top * K, u.z * K);
        const over = s[S.hub + i] - this.wy;
        if (over > 0) this.stop(this.across[i], this.fore[i], over, clamp(this.hubV[i] * 0.76, 0, 2.25), 0.025);
      }
    for (const [x, y, z] of KEELS) {
      this.world(x, y, z);
      const deep = this.ground.height(this.wx, this.wz) - this.wy;
      if (deep > 0 && (y > -1 || deep < 0.16)) {
        const dx = this.wx - s[S.x],
          dz = this.wz - s[S.z];
        this.stop(dx * cy - dz * sy, dx * sy + dz * cy, Math.min(deep, 0.06), 0, 0.02);
        s[S.v] *= 1 - 2.2 * dt;
        this.scrape = 1;
      }
    }
    this.vy += (up - G) * dt;
    this.vp += ((tp - along * 2.3 * 1.6) / IP) * dt;
    this.vr += ((tr + across * 2.3 * 0.85) / IR) * dt;
    if (feet) {
      this.vy *= 1 - 0.42 * dt;
      this.vp *= 1 - 0.47 * dt;
      this.vr *= 1 - 0.52 * dt;
    }
    const moved = Math.abs(s[S.v]) + Math.abs(this.push) + Math.hypot(s[S.x] - this.stoodX, s[S.z] - this.stoodZ);
    if (feet && moved < 0.05 && !still) this.parked += dt;
    else {
      this.parked = 0;
      this.stoodX = s[S.x];
      this.stoodZ = s[S.z];
    }
    const rub = still ? 0.03 : 0.03 * clamp((this.parked - PARKED) / 1.5, 0, 1);
    this.vy *= 1 - rub;
    this.vp *= 1 - rub;
    this.vr *= 1 - rub;
    s[S.y] += this.vy * dt;
    s[S.pitch] += this.vp * dt;
    s[S.roll] += this.vr * dt;
    for (const [k, v, most] of [
      [S.pitch, 'vp', 0.64],
      [S.roll, 'vr', 0.64],
    ] as const)
      if (Math.abs(s[k]) > most) {
        s[k] = Math.sign(s[k]) * most;
        this[v] = 0;
      }
    this.feel.pump += (pump - this.feel.pump) * Math.min(1, dt * 14);
    this.feet = feet;
  }
  stop(left: number, fore: number, deep: number, speed: number, spring: number): void {
    const s = this.now,
      k = 1 / (1 + (fore * fore) / IP + (left * left) / IR),
      push = deep * k;
    s[S.y] += push;
    s[S.pitch] -= (fore * push) / IP;
    s[S.roll] += (left * push) / IR;
    const v = this.vy - fore * this.vp + left * this.vr - speed;
    if (v < 0) {
      const j = -v * k * (1 + spring);
      this.vy += j;
      this.vp -= (fore * j) / IP;
      this.vr += (left * j) / IR;
      this.feel.hit = Math.max(this.feel.hit, -v);
    }
  }

  walls(): void {
    const s = this.now,
      g = this.ground,
      cy = Math.cos(s[S.yaw]),
      sy = Math.sin(s[S.yaw]);
    let hard = 0;
    const ask = (x: number, z: number, floor: number, most: number) => {
      const a = s[S.x] + x * cy + z * sy,
        b = s[S.z] - x * sy + z * cy,
        h = g.height(a, b);
      if (h - floor <= most) return;
      const e = 0.32;
      let nx = g.height(a - e, b) - g.height(a + e, b),
        nz = g.height(a, b - e) - g.height(a, b + e),
        l = Math.hypot(nx, nz);
      if (l < 0.05) {
        nx = s[S.x] - a;
        nz = s[S.z] - b;
        l = Math.hypot(nx, nz) || 1;
      }
      nx /= l;
      nz /= l;
      this.shove(a, b, nx, nz, Math.min(0.05, (h - floor - most) * 0.5));
      hard = 1;
    };
    const go = s[S.v] + this.push * 0.2 >= 0 ? 1 : -1;
    for (const u of UNITS) {
      const i = u.i;
      if (!this.on[i]) continue;
      const dx = this.px[i] - s[S.x],
        dz = this.pz[i] - s[S.z],
        x = dx * cy - dz * sy,
        z = dx * sy + dz * cy,
        turned = u.wheel ? s[S.steer] * (u.end > 0 ? STEER.front : STEER.rear) : 0,
        r = (u.wheel ? TYRE * 0.97 : BELT.span + BELT.r) * K,
        w = (u.wheel ? WHEEL.half : BELT.half) * 0.8 * K,
        floor = this.under[i] - (u.wheel ? TYRE : BELT.r) * K,
        rise = Math.max(0, this.slopeLong * go) * r,
        most = (u.wheel ? 0.82 : 0.86) + Math.min(0.45, rise);
      for (const e of [go, -go])
        for (const d of [-w, w])
          ask(
            x + Math.sin(turned) * r * e + Math.cos(turned) * d,
            z + Math.cos(turned) * r * e - Math.sin(turned) * d,
            floor,
            e === go ? most : most + 0.2,
          );
      ask(x + u.side * w * 1.3, z, floor, 0.9);
    }
    for (const [x, z] of [
      [-0.42, 6.62],
      [0.42, 6.62],
      [-0.42, -6.62],
      [0.42, -6.62],
    ]) {
      this.world(x * K, -2.4 * K, z * K);
      ask(x * K, z * K, this.wy, 0.14);
    }
    for (const [x, z] of [
      [-1.6, HULL.front],
      [0, HULL.front],
      [1.6, HULL.front],
      [-1.6, HULL.back],
      [0, HULL.back],
      [1.6, HULL.back],
    ]) {
      this.world(x * K, HULL.floor * K, z * K);
      ask(x * K, z * K, this.wy, 0.05);
    }
    if ((g.room?.(s[S.x], s[S.z]) ?? 20) < 7)
      for (const o of g.solids!) {
        const dx = o.x - s[S.x],
          dz = o.z - s[S.z];
        if (dx * dx + dz * dz > (o.r + 7) ** 2) continue;
        const lx = dx * cy - dz * sy,
          lz = dx * sy + dz * cy,
          px = clamp(lx, -WIDE, WIDE),
          pz = clamp(lz, TAIL, NOSE),
          ex = px - lx,
          ez = pz - lz,
          d = Math.hypot(ex, ez);
        if (d >= o.r) continue;
        const nx = d > 1e-4 ? ex / d : lx > 0 ? -1 : 1,
          nz = d > 1e-4 ? ez / d : 0;
        this.shove(
          s[S.x] + px * cy + pz * sy,
          s[S.z] - px * sy + pz * cy,
          nx * cy + nz * sy,
          nz * cy - nx * sy,
          Math.min(0.05, o.r - d),
        );
        hard = 1;
      }
    const far = (g.half ?? 60) - 3;
    for (const [x, z] of [
      [WHEEL.x + 0.6, HULL.front],
      [-WHEEL.x - 0.6, HULL.front],
      [WHEEL.x + 0.6, HULL.back],
      [-WHEEL.x - 0.6, HULL.back],
    ]) {
      const a = s[S.x] + (x * cy + z * sy) * K,
        b = s[S.z] + (-x * sy + z * cy) * K;
      if (Math.abs(a) > far) (this.shove(a, b, -Math.sign(a), 0, Math.min(0.05, Math.abs(a) - far)), (hard = 1));
      if (Math.abs(b) > far) (this.shove(a, b, 0, -Math.sign(b), Math.min(0.05, Math.abs(b) - far)), (hard = 1));
    }
    this.blocked += (hard - this.blocked) * 0.1;
  }
  ahead(dir: number, far: number): number {
    const s = this.now,
      g = this.ground,
      cy = Math.cos(s[S.yaw]),
      sy = Math.sin(s[S.yaw]),
      climb = Math.max(0, this.slopeLong * dir),
      bend = (BEND * s[S.steer]) / 2,
      z0 = (WHEEL.z + TYRE) * K * dir,
      floor = dir > 0 ? [this.under[0], this.under[1]] : [this.under[6], this.under[7]],
      mid = (floor[0] + floor[1]) / 2 - TYRE * K;
    if ((g.room?.(s[S.x], s[S.z]) ?? 20) < far + 7)
      for (const o of g.solids!) {
        const dx = o.x - s[S.x],
          dz = o.z - s[S.z],
          z = dx * sy + dz * cy,
          gap = z * dir - (dir > 0 ? NOSE : -TAIL);
        if (gap < 0 || gap - o.r > far) continue;
        const side = Math.max(0, Math.abs(dx * cy - dz * sy - bend * z * z) - WIDE);
        if (side < o.r) far = Math.min(far, Math.max(0, gap - Math.sqrt(o.r * o.r - side * side) - 0.1));
      }
    for (let d = 0.1; d < far; d += 0.22)
      for (const [x, low, most] of [
        [2.95, floor[0] - TYRE * K, 0.84],
        [3.9, floor[0] - TYRE * K, 0.84],
        [-2.95, floor[1] - TYRE * K, 0.84],
        [-3.9, floor[1] - TYRE * K, 0.84],
        [0, mid, 0.92],
      ]) {
        const z = z0 + d * dir - (x ? 0 : 0.8 * dir),
          w = x * K + bend * z * z,
          a = s[S.x] + w * cy + z * sy,
          b = s[S.z] - w * sy + z * cy;
        if (g.height(a, b) - low > most + climb * (d + 1.1) * 1.15) return Math.max(0, d - 0.12);
      }
    return far;
  }
  shove(a: number, b: number, nx: number, nz: number, out: number): void {
    const s = this.now,
      cy = Math.cos(s[S.yaw]),
      sy = Math.sin(s[S.yaw]),
      rx = a - s[S.x],
      rz = b - s[S.z],
      vx = s[S.v] * sy + this.side * cy + this.turn * rz,
      vz = s[S.v] * cy - this.side * sy - this.turn * rx,
      arm = rz * nx - rx * nz,
      k = 1 / (1 + (arm * arm) / 14);
    s[S.x] += nx * out * k;
    s[S.z] += nz * out * k;
    s[S.yaw] += (arm * out * k) / 14;
    const v = vx * nx + vz * nz;
    if (v >= 0) return;
    const j = Math.min(-v * k * 1.04, 1.3),
      ax = nx * j,
      az = nz * j;
    s[S.v] += ax * sy + az * cy;
    this.side += ax * cy - az * sy;
    this.turn += (arm * j) / 14;
    this.feel.hit = Math.max(this.feel.hit, -v * 0.8);
  }

  step(): void {
    const s = this.now,
      w = this.want,
      dt = STEP,
      f = this.feel,
      v0 = s[S.v],
      drive = clamp(w.drive || 0, -1, 1),
      top = (RANGES[w.gear!] ?? PACE.top) * (w.boost ? PACE.boost / PACE.top : 1);
    this.scrape = 0;
    const hold = 5.4 / Math.max(BEND * v0 * v0, 1e-6),
      ask = clamp(w.steer || 0, -1, 1) * Math.min(1, hold),
      quick = Math.abs(ask) < Math.abs(s[S.steer]) || ask * s[S.steer] < 0 ? 3.4 : 2.3;
    s[S.steer] += clamp((ask - s[S.steer]) * 9, -quick, quick) * dt;
    const u = this.under,
      _r = TYRE * K,
      long = (u[0] + u[1] - u[6] - u[7]) / 2 / LONG,
      wide = (u[0] + u[6] - u[1] - u[7]) / 2 / (2 * WHEEL.x * K);
    this.slopeLong += (long - this.slopeLong) * dt * 9;
    this.slopeSide += (wide - this.slopeSide) * dt * 9;
    const pull = G * Math.sin(Math.atan(this.slopeLong)),
      grip = this.feet / N;
    let a = 0,
      slow = 0;
    if (w.brake) slow = 8.2;
    else if (drive * v0 < -0.05) slow = 7.5;
    else {
      const goal = drive * (drive > 0 ? top : PACE.back),
        more = Math.abs(goal) - Math.abs(v0);
      if (Math.abs(drive) < 0.03 || more < 0)
        slow = Math.abs(drive) < 0.03 ? 1.9 + 0.06 * Math.abs(v0) : Math.min(2.5, -more * 2);
      else a = Math.sign(goal) * Math.min(more * 2.4, w.boost ? 4.6 : 3.8);
    }
    this.push += (a - this.push) * Math.min(1, dt * (Math.abs(a) > Math.abs(this.push) ? 6.5 : 12));
    if (slow) this.push *= 1 - Math.min(1, dt * 16);
    let force = 0;
    if (this.push) {
      const most = Math.min(6.4, (w.boost ? 36 : 30) / Math.max(Math.abs(v0), 3)) * grip;
      force = clamp(this.push + (Math.sign(this.push) === Math.sign(pull) ? pull : pull * 0.5), -most, most);
    }
    let v = v0 + (force - pull) * dt;
    const rub = slow * (0.25 + 0.75 * grip);
    if (slow) {
      const most = (rub + (Math.abs(v) < 0.4 || w.brake ? 7.5 * grip : 0)) * dt;
      v = Math.abs(v) <= most ? 0 : v - Math.sign(v) * (Math.abs(v) < 0.4 ? most : rub * dt);
    }
    if (Math.abs(v) > 0.3)
      for (const i of v > 0 ? [0, 1, 2, 3] : [6, 7, 4, 5]) {
        const q = UNITS[i],
          y = s[S.yaw],
          e = Math.sign(v) * 0.34,
          rise =
            (this.reach(q, this.px[i] + Math.sin(y) * e, this.pz[i] + Math.cos(y) * e, y) - u[i]) / 0.34 -
            Math.max(0, this.slopeLong * Math.sign(v)),
          fast = rise * Math.abs(v) - (q.wheel ? 2.6 : 3.6);
        if (fast > 0) {
          const less = Math.min(Math.abs(v) * 0.5, Math.min(14, fast * 3.2) * (q.wheel ? 1 : 0.4) * dt);
          v -= Math.sign(v) * less;
          f.hit = Math.max(f.hit, Math.min(2.2, fast * 0.25));
        }
      }
    if (Math.abs(v) > 1.2) {
      const free = this.ahead(Math.sign(v), (v * v) / 48 + 0.25),
        most = Math.sqrt(48 * free);
      if (Math.abs(v) > most) {
        const less = Math.min(Math.abs(v) - most, 36 * dt);
        f.hit = Math.max(f.hit, Math.min(3, Math.abs(v) * 0.3));
        v -= Math.sign(v) * less;
      }
    }
    s[S.v] = v;
    const crawl = Math.max(0, 1 - Math.abs(v) / 3) * (Math.abs(drive) > 0.05 && !w.brake ? 1 : 0),
      turn = v * BEND * s[S.steer] + crawl * 0.34 * s[S.steer] * (drive < 0 ? -1 : 1);
    this.turn += (turn - this.turn) * Math.min(1, dt * 8);
    const lean = G * Math.sin(Math.atan(this.slopeSide)),
      most = 7.4 * grip * dt;
    this.side -= (this.turn * v + lean) * dt;
    const keep = -this.side;
    this.side += clamp(keep, -most, most);
    const cy = Math.cos(s[S.yaw]),
      sy = Math.sin(s[S.yaw]);
    s[S.x] += (v * sy + this.side * cy) * dt;
    s[S.z] += (v * cy - this.side * sy) * dt;
    s[S.yaw] += this.turn * dt;
    this.walls();
    this.springs(clamp((s[S.v] - v0) / dt, -9, 6), clamp(this.turn * s[S.v], -7, 7));
    this.roll(dt, clamp(Math.abs(this.push) * this.blocked * 0.9, 0, 2) * Math.sign(this.push));
    f.load += (clamp(Math.abs(force) / 5, 0, 1) - f.load) * Math.min(1, dt * 6);
    f.brake = w.brake || slow > 7 ? 1 : 0;
    this.quiet =
      Math.abs(s[S.v]) +
        Math.abs(this.side) +
        Math.abs(this.turn) +
        Math.abs(this.vy) +
        Math.abs(this.vp) +
        Math.abs(this.vr) +
        Math.abs(s[S.steer]) <
      0.004
        ? this.quiet + dt
        : 0;
    f.slip +=
      (clamp(Math.abs(this.side) * 0.5 + Math.abs(this.push) * this.blocked * 0.25, 0, 1) - f.slip) *
      Math.min(1, dt * 8);
  }
  roll(dt: number, spin = 0): void {
    const s = this.now,
      v = s[S.v] + spin,
      w = this.turn,
      half = WHEEL.x * K,
      arm = BELT.x * K;
    for (const u of UNITS) if (u.wheel) s[S.spin + u.i] += ((v - w * u.side * half) / ((TYRE - SQUASH * 0.5) * K)) * dt;
    s[S.left] += (v - w * arm) * dt;
    s[S.right] += (v + w * arm) * dt;
  }

  update(dt: number, want?: RideWant | null): Float64Array {
    const w = this.want;
    w.gear = want?.gear! | 0;
    if (want) {
      w.drive = want.drive || 0;
      w.steer = want.steer || 0;
      w.brake = !!want.brake;
      w.boost = !!want.boost;
    } else {
      w.drive = w.steer = 0;
      w.brake = true;
      w.boost = false;
    }
    dt = clamp(dt || 0, 0, 0.1);
    const f = this.feel;
    f.hit *= Math.exp(-dt * 9);
    this.left += dt;
    if (this.quiet > 1 && !w.drive && !w.steer) {
      const n = Math.floor(this.left / STEP);
      this.left -= n * STEP;
      this.time += n * STEP;
      f.load = f.pump = f.slip = f.gravel = 0;
      f.brake = w.brake ? 1 : 0;
      return this.show();
    }
    while (this.left >= STEP) {
      this.left -= STEP;
      this.time += STEP;
      this.old.set(this.now);
      this.step();
    }
    let bare = 0;
    if (this.ground.stone)
      for (let i = 0; i < N; i++)
        if (this.on[i]) bare += Math.min(1, this.ground.stone(this.px[i], this.pz[i]) / 0.06) / N;
    f.gravel += (Math.min(1, Math.abs(this.now[S.v]) / 6) * (0.35 + 0.65 * bare) - f.gravel) * Math.min(1, dt * 8);
    return this.show();
  }
  show(): Float64Array {
    const t = this.left / STEP,
      a = this.old,
      b = this.now,
      o = this.seen;
    for (let i = 0; i < S.size; i++) o[i] = a[i] + (b[i] - a[i]) * t;
    return o;
  }
}
