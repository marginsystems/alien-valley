// Lets an animal go about its day: it follows the open ground, stops, looks, trots off again.
import {clamp, seeded} from './random.js'
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))

// Which way round a boulder or a ledge. Small stones are for the feet, big ones for the head. What is close ahead also slows it.
export function clear(w, ground, turn) {
  w.near = 0
  if (ground.half && !w.free) { // the edge of the valley floor, unless it is on its way out
    const out = Math.max(Math.abs(w.x), Math.abs(w.z)) - (ground.half - 5 - w.z1), away = Math.sin(w.yaw) * w.x + Math.cos(w.yaw) * w.z
    if (out > 0 && away > 0) turn = clamp(towards(w, 0, 0) * 1.5, -1, 1)
  }
  if (!ground.stone) return turn
  const H = w.plan.height, tall = o => clamp((o / H - .2) / .35, 0, 1), half = w.plan.width * .5 + H * .3, s = Math.sin(w.yaw), c = Math.cos(w.yaw), nose = w.z1, far = nose + Math.max(1.8 * H, w.v * 1.7)
  // A ledge counts by how far the ground jumps within a little more than half the animal's own height.
  const step = H * .3, ledge = (x, z) => clamp((Math.abs(ground.height(x + s * step, z + c * step) - ground.height(x - s * step, z - c * step)) / H - .42) / .3, 0, 1)
  let left = 0, right = 0
  for (let i = 0; i < 7; i++) {
    const q = i / 6, d = nose * .6 + (far - nose * .6) * q
    for (const e of [-1, -.35, .35, 1]) {
      const a = e * half * (1 + q * .5), x = w.x + s * d + c * a, z = w.z + c * d - s * a, over = Math.max(tall(ground.stone(x, z)), ledge(x, z), ground.room?.(x, z) < .3 ? 1 : 0); if (!over) continue
      const push = over * (1.35 - q); if (e > 0) left = Math.max(left, push); else right = Math.max(right, push)
      w.near = Math.max(w.near, over * (1 - q) * (Math.abs(e) < .5 ? 1 : .6))
    }
  }
  if (left + right < .02) { w.dodge = 0; return turn }
  // The side once chosen is kept until it is past.
  const way = w.dodge ||= left > right + .05 ? -1 : right > left + .05 ? 1 : turn < 0 ? -1 : 1
  return clamp(turn * (1 - Math.max(left, right)) + way * Math.max(left, right) * 2, -1, 1)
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
