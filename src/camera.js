// The camera of a nature film: a long lens, low, smooth, never through the ground.
import * as T from 'three'
import {clamp} from './animal/random.js'
export class Chase {
  constructor(camera, ground) { this.camera = camera; this.ground = ground; this.at = new T.Vector3(); this.v = new T.Vector3(); this.yaw = 0; this.pitch = .06; this.far = 1; this.want = {yaw: 0, pitch: .06, zoom: 1}; this.side = 1; this.back = 0; this.way = 0; this.vy = this.vp = this.vf = 0; this.first = true }
  // A new animal is seen from the front, on the side where the low sun models it. `sun` is the way the light comes from.
  greet(way, sun, giant) {
    const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), cost = side => Math.abs(Math.abs(wrap(way + side * 1.05 - sun)) - 1.35) + Math.abs(wrap(way + side * 1.05 - sun - 1.35)) * .15
    this.side = cost(1) <= cost(-1) ? 1 : -1; this.want.yaw = 0; this.want.pitch = giant ? -.02 : .06; this.want.zoom = 1
    const to = way + this.side * 1.05; this.way = way; this.yaw += Math.PI * 2 * Math.round((to - this.yaw) / (Math.PI * 2))
  }
  drag(dx, dy) { this.want.yaw -= dx * .006; this.want.pitch = clamp(this.want.pitch + dy * .004, -.12, 1.1) }
  zoom(k) { this.want.zoom = clamp(this.want.zoom * k, .22, 3.2) }
  update(dt, focus, size, way = 0, led = false) {
    const c = this.camera, narrow = clamp(1.25 / c.aspect, 1, 2.1), goal = size * 1.02 / Math.tan(c.fov * Math.PI / 360) * this.want.zoom * narrow
    const spring = (x, v, to, w) => { const n = Math.max(1, Math.ceil(dt * 90)), h = dt / n; for (let i = 0; i < n; i++) { v += (w * w * (to - x) - 2 * w * v) * h; x += v * h } return [x, v] }
    // It turns with the animal, and moves behind it while somebody leads it.
    this.back += ((led ? 1 : 0) - this.back) * (1 - Math.exp(-dt * (led ? 2.2 : .8))); this.way += (way - this.way) * (1 - Math.exp(-dt * (led ? 3 : 1.2)))
    const turn = this.way + this.side * (1.05 + this.back * 1.35) + this.want.yaw
    if (this.first) { this.at.copy(focus); this.far = goal; this.yaw = turn; this.pitch = this.want.pitch; this.first = false }
    for (const k of ['x', 'y', 'z']) [this.at[k], this.v[k]] = spring(this.at[k], this.v[k], focus[k] + (this.lead?.[k] ?? 0), k === 'y' ? 3.2 : 6.5);
    [this.yaw, this.vy] = spring(this.yaw, this.vy, turn, 5); [this.pitch, this.vp] = spring(this.pitch, this.vp, this.want.pitch, 7); [this.far, this.vf] = spring(this.far, this.vf, goal, 3.2)
    const p = c.position.set(this.at.x + Math.sin(this.yaw) * Math.cos(this.pitch) * this.far, this.at.y + Math.sin(this.pitch) * this.far, this.at.z + Math.cos(this.yaw) * Math.cos(this.pitch) * this.far)
    // The camera rises over mounds and boulders that would hide the animal, down to its feet.
    const foot = Math.min(this.at.y - size * .25, this.ground.height(this.at.x, this.at.z) + size * .09)
    let need = 0; for (let i = 0; i < 12; i++) { const q = i / 16, x = p.x + (this.at.x - p.x) * q, z = p.z + (this.at.z - p.z) * q; need = Math.max(need, (this.ground.height(x, z) + size * .03 - p.y - (foot - p.y) * q) / (1 - q)) }
    this.over = (this.over ?? need) + (need - (this.over ?? need)) * (1 - Math.exp(-dt * (need > (this.over ?? 0) ? 6 : 1.5))); p.y += Math.min(this.over, this.far * .4)
    const floor = this.ground.height(p.x, p.z) + Math.max(.1, size * .05); if (p.y < floor) p.y = floor
    c.lookAt(this.at); c.near = Math.max(.02, this.far * .03); c.far = 4000; c.updateProjectionMatrix()
  }
}
