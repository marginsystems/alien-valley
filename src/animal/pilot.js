// Lets an animal go about its day: it follows the open ground, stops, looks, trots off again.
import {clamp, seeded} from './random.js'
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))

// Which way round a boulder. Small stones are for the feet, big ones for the head.
export function clear(w, ground, turn) {
  if (!ground.stone) return turn
  const H = w.plan.height, far = Math.max(1.6 * H, w.v * 1.6) + w.z1, half = w.plan.width * .5 + H * .25; let left = 0, right = 0
  for (const d of [.45, .75, 1.05]) for (const s of [-1, -.4, .4, 1]) {
    const a = w.yaw + s * .32, x = w.x + Math.sin(a) * far * d + Math.cos(w.yaw) * half * s * .6, z = w.z + Math.cos(a) * far * d - Math.sin(w.yaw) * half * s * .6
    const over = clamp((ground.stone(x, z) / H - .22) / .4, 0, 1) * (1.5 - d); if (s > 0) left = Math.max(left, over); else right = Math.max(right, over)
  }
  if (left + right < .02) return turn
  return clamp(turn + (left > right || (left === right && turn < 0) ? -1 : 1) * Math.max(left, right) * 2, -1, 1)
}
// Steers to a point.
export function towards(w, x, z) { return clamp(wrap(Math.atan2(x - w.x, z - w.z) - w.yaw) * 1.7, -1, 1) }

export class Pilot {
  constructor(walker, ground, seed = 1) {
    this.w = walker; this.ground = ground; this.r = seeded(seed ^ 0x3c1); this.left = 5; this.kind = 'walk'; this.p = {x: 0, z: 0}; this.side = this.r.range(-1, 1)
    this.k = 0; let best = 1e9; if (ground.path) for (let i = 0; i < 256; i++) { ground.path(i / 256, this.p); const d = Math.hypot(this.p.x - walker.x, this.p.z - walker.z); if (d < best) { best = d; this.k = i / 256 } }
    const a = ground.path?.(this.k + .01, {x: 0, z: 0}); this.way = a && Math.cos(Math.atan2(a.x - walker.x, a.z - walker.z) - walker.yaw) < 0 ? -1 : 1
  }
  update(dt) {
    const {w, r, ground, p} = this, {plan} = w; this.left -= dt
    if (this.left < 0) {
      const o = r.next(), was = this.kind; this.kind = was === 'stand' ? 'walk' : o < .2 ? 'stand' : o < .55 ? 'walk' : o < .8 ? 'trot' : 'top'
      this.left = (this.kind === 'stand' ? r.range(2, 4) : this.kind === 'top' ? r.range(4, 7) : r.range(6, 11)) * (plan.giant ? 1.6 : 1); this.side = r.range(-1, 1)
    }
    if (ground.path) { // a point on the way that stays ahead of the animal
      const ahead = Math.max(3, plan.height * 2.5 + w.v * 1.5)
      for (let i = 0; i < 40; i++) { ground.path(this.k, p); if (Math.hypot(p.x - w.x, p.z - w.z) > ahead) break; this.k += this.way * .002 }
    } else { p.x = Math.sin(w.time * .05) * 30; p.z = Math.cos(w.time * .05) * 30 }
    const stand = this.kind === 'stand', turn = towards(w, p.x + this.side, p.z + this.side)
    w.want.speed = stand ? 0 : plan[this.kind] * (Math.abs(turn) > .95 ? .55 : 1); w.want.turn = stand ? 0 : clear(w, ground, turn)
  }
}
