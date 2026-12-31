// Lets an animal go about its day: it strolls, stops, looks, trots off, comes back.
import {clamp, seeded} from './random.js'
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
export class Pilot {
  constructor(walker, ground, seed = 1) { this.w = walker; this.ground = ground; this.r = seeded(seed ^ 0x3c1); this.left = 0; this.kind = 'walk'; this.goal = null }
  update(dt) {
    const {w, r, ground} = this, {plan} = w; this.left -= dt
    if (this.left < 0) {
      const o = r.next(), was = this.kind; this.kind = was === 'stand' ? 'walk' : o < .22 ? 'stand' : o < .62 ? 'walk' : o < .82 ? 'trot' : 'top'
      this.left = (this.kind === 'stand' ? r.range(2, 4) : this.kind === 'top' ? r.range(4, 7) : r.range(5, 10)) * (plan.giant ? 1.6 : 1)
      const a = w.yaw + r.range(-1.5, 1.5), far = r.range(12, 34) * (plan.giant ? 1.5 : 1); this.goal = {x: clamp(w.x + Math.sin(a) * far, -ground.half * .7, ground.half * .7), z: clamp(w.z + Math.cos(a) * far, -ground.half * .7, ground.half * .7)}
    }
    const d = wrap(Math.atan2(this.goal.x - w.x, this.goal.z - w.z) - w.yaw), close = Math.hypot(this.goal.x - w.x, this.goal.z - w.z)
    if (close < plan.height * 3) this.left = Math.min(this.left, .2)
    w.want.speed = this.kind === 'stand' ? 0 : plan[this.kind] * (Math.abs(d) > 1 ? .5 : 1); w.want.turn = this.kind === 'stand' ? 0 : clamp(d * 1.6, -1, 1)
  }
}
