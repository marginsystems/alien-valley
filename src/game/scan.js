// Which animal the scanner points at, and how far its scan has come. The nearer, the faster.
import {Vector3} from 'three'
import {clamp, lerp} from '../animal/random.js'
const SEE = 70, to = new Vector3()
// From how far the scanner reads an animal: a small one only from near, a giant from across the valley floor.
export const reachOf = a => clamp(9 + a.size * 2.4, 12, 36)

export class Scanner {
  constructor(ground) { this.ground = ground; this.shares = new Map(); this.target = null; this.on = false; this.raise = 0; this.vRaise = 0; this.still = 0; this.glow = 0; this.lit = null }
  // One line of sight has to be free of ground and walls (`wall(eye, point)`, given by the game): to the spot the player
  // points at, to the animal's middle, to its back or to its belly.
  clearView(eye, a, dir = null) {
    const f = a.focus, d = eye.distanceTo(f), at = this.spot ??= new Vector3()
    for (let k = dir ? 0 : 1; k < 4; k++) {
      if (k) at.set(f.x, f.y + [0, 0, .3, -.22][k] * a.size, f.z); else at.copy(eye).addScaledVector(dir, d)
      if (this.wall?.(eye, at)) continue
      let free = true; for (let i = 1; i < 14; i++) { const q = i / 14; if (this.ground.height(lerp(eye.x, at.x, q), lerp(eye.z, at.z, q)) > lerp(eye.y, at.y, q)) { free = false; break } }
      if (free) return true
    }
    return false
  }
  // Dust hides what is far, a big one later than a small one, and from the pod's window one sees further than from the ground.
  find(eye, dir, minds, dust = 0, mast = false) {
    let best = null, least = 1e9; const near = mast ? 26 : 15
    for (const m of minds) { // the one already aimed at keeps the scanner a little longer: legs and tails are wide
      const a = m.a, d = to.copy(a.focus).sub(eye).length(), off = Math.acos(clamp(to.dot(dir) / d, -1, 1)), wide = Math.atan(a.size * .55 / d) * (m === this.target ? 1.6 : 1); if (d - a.size * .5 > SEE - (SEE - near) * dust || off > wide + .05) continue
      const cost = Math.max(0, off - wide * .5) * 30 + d * .05 + (m === this.target ? -.6 : 0); if (cost < least && this.clearView(eye, a, dir)) { least = cost; best = m }
    }
    return best
  }
  // `mast`: inside the pod its antenna helps, so dust takes little of the reach. `known`: a set of the kinds already found. Returns the mind whose scan is finished now, or null.
  update(dt, {eye, dir, minds, want, known, dust = 0, mast = false, quick = null}) {
    const seen = this.find(eye, dir, minds, dust, mast); this.lost = seen ? 0 : (this.lost ?? 0) + dt; if (seen || this.lost > .35) this.target = seen
    const t = this.target, a = t?.a, kind = t?.kind; this.far = a ? Math.max(0, eye.distanceTo(a.focus) - a.size * .4) : 0
    const up = want ? 1 : 0; this.vRaise += (95 * (up - this.raise) - 16 * this.vRaise) * dt; this.raise += this.vRaise * dt
    const reach = a ? reachOf(a) * (1 - (mast ? .15 : .6) * dust) : 1, can = t && !known.has(kind) && this.far < reach; this.close = !!can; this.on = !!(want && can && this.raise > .6)
    this.rate = can ? 1 / lerp(3.2, 9, clamp((this.far - 3) / Math.max(4, reach - 3), 0, 1)) * (quick?.(kind) ? 2 : 1) : 0
    let done = null
    for (const [k, v] of this.shares) if (!(this.on && k === kind)) { const left = v - dt * .16; if (left <= 0) this.shares.delete(k); else this.shares.set(k, left) }
    if (this.on) { const v = (this.shares.get(kind) ?? 0) + dt * this.rate; if (v >= 1) { this.shares.delete(kind); done = t } else this.shares.set(kind, v) }
    this.share = kind ? this.shares.get(kind) ?? 0 : 0
    // The light on the skin: one sheet that travels back and forth, faster than the scan itself.
    const goal = this.on ? 1 : 0; this.glow += (goal - this.glow) * (1 - Math.exp(-dt * (goal ? 9 : 5))); if (this.on) { if (this.lit !== a) { this.dark(); this.sweep = 0 } this.lit = a }
    if (this.lit) {
      const s = this.lit.skin.scan, [z0, z1] = this.lit.wear.span, long = z1 - z0; this.sweep = (this.sweep ?? 0) + dt / clamp(long * .5, .8, 3.2)
      if (s) { s.x = z0 - long * .05 + (this.sweep % 1) * long * 1.35; s.y = this.glow * .55; s.z = clamp(long / 60, .02, .14); s.w = long * .16 }
      if (this.glow < .01) this.dark()
    }
    return done
  }
  dark() { const s = this.lit?.skin.scan; if (s) s.y = 0; this.lit = null }
}
