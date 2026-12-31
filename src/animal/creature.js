// One animal in the scene: skin over bones that follow its walker.
import * as T from 'three'
import {Walker} from './walker.js'
import {createRig} from './rig.js'
import {once, thrift} from './thrift.js'

const flat = {half: 1e4, height: () => 0}, ball = new T.SphereGeometry(1, 48, 32)
const three = e => ({...e, centre: new T.Vector3(...e.centre), axis: new T.Vector3(...e.axis), out: new T.Vector3(...e.out), up: new T.Vector3(...e.up)})
const contact = m => m.name === 'valley contact' // the picture from below that darkens the ground, see src/world/contact.js

// What all animals of one kind and age have in common: the body at rest, in up to four versions from full to light.
function wardrobe(grown) {
  if (grown.shared) return grown.shared
  const {plan, body} = grown, bytes = a => { const o = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) o[i] = Math.max(0, Math.min(1, a[i])) * 255 + .5; return o }
  const full = new T.BufferGeometry(), set = (name, a, n, norm) => full.setAttribute(name, once(new T.BufferAttribute(a, n, norm)))
  set('position', body.position, 3); set('normal', body.normal, 3); set('tone', bytes(body.tone), 4, true); set('part', bytes(body.part), 4, true); set('grain', body.grain, 3)
  set('skinIndex', body.bone, 4); set('skinWeight', body.weight, 4); full.setIndex(once(new T.BufferAttribute(body.index, 1)))
  const light = index => { const g = new T.BufferGeometry(); for (const k in full.attributes) g.setAttribute(k, full.attributes[k]); g.setIndex(index); return g }
  const lists = (body.light ?? []).map(a => once(new T.BufferAttribute(a, 1))), looks = [full, ...lists.map(light)], shades = lists.length ? lists.map(light) : [light(full.index)]
  const rest = new Walker(plan, flat), eyes = body.eyes.map(three), inverse = createRig(plan, rest, eyes).update(rest).map(m => m.clone().invert())
  let z0 = 1e9, z1 = -1e9; for (let i = 2; i < body.position.length; i += 3) { z0 = Math.min(z0, body.position[i]); z1 = Math.max(z1, body.position[i]) }
  if (thrift.on) { full.computeBoundingBox(); for (const k of ['position', 'normal', 'tone', 'part', 'grain', 'bone', 'weight', 'index', 'light']) body[k] = null }
  return grown.shared = {looks, shades, eyes, inverse, span: [z0, z1], users: 0, dispose() { for (const g of [...looks, ...shades]) g.dispose(); grown.shared = null }}
}

