import { clamp, seeded } from './random.ts';
import type { Land, Random, Spot } from './types.ts';
import type { Walker } from './walker.ts';
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export function clear(w: Walker, ground: Land, turn: number): number {
  w.near = 0;
  if (ground.half && !w.free) {
    const out = Math.max(Math.abs(w.x), Math.abs(w.z)) - (ground.half - 5 - w.z1),
      away = Math.sin(w.yaw) * w.x + Math.cos(w.yaw) * w.z;
    if (out > 0 && away > 0) turn = clamp(towards(w, 0, 0) * 1.5, -1, 1);
  }
  if (!ground.stone) return turn;
  const H = w.plan.height,
    tall = (o: number) => clamp((o / H - 0.2) / 0.35, 0, 1),
    half = w.plan.width * 0.5 + H * 0.3,
    s = Math.sin(w.yaw),
    c = Math.cos(w.yaw),
    nose = w.z1,
    far = nose + Math.max(1.8 * H, w.v * 1.7);
  const step = H * 0.3,
    ledge = (x: number, z: number) =>
      clamp(
        (Math.abs(ground.height(x + s * step, z + c * step) - ground.height(x - s * step, z - c * step)) / H - 0.42) /
          0.3,
        0,
        1,
      );
  let left = 0,
    right = 0;
  for (let i = 0; i < 7; i++) {
    const q = i / 6,
      d = nose * 0.6 + (far - nose * 0.6) * q;
    for (const e of [-1, -0.35, 0.35, 1]) {
      const a = e * half * (1 + q * 0.5),
        x = w.x + s * d + c * a,
        z = w.z + c * d - s * a,
        over = Math.max(tall(ground.stone(x, z)), ledge(x, z), ground.room?.(x, z)! < 0.3 ? 1 : 0);
      if (!over) continue;
      const push = over * (1.35 - q);
      if (e > 0) left = Math.max(left, push);
      else right = Math.max(right, push);
      w.near = Math.max(w.near, over * (1 - q) * (Math.abs(e) < 0.5 ? 1 : 0.6));
    }
  }
  if (left + right < 0.02) {
    w.dodge = 0;
    return turn;
  }
  const way = (w.dodge ||= left > right + 0.05 ? -1 : right > left + 0.05 ? 1 : turn < 0 ? -1 : 1);
  return clamp(turn * (1 - Math.max(left, right)) + way * Math.max(left, right) * 2, -1, 1);
}
export function towards(w: Pick<Walker, 'x' | 'z' | 'yaw'>, x: number, z: number): number {
  return clamp(wrap(Math.atan2(x - w.x, z - w.z) - w.yaw) * 1.7, -1, 1);
}

export class Pilot {
  declare w: Walker;
  declare ground: Land;
  declare r: Random;
  declare left: number;
  declare kind: 'stand' | 'walk' | 'trot' | 'top';
  declare p: Spot;
  declare side: number;
  declare k: number;
  declare way: number;

  constructor(walker: Walker, ground: Land, seed = 1) {
    this.w = walker;
    this.ground = ground;
    this.r = seeded(seed ^ 0x3c1);
    this.left = 5;
    this.kind = 'walk';
    this.p = { x: 0, z: 0 };
    this.side = this.r.range(-1, 1);
    this.k = 0;
    let best = 1e9;
    if (ground.path)
      for (let i = 0; i < 256; i++) {
        ground.path(i / 256, this.p);
        const d = Math.hypot(this.p.x - walker.x, this.p.z - walker.z);
        if (d < best) {
          best = d;
          this.k = i / 256;
        }
      }
    const a = ground.path?.(this.k + 0.01, { x: 0, z: 0 });
    this.way = a && Math.cos(Math.atan2(a.x - walker.x, a.z - walker.z) - walker.yaw) < 0 ? -1 : 1;
  }
  update(dt: number): void {
    const { w, r, ground, p } = this,
      { plan } = w;
    this.left -= dt;
    if (this.left < 0) {
      const o = r.next(),
        was = this.kind;
      this.kind = was === 'stand' ? 'walk' : o < 0.2 ? 'stand' : o < 0.55 ? 'walk' : o < 0.8 ? 'trot' : 'top';
      this.left =
        (this.kind === 'stand' ? r.range(2, 4) : this.kind === 'top' ? r.range(4, 7) : r.range(6, 11)) *
        (plan.giant ? 1.6 : 1);
      this.side = r.range(-1, 1);
    }
    if (ground.path) {
      const ahead = Math.max(3, plan.height * 2.5 + w.v * 1.5);
      for (let i = 0; i < 40; i++) {
        ground.path(this.k, p);
        if (Math.hypot(p.x - w.x, p.z - w.z) > ahead) break;
        this.k += this.way * 0.002;
      }
    } else {
      p.x = Math.sin(w.time * 0.05) * 30;
      p.z = Math.cos(w.time * 0.05) * 30;
    }
    const stand = this.kind === 'stand',
      turn = towards(w, p.x + this.side, p.z + this.side);
    w.want.speed = stand ? 0 : plan[this.kind as 'walk' | 'trot' | 'top'] * (Math.abs(turn) > 0.95 ? 0.55 : 1);
    w.want.turn = stand ? 0 : clear(w, ground, turn);
  }
}
