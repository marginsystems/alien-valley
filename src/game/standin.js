// Plain versions of storm, pod and scanner, so the game runs before the real ones are there and in tests without pictures.
import * as T from 'three'
import {clamp, lerp} from '../animal/random.js'
export function createStorm({} = {}) {
  let t = 0, run = null, eye = new T.Vector3(); const wind = new T.Vector3(1, 0, .3)
  return {
    phase: 'calm', eta: Infinity, wind, shelter: 0,
    start({from, warn = 60, hold = 40}) { run = {from, warn, hold}; t = 0; this.phase = 'coming' },
    update(dt, at) { eye.copy(at); if (!run) return; t += dt; const {warn, hold} = run; this.eta = Math.max(0, warn - t); this.phase = t < warn ? 'coming' : t < warn + hold ? 'here' : t < warn + hold + 12 ? 'passing' : 'calm'; const f = 14 * this.at(at.x, at.z); wind.set(-Math.sin(run.from) * f, 0, -Math.cos(run.from) * f); if (this.phase === 'calm') this.clear() },
    at(x, z) { if (!run) return 0; const {warn, hold, from} = run, lead = (x * Math.sin(from) + z * Math.cos(from)) / 14; return clamp((t + lead - warn + 2) / 4, 0, 1) * clamp((warn + hold + 12 - t) / 12, 0, 1) },
    sound() {}, clear() { run = null; this.phase = 'calm'; this.eta = Infinity }, dispose() {}
  }
}
export function createPod({scene, world, place: {x, z, heading}}) {
  const group = new T.Group(), g = world.ground, s = Math.sin(heading), c = Math.cos(heading), floor = g.height(x, z) + .55; let open = 0, want = false
  if (scene) { const m = new T.MeshStandardMaterial({color: '#8f8a80', roughness: .7}), add = (w, h, d, px, py, pz) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(px, py, pz); b.castShadow = b.receiveShadow = true; group.add(b); return b }; add(3.4, .12, 3.4, 0, -.06, 0); add(3.4, .1, 3.4, 0, 2.3, 0); add(.1, 2.3, 3.4, 1.7, 1.15, 0); add(.1, 2.3, 3.4, -1.7, 1.15, 0); add(1.1, 2.3, .1, 1.15, 1.15, 1.7); add(1.1, 2.3, .1, -1.15, 1.15, 1.7); add(3.4, .9, .1, 0, .45, -1.7); add(3.4, .5, .1, 0, 2.05, -1.7); add(1.2, .08, 1.6, 0, -.3, 2.4).rotation.x = .35; group.door = add(1.2, 2.2, .08, 0, 1.1, 1.72) }
  group.position.set(x, floor, z); group.rotation.y = heading; scene?.add(group)
  const local = p => { const dx = p.x - x, dz = p.z - z; return [dx * c - dz * s, dx * s + dz * c] }
  return {
    group, get open() { return open }, solid: [{x, z, r: 2.4}], stand: {x: x - s * .9, y: floor, z: z - c * .9, heading: heading + Math.PI},
    door(o) { want = o }, inside(p) { const [u, v] = local(p); return Math.abs(u) < 1.6 && Math.abs(v) < 1.62 ? 1 : 0 },
    update(dt) { open = clamp(open + (want ? dt : -dt) / 2.4, 0, 1); if (group.door) group.door.position.x = open * 1.25 },
    walk(p, r) {
      let [u, v] = local(p); const within = Math.abs(u) < 1.7 && Math.abs(v) < 1.7
      if (r) { const w = 1.62 - r; if (within) { u = clamp(u, -w, w); v = Math.max(v, -w); if (v > w && (Math.abs(u) > .55 || open < .8)) v = w; if (v > w) u = clamp(u, -.3, .3) } else if (Math.abs(u) < 1.7 + r && Math.abs(v) < 1.7 + r && !(v > 0 && Math.abs(u) < .45 && open > .8)) { if (1.7 + r - Math.abs(u) < 1.7 + r - Math.abs(v)) u = Math.sign(u) * (1.7 + r); else v = Math.sign(v) * (1.7 + r) } p.x = x + u * c + v * s; p.z = z - u * s + v * c }
      if (Math.abs(u) < 1.7 && Math.abs(v) < 1.72) return floor
      if (Math.abs(u) < .7 && v > 0 && v < 3.3) return lerp(floor, g.height(p.x, p.z), clamp((v - 1.72) / 1.5, 0, 1))
      return null
    },
    board() {}, sound() {}, dispose() { scene?.remove(group) }
  }
}
export function createTool() { return {update() {}, show() {}, sound() {}, click() {}, tick() {}, done() {}, warn() {}, dispose() {}} }