export class Creature {
  constructor(grown, {ground, scene, skin, place}) {
    const {plan} = grown, w = this.wear = wardrobe(grown); w.users++
    this.plan = plan; this.scene = scene; this.skin = skin; this.eyesAt = w.eyes
    if (grown.body.face) skin.face?.(grown.body.face)
    this.walker = new Walker(plan, ground, place); this.rig = createRig(plan, this.walker, this.eyesAt)
    const bones = this.rig.matrices.map(m => { const b = new T.Bone(); b.matrixAutoUpdate = false; b.matrixWorldAutoUpdate = false; b.matrixWorld = m; return b }), skeleton = new T.Skeleton(bones, w.inverse), stay = new T.Matrix4()
    const mesh = this.mesh = new T.SkinnedMesh(w.looks[0], skin.material); mesh.bind(skeleton, stay); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = plan.name
    // Shadows and the darkening of the ground come from a lighter body that the eye never gets to see.
    const shade = this.shade = new T.SkinnedMesh(w.shades[0], new T.MeshBasicMaterial({colorWrite: false, depthWrite: false})); shade.bind(skeleton, stay); shade.castShadow = true; shade.frustumCulled = false; shade.name = plan.name + ' shadow'
    if (skin.depth) shade.customDepthMaterial = skin.depth
    mesh.onBeforeRender = (r, s, c, g, m) => g.setDrawRange(0, contact(m) ? 0 : Infinity); shade.onBeforeRender = (r, s, c, g, m) => g.setDrawRange(0, contact(m) ? Infinity : 0); shade.onBeforeShadow = (r, o, c, sc, g) => g.setDrawRange(0, Infinity)
    this.group = new T.Group(); this.group.add(mesh, shade)
    this.eyes = this.eyesAt.map(() => { const m = new T.Mesh(ball, skin.eye); m.matrixAutoUpdate = false; m.receiveShadow = true; m.frustumCulled = false; this.group.add(m); return m })
    this.focus = new T.Vector3(); this.focusNow = false
    mesh.boundingSphere = shade.boundingSphere = new T.Sphere(this.focus, this.size) // or Three.js bends the whole body once, just to know how far away it is
    scene.add(this.group); this.follow(0)
  }
  // Picks the version that looks the same from here. `line`: metres per line of the picture at one metre.
  detail(eye, line = .0012, lean = 1) {
    const {looks, shades} = this.wear, d = Math.max(.1, this.focus.distanceTo(eye) - this.size), H = this.plan.height * (this.plan.stance === 'sprawl' ? .0165 : .0115), at = [1.8, 3.4, 6.8].map(k => k * H * .62 / (line * lean))
    let i = 0; while (i < looks.length - 1 && d > at[i] * (this.look > i ? .92 : 1)) i++ // a little late on the way back, so it never flickers
    this.look = i; this.mesh.geometry = looks[i]; this.shade.geometry = shades[Math.min(shades.length - 1, Math.max(0, i - (d > at[1] ? 0 : 1)))]
    for (const e of this.eyes) e.visible = d < Math.max(30, this.plan.height * 40)
  }
  update(dt, world) {
    this.walker.update(dt)
    for (const e of this.walker.events) { world?.step(e); if (world) this.onStep?.(this, e) } this.walker.events.length = 0
    this.follow(dt)
  }
  follow(dt) {
    const {walker: w, rig, plan} = this, m = rig.update(w), head = m[rig.ids.head]
    this.eyesAt.forEach((e, i) => {
      const o = this.eyes[i], z = this.vz ??= new T.Vector3(), y = this.vy ??= new T.Vector3(), x = this.vx ??= new T.Vector3(), t = this.vt ??= new T.Matrix4()
      z.copy(e.out).applyAxisAngle(e.up, w.head.eye); z.z += .12; z.normalize(); x.crossVectors(e.up, z).normalize(); y.crossVectors(z, x)
      o.matrix.multiplyMatrices(head, t.makeBasis(x.multiplyScalar(e.r), y.multiplyScalar(e.r), z.multiplyScalar(e.r)).setPosition(e.centre)); o.matrixWorldNeedsUpdate = true
    })
    this.skin.update(dt, {jiggle: w.jiggle, blink: w.head.blink})
    // Middle of the body, for the camera and the shadow.
    const a = w.spine[0].p, b = w.spine[w.parts].p, c = w.head.base; this.focus.set((a.x + b.x + c.x * .5) / 2.5, (a.y + b.y + c.y * .5) / 2.5 - plan.height * .22, (a.z + b.z + c.z * .5) / 2.5)
  }
  get size() { const p = this.plan; return (p.gap * (p.pairs - 1) + p.front + p.rear + p.neck.length + p.head.length + p.tail.length * .5) * .5 + p.height * .35 }
  dispose() { this.scene.remove(this.group); this.mesh.skeleton.dispose(); this.shade.material.dispose(); this.skin.dispose(); if (!--this.wear.users && !this.wear.keep) this.wear.dispose() }
}

// Grows animals beside the picture, so that a key press never waits.
export class Nursery {
  // Several at once, one processor stays free for the page. All share one queue: whoever is done takes the next body.
  // `fresh`: a new worker for every body, because one that has grown a body keeps hundreds of megabytes.
  constructor({plain = false, fresh = false, many = Math.max(1, Math.min(4, (globalThis.navigator?.hardwareConcurrency ?? 2) - 1))} = {}) { this.plain = plain; this.fresh = fresh; this.id = 0; this.limit = Infinity; this.queue = []; this.hands = Array.from({length: many}, () => this.hire()).filter(Boolean) }
  hire(hand = {job: null, worker: null}) {
    try {
      hand.worker = new Worker(new URL('./worker.js', import.meta.url), {type: 'module'}); hand.worker.onmessage = ({data}) => { const j = hand.job; if (j?.id !== data.id) return; hand.job = null; if (this.fresh) { hand.worker.terminate(); hand.worker = null } this.next(); j.done(data) }
      // Where a page may not start one, the page itself does the work, also what was already asked for.
      hand.worker.onerror = () => { this.hands = this.hands.filter(h => h !== hand); if (hand.job) this.queue.unshift(hand.job); hand.job = null; this.next() }
      return hand
    } catch { return null }
  }
  // `limit`: how many may work at once, for the seconds in which the page and the graphics driver need the processors too.
  next() {
    if (!this.hands.length) { for (const j of this.queue.splice(0)) this.here(j.seed, j.wish).then(j.done); return }
    let busy = this.hands.filter(h => h.job).length
    for (const hand of this.hands) { if (hand.job || !this.queue.length || busy++ >= this.limit) continue; if (!hand.worker && !this.hire(hand)) { this.hands = this.hands.filter(h => h !== hand); return this.next() } const {id, seed, wish} = hand.job = this.queue.shift(); hand.worker.postMessage({id, seed, wish, plain: this.plain}) }
  }
  grow(seed, wish = {}) { return new Promise(done => { this.queue.push({id: ++this.id, seed, wish, done}); this.next() }) }
  async here(seed, wish) { const {raise} = await import('./raise.js'); return raise({seed, wish, plain: this.plain}) }
}
