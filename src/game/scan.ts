import { Vector3 } from 'three';
import { clamp, lerp } from '../animal/random.ts';
import type { Creature } from '../animal/creature.ts';
import type { Animal, Kind } from './types.ts';
const SEE = 70,
  to = new Vector3();
export const reachOf = (a: Pick<Creature, 'size'>): number => clamp(9 + a.size * 2.4, 12, 36);

export interface Sight {
  eye: Vector3;
  dir: Vector3;
  minds: Animal[];
  want: boolean | undefined;
  known: Set<Kind>;
  dust?: number;
  mast?: boolean;
  quick?: ((kind: Kind) => boolean) | null;
}

export class Scanner {
  declare ground: { height(x: number, z: number): number };
  declare shares: Map<Kind, number>;
  declare target: Animal | null;
  declare on: boolean;
  declare raise: number;
  declare vRaise: number;
  declare still: number;
  declare glow: number;
  declare lit: Creature | null;
  declare spot?: Vector3;
  declare wall?: (eye: Vector3, at: Vector3) => boolean;
  declare lost?: number;
  declare far: number;
  declare close: boolean;
  declare rate: number;
  declare share: number;
  declare sweep?: number;
  constructor(ground: { height(x: number, z: number): number }) {
    this.ground = ground;
    this.shares = new Map();
    this.target = null;
    this.on = false;
    this.raise = 0;
    this.vRaise = 0;
    this.still = 0;
    this.glow = 0;
    this.lit = null;
  }
  clearView(eye: Vector3, a: Creature, dir: Vector3 | null = null): boolean {
    const f = a.focus,
      d = eye.distanceTo(f),
      at = (this.spot ??= new Vector3());
    for (let k = dir ? 0 : 1; k < 4; k++) {
      if (k) at.set(f.x, f.y + [0, 0, 0.3, -0.22][k] * a.size, f.z);
      else at.copy(eye).addScaledVector(dir!, d);
      if (this.wall?.(eye, at)) continue;
      let free = true;
      for (let i = 1; i < 14; i++) {
        const q = i / 14;
        if (this.ground.height(lerp(eye.x, at.x, q), lerp(eye.z, at.z, q)) > lerp(eye.y, at.y, q)) {
          free = false;
          break;
        }
      }
      if (free) return true;
    }
    return false;
  }
  find(eye: Vector3, dir: Vector3, minds: Animal[], dust = 0, mast = false): Animal | null {
    let best: Animal | null = null,
      least = 1e9;
    const near = mast ? 26 : 15;
    for (const m of minds) {
      const a = m.a,
        d = to.copy(a.focus).sub(eye).length(),
        off = Math.acos(clamp(to.dot(dir) / d, -1, 1)),
        wide = Math.atan((a.size * 0.55) / d) * (m === this.target ? 1.6 : 1);
      if (d - a.size * 0.5 > SEE - (SEE - near) * dust || off > wide + 0.05) continue;
      const cost = Math.max(0, off - wide * 0.5) * 30 + d * 0.05 + (m === this.target ? -0.6 : 0);
      if (cost < least && this.clearView(eye, a, dir)) {
        least = cost;
        best = m;
      }
    }
    return best;
  }
  update(dt: number, { eye, dir, minds, want, known, dust = 0, mast = false, quick = null }: Sight): Animal | null {
    const seen = this.find(eye, dir, minds, dust, mast);
    this.lost = seen ? 0 : (this.lost ?? 0) + dt;
    if (seen || this.lost > 0.35) this.target = seen;
    const t = this.target,
      a = t?.a,
      kind = t?.kind;
    this.far = a ? Math.max(0, eye.distanceTo(a.focus) - a.size * 0.4) : 0;
    const up = want ? 1 : 0;
    this.vRaise += (95 * (up - this.raise) - 16 * this.vRaise) * dt;
    this.raise += this.vRaise * dt;
    const reach = a ? reachOf(a) * (1 - (mast ? 0.15 : 0.6) * dust) : 1,
      can = t && !known.has(kind!) && this.far < reach;
    this.close = !!can;
    this.on = !!(want && can && this.raise > 0.6);
    this.rate = can
      ? (1 / lerp(3.2, 9, clamp((this.far - 3) / Math.max(4, reach - 3), 0, 1))) * (quick?.(kind!) ? 2 : 1)
      : 0;
    let done: Animal | null = null;
    for (const [k, v] of this.shares)
      if (!(this.on && k === kind)) {
        const left = v - dt * 0.16;
        if (left <= 0) this.shares.delete(k);
        else this.shares.set(k, left);
      }
    if (this.on) {
      const v = (this.shares.get(kind!) ?? 0) + dt * this.rate;
      if (v >= 1) {
        this.shares.delete(kind!);
        done = t;
      } else this.shares.set(kind!, v);
    }
    this.share = kind ? (this.shares.get(kind) ?? 0) : 0;
    const goal = this.on ? 1 : 0;
    this.glow += (goal - this.glow) * (1 - Math.exp(-dt * (goal ? 9 : 5)));
    if (this.on) {
      if (this.lit !== a) {
        this.dark();
        this.sweep = 0;
      }
      this.lit = a!;
    }
    if (this.lit) {
      const s = this.lit.skin.scan,
        [z0, z1] = this.lit.wear.span,
        long = z1 - z0;
      this.sweep = (this.sweep ?? 0) + dt / clamp(long * 0.5, 0.8, 3.2);
      if (s) {
        s.x = z0 + ((this.sweep % 1) * 1.24 - 0.04) * long;
        s.y = this.glow * 0.82;
        s.z = clamp(long / 40, 0.035, 0.26);
        s.w = long * 0.11;
      }
      if (this.glow < 0.01) this.dark();
    }
    return done;
  }
  dark(): void {
    const s = this.lit?.skin.scan;
    if (s) s.y = 0;
    this.lit = null;
  }
}
