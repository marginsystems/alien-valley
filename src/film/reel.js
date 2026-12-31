// The film: a list of shots, each with its animals, what they do and one camera. Everything runs on a fixed clock,
// so any piece of a shot can be drawn on its own machine and the pieces fit.
import {Vector3} from 'three'
import {lerp, smooth, clamp} from '../animal/random.js'
import {towards, clear} from '../animal/pilot.js'
import {heard} from '../sound.js'
import {list as shots} from './shots.js'

const STEP = 1 / 60


export class Reel {
  constructor(film) { this.film = film; this.at = new Vector3(); this.names = Object.keys(shots) }
  async open(name) {
    const {film} = this; this.eye = false; const shot = this.shot = typeof name === 'string' ? shots[name] : name; film.clear(); film.world.clear?.(); this.t = 0; this.cast = []; this.heard = []
    for (const c of shot.cast) {
      const g = await film.nursery.grow(c.seed, c.form ? {form: c.form, ...c.wish} : {}), plan = g.plan, warm = c.warm ?? (plan.giant ? 6 : 4), pace = p => typeof p === 'number' ? p : plan[p] ?? 0
      const act = (c.act ?? [[0, c.pace ?? 'walk']]).map(([t, p, turn]) => [t, pace(p), turn]), v0 = act[0][1], way = c.heading ?? 0
      // Starts further back, so that it is in stride when the shot begins.
      const x = c.x - Math.sin(way) * v0 * warm * (c.back ?? .92), z = c.z - Math.cos(way) * v0 * warm * (c.back ?? .92), a = film.put(g, {x, z, heading: way})
      a.act = act; a.way = way; a.line = c; this.cast.push(a); a.onStep = (a, e) => { if (this.eye) this.heard.push({t: this.t, ...heard(a, e, film.camera, film.camera.position)}) }
      for (let t = 0; t < warm; t += STEP) this.drive(a, -warm + t, STEP)
    }
    film.focusOn(this.cast[shot.star ?? 0]); this.up = this.low = undefined; this.move(0); this.eye = true; return {secs: shot.secs, cast: this.cast.map(a => a.plan.name)}
  }
  drive(a, t, dt) {
    const w = a.walker, {act} = a; let k = 0; while (k < act.length - 1 && t >= act[k + 1][0]) k++
    const [, speed, turn] = act[k]; w.want.speed = speed
    if (turn === undefined) { // hold the line
      const c = a.line, s = (w.x - c.x) * Math.sin(a.way) + (w.z - c.z) * Math.cos(a.way) + Math.max(3 * a.plan.height, w.v * 1.4); w.want.turn = speed ? clear(w, this.film.ground, towards(w, c.x + Math.sin(a.way) * s, c.z + Math.cos(a.way) * s)) : 0
    } else w.want.turn = turn
    a.update(dt, this.film.world)
  }
  // The camera, from where the animals are.
  move(dt) {
    const {film, shot, cast} = this, a = cast[shot.star ?? 0], c = shot.camera, k = smooth(0, 1, clamp(this.t / shot.secs, 0, 1)), lin = clamp(this.t / shot.secs, 0, 1), of = v => Array.isArray(v) ? lerp(v[0], v[1], c.even ? lin : k) : v
    const s = a.size, w = a.walker, H = a.plan.height, L = a.plan.head.length, g = film.ground, goal = this.goal ??= new Vector3()
    if (c.on === 'head') goal.copy(w.head.base).addScaledVector(w.head.dir, L * .42); else if (c.on === 'feet') { goal.copy(a.focus); goal.y = g.height(goal.x, goal.z) + H * .3 } else goal.copy(a.focus)
    if (c.lift) goal.y += of(c.lift) * s; if (c.lead) { goal.x += Math.sin(w.yaw) * s * of(c.lead); goal.z += Math.cos(w.yaw) * s * of(c.lead) }
    // Follows a travelling animal without falling behind: it knows the speed, and only corrects slowly.
    if (!dt) { this.look = goal.clone(); this.vel = new Vector3(Math.sin(w.yaw) * w.v, 0, Math.cos(w.yaw) * w.v) } else {
      const q = (c.hold ?? (c.on === 'head' ? 6 : 3)) / Math.max(.7, Math.sqrt(H)); this.look.addScaledVector(this.vel, dt)
      const r = this.miss ??= new Vector3(); r.subVectors(goal, this.look); this.look.addScaledVector(r, 1 - Math.exp(-2 * q * dt)); this.vel.addScaledVector(r, q * q * dt)
    }
    const at = this.at.copy(this.look), unit = c.on === 'head' ? L : s, fov = of(c.fov ?? 28), far = of(c.far) * unit
    let eye
    if (c.stand) { // on a tripod
      const p = c.stand; eye = [p.x, g.height(p.x, p.z) + of(p.y ?? .5), p.z]
    } else {
      const yaw = (c.world ? 0 : a.way) + of(c.side), y = of(c.up ?? .2) * unit; eye = [at.x + Math.sin(yaw) * far, at.y + y, at.z + Math.cos(yaw) * far]
      const floor = g.height(eye[0], eye[2]) + Math.max(.08, .05 * s); if (eye[1] < floor) eye[1] = floor
      // Nothing may stand between: the camera rises until it sees the feet.
      const seen = () => { let need = 0; for (let i = 1; i < 14; i++) { const q = i / 16, x = lerp(eye[0], at.x, q), z = lerp(eye[2], at.z, q), y = lerp(eye[1], (w.girdles[0].base + at.y) / 2, q); need = Math.max(need, (g.height(x, z) + s * .04 - y) / (1 - q)) } return need }
      const lift = Math.min(seen(), far * .8); this.up = dt ? Math.max(this.up + (lift - this.up) * (1 - Math.exp(-dt * 2)), lift * .75) : lift; eye[1] += Math.max(0, this.up)
      this.low = lerp(this.low ?? eye[1], eye[1], dt ? 1 - Math.exp(-dt * 4) : 1); eye[1] = Math.max(this.low, floor)
    }
    // A hand holds it.
    const t = this.t, sway = (c.sway ?? .0022) * Math.hypot(eye[0] - at.x, eye[1] - at.y, eye[2] - at.z)
    film.look(eye, [at.x + sway * (Math.sin(t * 1.7) + .5 * Math.sin(t * 3.1 + 1)), at.y + sway * (Math.sin(t * 1.3 + 2) + .5 * Math.sin(t * 2.7)), at.z + sway * Math.sin(t * 1.1 + 4)], fov)
  }
  advance(dt) { const n = Math.max(1, Math.round(dt / STEP)); for (let i = 0; i < n; i++) { for (const a of this.cast) this.drive(a, this.t, dt / n); this.t += dt / n; this.move(dt / n) } }
}
