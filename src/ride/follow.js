// The crawler over a network. The one who drives sends `pack` about ten times a second; everybody else feeds what came to
// `Follow`, which plays it back a little late, so that a packet may be late or lost. Only the way over the ground travels: the
// springs, wheels and belts of a copy work on its own ground.
import {S, STEP} from './drive.js'

const TAU = Math.PI * 2, wrap = a => a - TAU * Math.round(a / TAU), clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v
export const LATE = .16, MOST = .55                            // seconds behind, and how long it goes on by itself

// Ten whole numbers: time (ms), x and z (mm), heading, speed, slip, turning, steering, switches, how hard the motors work.
export function pack(d, lamps) {
  const s = d.now, w = d.want
  return [Math.round(d.time * 1000), Math.round(s[S.x] * 1000), Math.round(s[S.z] * 1000), Math.round(wrap(s[S.yaw]) * 1e4), Math.round(s[S.v] * 1000), Math.round(d.side * 1000), Math.round(d.turn * 1e4), Math.round(s[S.steer] * 1000), (lamps ? 1 : 0) | (w.brake ? 2 : 0) | (w.boost ? 4 : 0) | (d.blocked > .5 ? 8 : 0), Math.round(d.feel.load * 100)]
}
const open = p => ({t: p[0] / 1000, x: p[1] / 1000, z: p[2] / 1000, yaw: p[3] / 1e4, v: p[4] / 1000, side: p[5] / 1000, turn: p[6] / 1e4, steer: p[7] / 1000, flags: p[8] | 0, load: p[9] / 100})
// Nothing gets further (the wide valley ends at 224 metres), faster or more turned than this: more is no packet of ours.
const REACH = [Infinity, 1e6, 1e6, 4e4, 4e4, 4e4, 1e5, 2e3, 15, 1e3]
const sound = p => Array.isArray(p) && p.length >= 10 && REACH.every((most, i) => Number.isFinite(p[i]) && Math.abs(p[i]) <= most)
const speed = q => [q.v * Math.sin(q.yaw) + q.side * Math.cos(q.yaw), q.v * Math.cos(q.yaw) - q.side * Math.sin(q.yaw)]

