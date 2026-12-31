// The camera of a nature film: a long lens, low, smooth, never through the ground.
import * as T from 'three'
import {clamp} from './animal/random.js'
export class Chase {
  constructor(camera, ground) { this.camera = camera; this.ground = ground; this.at = new T.Vector3(); this.v = new T.Vector3(); this.yaw = .62; this.pitch = .1; this.far = 1; this.want = {yaw: .62, pitch: .1, zoom: 1}; this.vy = this.vp = this.vf = 0; this.first = true }
  drag(dx, dy) { this.want.yaw -= dx * .006; this.want.pitch = clamp(this.want.pitch + dy * .004, -.12, 1.1) }
  zoom(k) { this.want.zoom = clamp(this.want.zoom * k, .22, 3.2) }
  update(dt, focus, size, heading = 0) {
    const c = this.camera, narrow = clamp(1.25 / c.aspect, 1, 2.1), goal = size * 1.02 / Math.tan(c.fov * Math.PI / 360) * this.want.zoom * narrow
    const spring = (x, v, to, w) => { const n = Math.max(1, Math.ceil(dt * 90)), h = dt / n; for (let i = 0; i < n; i++) { v += (w * w * (to - x) - 2 * w * v) * h; x += v * h } return [x, v] }
    if (this.first) { this.at.copy(focus); this.far = goal; this.yaw = this.want.yaw; this.pitch = this.want.pitch; this.first = false }
    for (const k of ['x', 'y', 'z']) [this.at[k], this.v[k]] = spring(this.at[k], this.v[k], focus[k] + (this.lead?.[k] ?? 0), k === 'y' ? 3.2 : 6.5);
    [this.yaw, this.vy] = spring(this.yaw, this.vy, this.want.yaw, 7); [this.pitch, this.vp] = spring(this.pitch, this.vp, this.want.pitch, 7); [this.far, this.vf] = spring(this.far, this.vf, goal, 3.2)
    const p = c.position.set(this.at.x + Math.sin(this.yaw) * Math.cos(this.pitch) * this.far, this.at.y + Math.sin(this.pitch) * this.far, this.at.z + Math.cos(this.yaw) * Math.cos(this.pitch) * this.far)
    // The camera rises over mounds and boulders that would hide the animal.
    let need = 0; for (let i = 0; i < 14; i++) { const q = i / 16, x = p.x + (this.at.x - p.x) * q, z = p.z + (this.at.z - p.z) * q; need = Math.max(need, (this.ground.height(x, z) + Math.max(.1, size * .06) - p.y - (this.at.y - size * .25 - p.y) * q) / (1 - q)) }
    this.over = (this.over ?? need) + (need - (this.over ?? need)) * (1 - Math.exp(-dt * (need > (this.over ?? 0) ? 6 : 1.5))); p.y += this.over
    const floor = this.ground.height(p.x, p.z) + Math.max(.1, size * .05); if (p.y < floor) p.y = floor
    c.lookAt(this.at); c.near = Math.max(.02, this.far * .03); c.far = 4000; c.updateProjectionMatrix(); void heading
  }
}
