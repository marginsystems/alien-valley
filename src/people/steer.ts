import type { ExplorerState } from './types.ts';
export const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export class Steer {
  declare face: number;
  declare goal: number;
  declare back: boolean;
  declare strafe: boolean;
  declare calm: number;
  declare turning: boolean;
  constructor(yaw = 0) {
    this.reset(yaw);
  }
  reset(yaw: number): void {
    this.face = this.goal = yaw;
    this.back = this.strafe = false;
    this.calm = 0;
    this.turning = false;
  }
  update(dt: number, { yaw, vx, vz }: Pick<ExplorerState, 'yaw' | 'vx' | 'vz'>): this {
    const v = Math.hypot(vx, vz);
    if (v > 0.3) {
      const off = wrap(Math.atan2(vx, vz) - yaw);
      this.back = Math.abs(off) > (this.back ? 1.7 : 2.0);
      this.calm = 0;
      this.turning = false;
      if (this.back) {
        this.goal = yaw + clamp(wrap(off + Math.PI), -0.55, 0.55);
        this.strafe = true;
      } else {
        const most = 1.02;
        this.goal = yaw + clamp(off, -most, most);
        this.strafe = Math.abs(off) > most + 0.06;
      }
    } else {
      const off = Math.abs(wrap(yaw - this.face));
      this.calm += dt;
      this.strafe = true;
      if (off > 0.9 || (off > 0.35 && this.calm > 1.4)) this.turning = true;
      if (this.turning) {
        this.goal = yaw;
        if (off < 0.06) this.turning = false;
      } else this.goal = this.face;
      if (off < 0.35 && !this.turning) this.calm = Math.min(this.calm, 1);
    }
    const d = wrap(this.goal - this.face),
      by = Math.min(Math.abs(d), dt * (4 + 9 * Math.abs(d)));
    this.face = wrap(this.face + Math.sign(d) * by);
    return this;
  }
}