export class Follow {
  constructor() { this.seen = []; this.clock = 0; this.ahead = null; this.err = [0, 0, 0, 0, 0, 0]; this.at = {x: 0, z: 0, yaw: 0, v: 0, side: 0, turn: 0, steer: 0, flags: 0, load: 0}; this.next = {...this.at}; this.last = null }
  reset() { this.seen.length = 0; this.ahead = null; this.err.fill(0); this.last = null; this.jumped = false }
  get time() { return this.clock - this.ahead - LATE }
  // Takes a packet once, whoever calls how often. True when the machine was put somewhere else.
  take(p) {
    if (p === this.last || !sound(p)) return false; this.last = p; const q = open(p), list = this.seen, end = list.at(-1); let jump = false
    if (end) {
      if (list.some(o => o.t === q.t)) return false; if (Math.abs(q.t - end.t) > 3) { this.seen.length = 0; this.ahead = null; jump = true } else if (q.t < list[0].t) return false
    }
    const fresh = this.ahead == null, before = fresh ? null : {...this.path(this.time, this.next)}, was = before && speed(before)
    // The shortest way of any packet tells the clocks apart; if all get slower that drifts along.
    const off = this.clock - q.t, first = fresh; if (first) this.ahead = off; else this.ahead = off < this.ahead ? this.ahead + (off - this.ahead) * .5 : this.ahead + Math.min(off - this.ahead, .002)
    let i = list.length; while (i && list[i - 1].t > q.t) i--
    list.splice(i, 0, q); q.yaw = i ? list[i - 1].yaw + wrap(q.yaw - list[i - 1].yaw) : q.yaw; while (list.length > 24) list.shift()
    if (before) { const now = this.path(this.time, this.next), is = speed(now), dx = before.x - now.x, dz = before.z - now.z; if (Math.hypot(dx + this.err[0], dz + this.err[1]) > 8) { this.err.fill(0); jump = true } else { const e = this.err; e[0] += dx; e[1] += dz; e[2] += wrap(before.yaw - now.yaw); e[3] += was[0] - is[0]; e[4] += was[1] - is[1]; e[5] += before.turn - now.turn } }
    if (jump || first) this.jumped = true; return jump || first
  }
  // Where the packets say it is at a time: a curve through two of them, or on from the last one, slower and slower.
  path(t, o) {
    const l = this.seen, n = l.length; let i = n - 1; while (i > 0 && l[i].t > t) i--; const a = l[i], b = l[i + 1]
    if (b && t >= a.t) {
      const h = b.t - a.t, k = (t - a.t) / h, [ax, az] = speed(a), [bx, bz] = speed(b), k2 = k * k, k3 = k2 * k, p = 2 * k3 - 3 * k2 + 1, q = k3 - 2 * k2 + k, r = 3 * k2 - 2 * k3, s = k3 - k2, m = h < .6 ? h : 0
      o.x = a.x * p + b.x * r + (ax * q + bx * s) * m; o.z = a.z * p + b.z * r + (az * q + bz * s) * m; o.yaw = a.yaw * p + b.yaw * r + (a.turn * q + b.turn * s) * m; for (const c of ['v', 'side', 'turn', 'steer', 'load']) o[c] = a[c] + (b[c] - a[c]) * k; o.flags = k < .5 ? a.flags : b.flags; return o
    }
    const far = clamp(t - a.t, 0, 4), on = MOST * (1 - Math.exp(-far / MOST)), fade = Math.exp(-far / MOST), yaw = a.yaw + a.turn * on, mid = a.yaw + a.turn * on / 2; Object.assign(o, a); o.yaw = yaw
    o.x = a.x + (a.v * Math.sin(mid) + a.side * Math.cos(mid)) * on; o.z = a.z + (a.v * Math.cos(mid) - a.side * Math.sin(mid)) * on; o.v = a.v * fade; o.side = a.side * fade; o.turn = a.turn * fade; return o
  }
  // Moves the drive along by dt, in its own steps.
  run(d, p, dt) {
    dt = clamp(dt || 0, 0, .1); this.take(p); if (!this.seen.length) { d.update(dt, null); return this.at }
    if (this.jumped) { this.jumped = false; this.err.fill(0); this.path(this.time, this.at); const far = Math.hypot(d.now[S.x] - this.at.x, d.now[S.z] - this.at.z); if (far > 3) d.place(this.at.x, this.at.z, this.at.yaw); else { this.err[0] = d.now[S.x] - this.at.x; this.err[1] = d.now[S.z] - this.at.z; this.err[2] = wrap(d.now[S.yaw] - this.at.yaw) } }
    d.feel.hit *= Math.exp(-dt * 9); d.left += dt; const start = this.clock; let n = 0
    while (d.left >= STEP) {
      d.left -= STEP; n++; this.clock += STEP; const o = this.path(this.time, this.at), s = d.now, e = this.err, v0 = s[S.v]; for (let i = 0; i < 3; i++) { e[i + 3] -= (e[i] * 64 + e[i + 3] * 16) * STEP; e[i] += e[i + 3] * STEP } // what was foretold wrongly melts away without a jolt
      d.old.set(s)
      s[S.x] = o.x + this.err[0]; s[S.z] = o.z + this.err[1]; const yaw = o.yaw + this.err[2]; s[S.yaw] += wrap(yaw - s[S.yaw]); s[S.v] = o.v; s[S.steer] = o.steer; d.side = o.side; d.turn = o.turn; d.blocked = o.flags & 8 ? 1 : 0
      d.along = (d.along ?? 0) + (clamp((o.v - v0) / STEP, -9, 9) - (d.along ?? 0)) * .12; d.springs(d.along, o.turn * o.v); d.roll(STEP, o.flags & 8 ? o.load * 1.4 : 0); d.time = Math.max(0, this.time)
      const f = d.feel; f.load += (o.load - f.load) * .06; f.brake = o.flags & 2 ? 1 : 0; f.slip += (clamp(Math.abs(o.side) * .5 + (o.flags & 8 ? o.load * .5 : 0), 0, 1) - f.slip) * .06; d.want.brake = !!(o.flags & 2); d.want.boost = !!(o.flags & 4)
    }
    d.show(); return this.at
  }
}
