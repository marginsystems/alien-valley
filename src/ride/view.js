// Where the camera sits: on the driver's place, or on a soft arm behind the machine that goes around rocks and never into the ground.
import * as T from 'three'
import {S} from './drive.js'
import {K, REST, SEATS} from './plan.js'

const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v, STEP = 1 / 120
const E = new T.Euler(0, 0, 0, 'YXZ'), Q = new T.Quaternion(), F = new T.Quaternion(), V = new T.Vector3()
// A value that goes after another one like a weight on a damped spring: neither its place nor its speed ever jumps.
class Soft { constructor() { this.v = this.w = this.to = 0 } put(v) { this.v = this.to = v; this.w = 0 } step(to, rate, h) { this.w += ((to - this.v) * rate * rate - this.w * 2 * rate) * h; this.v += this.w * h; return this.v } }

export class View {
  constructor(ground) { this.ground = ground; this.sway = [0, 0, 0, 0, 0, 0]; this.mode = null; this.x = new Soft(); this.y = new Soft(); this.z = new Soft(); this.turn = new Soft(); this.lift = new Soft(); this.left = 0; this.old = new Float64Array(5) }
  seat(camera, dt, ride, i, yaw, pitch) {
    const s = ride.drive.seen, d = ride.drive; if (this.mode !== i) { this.sway.fill(0); this.mode = i } const [x, y, z] = SEATS[i] ?? SEATS[0], w = this.sway
    // The head is not bolted to the seat: it gives a little against every push. Fixed steps, so it feels the same at any rate.
    const push = [clamp(-d.turn * s[S.v] * .004, -.03, .03), clamp(-d.vy * .018, -.035, .035), clamp(-ride.gain * .006, -.035, .035)]; for (let t = Math.min(dt, .1); t > 0; t -= .008) { const h = Math.min(t, .008); for (let k = 0; k < 3; k++) { w[k + 3] += ((push[k] - w[k]) * 90 - w[k + 3] * 13) * h; w[k] += w[k + 3] * h } }
    V.set(x * K + w[0], y * K + w[1], z * K + w[2]).applyMatrix4(ride.group.matrixWorld); camera.position.copy(V)
    // Of roll and pitch the eyes keep a part out: the neck holds the head up.
    E.set(0, s[S.yaw], 0); F.setFromEuler(E); Q.copy(F).slerp(ride.group.quaternion, .72); E.set(clamp(pitch - .05, -1.3, 1.3), Math.PI + clamp(yaw, -2.8, 2.8), 0); camera.quaternion.copy(Q).multiply(F.setFromEuler(E)); camera.updateMatrixWorld()
  }
  // How far the arm must be lifted so that nothing stands between the machine and the lens, which will be a little further soon.
  need(tx, ty, tz, a, tilt, arm, vx, vz) {
    const g = this.ground, flat = Math.cos(tilt) * arm, high = Math.sin(tilt) * arm; let need = 0
    for (let k = 0; k < 2; k++) { const ox = tx + vx * k * .35, oz = tz + vz * k * .35; for (let i = 0; i < 13; i++) { const t = .32 + .68 * i / 12, x = ox - Math.sin(a) * flat * t, z = oz - Math.cos(a) * flat * t, last = i > 9; let top = g.height(x, z); if (last) for (const [p, q] of ROUND) top = Math.max(top, g.height(x + p, z + q)); need = Math.max(need, (top + (last ? 1.3 : .5) - ty) / t - high) } }
    return Math.min(need, 14)
  }
  chase(camera, dt, ride, yaw, pitch) {
    const s = ride.drive.seen, d = ride.drive, g = this.ground, v = s[S.v], h = s[S.yaw], y = s[S.y] - REST, vx = v * Math.sin(h) + d.side * Math.cos(h), vz = v * Math.cos(h) - d.side * Math.sin(h), arm = 14.6, tilt = clamp(.235 - pitch, -.12, 1.25), o = this.old, spot = [s[S.x] + Math.sin(h) * 1.6, y, s[S.z] + Math.cos(h) * 1.6]
    if (this.mode !== 'chase' || Math.hypot(spot[0] - o[0], spot[2] - o[2]) > 12) { this.mode = 'chase'; this.x.put(spot[0]); this.y.put(y); this.z.put(spot[2]); this.turn.put(h); o.set(spot); this.left = 0; this.lift.put(this.need(spot[0], y + 2.9, spot[2], h + yaw, tilt, arm, 0, 0)) }
    // The weights hang on where the machine is, in fixed steps between the last picture and this one. They trail by a hand's
    // breadth at a walk and by two metres at full speed: that is what makes fast look fast.
    const aim = this.turn.to + wrap(h - this.turn.to), need = this.need(this.x.v, this.y.v + 2.9, this.z.v, this.turn.v + yaw, tilt, arm, this.x.w, this.z.w), n0 = this.left, n = Math.floor((n0 + Math.min(dt, .1)) / STEP + 1e-6), from = [o[0], o[1], o[2], this.turn.to]
    for (let i = 1; i <= n; i++) { const t = i / n; this.x.step(from[0] + (spot[0] - from[0]) * t, 13, STEP); this.z.step(from[2] + (spot[2] - from[2]) * t, 13, STEP); this.y.step(from[1] + (spot[1] - from[1]) * t, 6.5, STEP); this.turn.step(from[3] + (aim - from[3]) * t, 3.6 + Math.abs(v) * .12, STEP); this.lift.step(need, need > this.lift.v ? 7 : 2.4, STEP) }
    this.left = Math.max(0, n0 + Math.min(dt, .1) - n * STEP); if (n) { o.set(spot); this.turn.to = aim }
    const more = this.left, at = w => w.v + w.w * more, a = at(this.turn) + yaw, flat = Math.cos(tilt) * arm, tx = at(this.x), ty = at(this.y) + 2.9, tz = at(this.z), x = tx - Math.sin(a) * flat, z = tz - Math.cos(a) * flat, high = ty + Math.sin(tilt) * arm + at(this.lift)
    let low = -1e9; for (const [p, q] of ROUND) low = Math.max(low, g.height(x + p * .5, z + q * .5)); const over = high - low - .45, cy = over > .5 ? high : low + .45 + .5 * Math.exp((over - .5) / .5) // only if all else fails, and softly
    camera.position.set(x, cy, z); V.set(tx + Math.sin(a) * 2.2, ty - .15, tz + Math.cos(a) * 2.2); camera.up.set(0, 1, 0); camera.lookAt(V); camera.updateMatrixWorld()
  }
}
const ROUND = [[0, 0], [.7, 0], [-.7, 0], [0, .7], [0, -.7]]
