// Whole strides as tables, for people far away: taken once from whatever moves the near ones. A look-up and two mixes.
import {Quaternion as Q, Vector3 as V} from 'three'
import {Body, spots} from './body.js'
const FRAMES = 24, flat = {half: 1e4, height: () => 0}, Y = new V(0, 1, 0)
// One kind of step, relative to where the person is: `v` metres a second along `way`, `dip` deep in the knees.
function* take(engine, {v, dip = 0, way = 0}) {
  const s = engine.join(flat), dt = engine.tick, list = [], vx = Math.sin(way) * v, vz = Math.cos(way) * v, one = new Body(); s.place({x: 0, y: 0, z: 0, yaw: 0}); let x = 0, z = 0, on = true, at = []
  for (let n = 0; n < (v ? 260 : 60) && at.length < 2; n++) { const k = Math.min(1, n / 25); x += vx * k * dt; z += vz * k * dt; s.step({x, y: 0, z, vx: vx * k, vz: vz * k, face: 0, strafe: Math.abs(way) > 1, dip}); s.read(one); const b = new Body().copy(one); b.p.x -= x; b.p.z -= z; list.push(b); const c = s.contacts[0]; if (v && n > 110 && c && !on) at.push(n); on = c; if (n % 20 === 19) yield }
  if (!v) return {v, poses: [list.at(-1)], long: 1}
  const [a, b] = at.length > 1 ? at : [list.length - 61, list.length - 1], n = b - a, poses = Array.from({length: FRAMES}, (_, i) => { const t = i / FRAMES * n, k = Math.floor(t), p = new Body().mix(list[a + k], list[a + k + 1], t - k), w = i / FRAMES; return p.mix(p, list[Math.max(0, a - n + k)], Math.max(0, w - .75) * 2) }) // the end runs into the beginning
  return {v, poses, long: n * dt * v}
}
export function* record(engine) { const kinds = {stand: {v: 0}, low: {v: 0, dip: .37}, walk: {v: 2.3}, run: {v: 5.4}, sneak: {v: 1.15, dip: .15}, back: {v: 1.7, way: Math.PI}}, out = {}; for (const k in kinds) out[k] = yield* take(engine, kinds[k]); return out }
const a = new Body(), turn = new Q()
export class Far {
  constructor() { this.phase = 0; this.body = new Body(); this.spots = spots() }
  read(c, to) { if (c.poses.length === 1) return to.copy(c.poses[0]); const t = (this.phase % 1) * FRAMES, k = Math.floor(t) % FRAMES; return to.mix(c.poses[k], c.poses[(k + 1) % FRAMES], t - Math.floor(t)) }
  update(dt, cycles, {x, y, z, vx, vz, crouch}, face) {
    const v = Math.hypot(vx, vz), ahead = vx * Math.sin(face) + vz * Math.cos(face), low = Math.min(1, Math.max(0, crouch)), go = ahead < -.3 ? cycles.back : cycles.walk, run = Math.min(1, Math.max(0, (v - 2.3) / 3.1)), long = low > .5 ? cycles.sneak.long : go.long + (cycles.run.long - go.long) * run
    this.phase += v * dt / long; this.read(go, this.body); if (run > .01 && ahead > 0) this.body.mix(this.body, this.read(cycles.run, a), run); if (low > .01) this.body.mix(this.body, this.read(cycles.sneak, a), low)
    const still = Math.max(0, 1 - v / 1.1); if (still) { a.copy(cycles.stand.poses[0]); if (low > .01) a.mix(a, cycles.low.poses[0], low); this.body.mix(this.body, a, still) }
    turn.setFromAxisAngle(Y, face); this.body.p.applyQuaternion(turn); this.body.p.x += x; this.body.p.y += y; this.body.p.z += z; for (const q of this.body.q) q.premultiply(turn); return this.body
  }
}

