// One animal in the scene: skin over bones that follow its walker.
import * as T from 'three'
import {Walker} from './walker.js'
import {createRig} from './rig.js'

const flat = {half: 1e4, height: () => 0}, ball = new T.SphereGeometry(1, 48, 32)

export class Creature {
  constructor({plan, body}, {ground, scene, skin, place}) {
    this.plan = plan; this.scene = scene; this.skin = skin; this.eyesAt = body.eyes.map(e => ({...e, centre: new T.Vector3(...e.centre), axis: new T.Vector3(...e.axis), out: new T.Vector3(...e.out), up: new T.Vector3(...e.up)}))
    const g = this.geometry = new T.BufferGeometry(), set = (name, a, n, norm) => g.setAttribute(name, new T.BufferAttribute(a, n, norm)), bytes = a => { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(0, Math.min(255, Math.round(a[i] * 255))); return o }
    set('position', body.position, 3); set('normal', body.normal, 3); set('tone', bytes(body.tone), 4, true); set('part', bytes(body.part), 4, true); set('grain', body.grain, 3)
    set('skinIndex', body.bone, 4); set('skinWeight', body.weight, 4); g.setIndex(new T.BufferAttribute(body.index, 1))
    const rest = new Walker(plan, flat), restRig = createRig(plan, rest, this.eyesAt), inverse = restRig.update(rest).map(m => m.clone().invert())
    this.walker = new Walker(plan, ground, place); this.rig = createRig(plan, this.walker, this.eyesAt)
    const bones = this.rig.matrices.map(m => { const b = new T.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; b.matrixWorld = m; return b })
    const mesh = this.mesh = new T.SkinnedMesh(g, skin.material); mesh.bind(new T.Skeleton(bones, inverse), new T.Matrix4()); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = plan.name
    this.group = new T.Group(); this.group.add(mesh)
    this.eyes = this.eyesAt.map(() => { const m = new T.Mesh(ball, skin.eye); m.matrixAutoUpdate = false; m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m })
    this.focus = new T.Vector3(); this.focusNow = false
    scene.add(this.group); this.follow(0)
  }
  update(dt, world) {
    this.walker.update(dt)
    for (const e of this.walker.events) { world.step(e); this.onStep?.(this, e) } this.walker.events.length = 0
    this.follow(dt)
  }
  follow(dt) {
    const {walker: w, rig, plan} = this, m = rig.update(w), head = m[rig.ids.head]
    this.eyesAt.forEach((e, i) => {
      const o = this.eyes[i], z = this.vz ??= new T.Vector3(), y = this.vy ??= new T.Vector3(), x = this.vx ??= new T.Vector3(), t = this.vt ??= new T.Matrix4()
      z.copy(e.out).applyAxisAngle(e.up, w.head.eye); z.z += .12; z.normalize(); x.crossVectors(e.up, z).normalize(); y.crossVectors(z, x)
      o.matrix.multiplyMatrices(head, t.makeBasis(x.multiplyScalar(e.r), y.multiplyScalar(e.r), z.multiplyScalar(e.r)).setPosition(e.centre)); o.matrixWorldNeedsUpdate = true
    })
    this.skin.update(dt, {jiggle: w.jiggle})
    // Middle of the body, for the camera and the shadow.
    const a = w.spine[0].p, b = w.spine[w.parts].p, c = w.head.base; this.focus.set((a.x + b.x + c.x * .5) / 2.5, (a.y + b.y + c.y * .5) / 2.5 - plan.height * .22, (a.z + b.z + c.z * .5) / 2.5)
  }
  get size() { const p = this.plan; return (p.gap * (p.pairs - 1) + p.front + p.rear + p.neck.length + p.head.length + p.tail.length * .5) * .5 + p.height * .35 }
  dispose() { this.scene.remove(this.group); this.geometry.dispose(); this.mesh.skeleton.dispose(); this.skin.dispose() }
}

// Grows animals beside the picture, so that a key press never waits.
export class Nursery {
  // Two at once where the machine has room, so that a press does not wait for what is grown ahead.
  constructor({plain = false, many = (globalThis.navigator?.hardwareConcurrency ?? 2) >= 6 ? 2 : 1} = {}) { this.plain = plain; this.id = 0; this.hands = Array.from({length: many}, () => this.hire()).filter(Boolean) }
  hire() {
    const hand = {jobs: new Map(), worker: null}
    try {
      hand.worker = new Worker(new URL('./worker.js', import.meta.url), {type: 'module'}); hand.worker.onmessage = ({data}) => { hand.jobs.get(data.id)?.done(data); hand.jobs.delete(data.id) }
      // Where a page may not start one, the page itself does the work, also what was already asked for.
      hand.worker.onerror = () => { this.hands = this.hands.filter(h => h !== hand); for (const j of hand.jobs.values()) this.here(j.seed, j.wish).then(j.done); hand.jobs.clear() }
      return hand
    } catch { return null }
  }
  grow(seed, wish = {}) {
    const hand = this.hands.reduce((a, b) => !a || b.jobs.size < a.jobs.size ? b : a, null); if (!hand) return this.here(seed, wish)
    const id = ++this.id; return new Promise(done => { hand.jobs.set(id, {done, seed, wish}); hand.worker.postMessage({id, seed, wish, plain: this.plain}) })
  }
  async here(seed, wish) { const {raise} = await import('./raise.js'); return raise({seed, wish, plain: this.plain}) }
}
