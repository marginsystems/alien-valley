// Which way the hips face, from where somebody looks and where they go. Nobody runs sideways like a crab: the hips turn
// towards the way as far as chest and neck can make up for it, and going back they stay square and step backwards.
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a))
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export class Steer {
  constructor(yaw = 0) { this.reset(yaw) }
  reset(yaw) { this.face = this.goal = yaw; this.back = this.strafe = false; this.calm = 0; this.turning = false }
  update(dt, {yaw, vx, vz}) {
    const v = Math.hypot(vx, vz)
    if (v > .3) {
      const off = wrap(Math.atan2(vx, vz) - yaw); this.back = Math.abs(off) > (this.back ? 1.7 : 2.0); this.calm = 0; this.turning = false
      if (this.back) { this.goal = yaw + clamp(wrap(off + Math.PI), -.55, .55); this.strafe = true }
      else { const most = 1.02; this.goal = yaw + clamp(off, -most, most); this.strafe = Math.abs(off) > most + .06 }
    } else {
      // Standing, head and chest turn first. The feet follow when that gets uncomfortable, or after a moment.
      const off = Math.abs(wrap(yaw - this.face)); this.calm += dt; this.strafe = true
      if (off > .9 || off > .35 && this.calm > 1.4) this.turning = true
      if (this.turning) { this.goal = yaw; if (off < .06) this.turning = false } else this.goal = this.face
      if (off < .35 && !this.turning) this.calm = Math.min(this.calm, 1)
    }
    const d = wrap(this.goal - this.face), by = Math.min(Math.abs(d), dt * (4 + 9 * Math.abs(d))); this.face = wrap(this.face + Math.sign(d) * by); return this
  }
}
