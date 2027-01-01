import type { BodyState, Tracked } from './types.ts';

const TAU = Math.PI * 2,
  wrap = (a: number) => a - TAU * Math.round(a / TAU),
  clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const LATE = 0.18,
  ON = 0.3,
  JUMP = 7;

export type Seen = BodyState & { at: number };

export class Track {
  declare seen: Seen[];
  declare off: number | null;
  declare o: Tracked;
  declare jumped?: boolean;
  constructor() {
    this.seen = [];
    this.off = null;
    this.o = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, crouch: 0 } as Tracked;
  }
  take(b: BodyState, at: number, now: number): boolean {
    const l = this.seen,
      end = l.at(-1);
    if (end && at <= end.at) return false;
    const off = now - at;
    this.off =
      this.off === null || Math.abs(off - this.off) > 2
        ? off
        : off < this.off
          ? off
          : this.off + (off - this.off) * 0.004;
    if (end && (Math.hypot(b.x - end.x, b.z - end.z) > JUMP || !!b.seat !== !!end.seat)) {
      l.length = 0;
      this.jumped = true;
    }
    l.push({ ...b, at, yaw: l.length ? l.at(-1)!.yaw + wrap(b.yaw - l.at(-1)!.yaw) : b.yaw });
    if (l.length > 30) l.shift();
    return true;
  }
  get last(): Seen | null {
    return this.seen.at(-1) ?? null;
  }
  at(now: number): Tracked | null {
    const l = this.seen,
      o = this.o;
    if (!l.length) return null;
    const t = now - this.off! - LATE;
    let i = l.length - 1;
    while (i > 0 && l[i].at > t) i--;
    const a = l[i],
      b = l[i + 1];
    if (i > 1) l.splice(0, i - 1);
    o.air = a.air;
    o.scan = a.scan;
    o.heat = a.heat;
    o.shut = a.shut;
    o.down = a.down;
    o.seat = a.seat;
    o.out = a.out;
    o.awake = a.awake;
    if (b && t >= a.at) {
      const h = b.at - a.at,
        k = clamp((t - a.at) / h, 0, 1),
        k2 = k * k,
        k3 = k2 * k,
        p = 2 * k3 - 3 * k2 + 1,
        q = (k3 - 2 * k2 + k) * h,
        r = 3 * k2 - 2 * k3,
        s = (k3 - k2) * h,
        m = h < 0.5 ? 1 : 0;
      o.x = a.x * p + b.x * r + (a.vx * q + b.vx * s) * m;
      o.z = a.z * p + b.z * r + (a.vz * q + b.vz * s) * m;
      for (const c of ['y', 'yaw', 'pitch', 'vx', 'vz', 'crouch'] as const) o[c] = a[c] + (b[c] - a[c]) * k;
    } else {
      const far = clamp(t - a.at, 0, 4),
        on = ON * (1 - Math.exp(-far / ON)),
        fade = Math.exp(-far / ON);
      Object.assign(o, {
        x: a.x + a.vx * on,
        y: a.y,
        z: a.z + a.vz * on,
        yaw: a.yaw,
        pitch: a.pitch,
        vx: a.vx * fade,
        vz: a.vz * fade,
        crouch: a.crouch,
      });
    }
    o.speed = Math.hypot(o.vx, o.vz);
    return o;
  }
}
