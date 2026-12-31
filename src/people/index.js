// The other explorers, as somebody in first person sees them. See README.md in this folder.
import * as T from 'three'
import {createPaint} from './paint.js'
import {COUNT, drape} from './plan.js'
import {unpack} from './suit.js'
import {plain} from './plain.js'
import {stand} from './stand.js'
import {Motion} from './motion.js'
import {record} from './cycles.js'
import {survey} from './mirror.js'
import {PATCHES} from './patches.js'

// The recorded movement is not part of this repository. Where its folder is there, it is used.
const own = import.meta.glob('../../private/people/index.js')
const FAR = 26, LODS = [6.5, 21], still = new T.Matrix4(), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const SUIT = {suit: '#a8a190', trim: '#9e4c22', visor: '#c9a24a', patch: 0}

export async function createPeople({renderer, scene, camera, world, quality = 1, recorded = true, assets = `${import.meta.env?.BASE_URL ?? '/'}people/`}) {
  const load = Object.values(own)[0], move = async () => { if (!load || !recorded) return plain; try { const m = await load(); return await m.open(await (await fetch(m.file())).arrayBuffer(), stand) } catch (e) { console.warn('people: recorded movement did not load', e); return plain } }
  const [bytes, engine] = await Promise.all([fetch(`${assets}suit.bin`).then(r => { if (!r.ok) throw Error('people/suit.bin: ' + r.status); return r.arrayBuffer() }), move()])
  const {geometry, levels, seated} = unpack(bytes), paint = createPaint({light: world.light, quality}), all = new Set(), view = new T.Matrix4(), frustum = new T.Frustum(), eye = new T.Vector3(); let cycles = null
  // Strides for those far away, taken a little at a time.
  const making = record(engine), {uRange, uRangeOn} = paint.uniforms, around = survey(world.ground, world.ground.starts?.[0] ?? {x: 0, z: 0}, uRange.value.image.data); let seen = false
  const more = () => { if (!cycles) { const r = making.next(); if (r.done) cycles = r.value; return } if (!seen) { seen = around.next().done; if (seen) uRange.value.needsUpdate = true; return } if (uRangeOn.value < 1) uRangeOn.value = Math.min(1, uRangeOn.value + .02) }
  let frame = -1; const look = () => { if (frame === renderer.info.render.frame) return; frame = renderer.info.render.frame; more(); camera.updateMatrixWorld(); eye.setFromMatrixPosition(camera.matrixWorld); frustum.setFromProjectionMatrix(view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)) }

  // The paint is ready before the first one comes.
  { const m = new T.SkinnedMesh(geometry, paint.material); m.receiveShadow = true; m.bind(new T.Skeleton([new T.Bone()], [still]), still); renderer.compileAsync?.(m, camera, scene)?.catch?.(() => {}) }

  // `close`: for a portrait, always in its finest shape and always there.
  function add({name = '', look: wish = {}, close = false, cabin = null} = {}) {
    const bones = Array.from({length: COUNT + 1}, () => { const b = new T.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b }), mats = bones.map(b => b.matrixWorld), who = mats[COUNT].elements, skeleton = new T.Skeleton(bones, bones.map(() => still))
    let surface = paint.material
    if (cabin) {
      surface = paint.material.clone()
      surface.onBeforeCompile = paint.material.onBeforeCompile
      surface.customProgramCacheKey = paint.material.customProgramCacheKey
      cabin.dress(surface)
    }
    const mesh = new T.SkinnedMesh(geometry, surface); mesh.bind(skeleton, still); mesh.name = 'explorer'; mesh.castShadow = mesh.receiveShadow = true; mesh.customDepthMaterial = paint.depth; mesh.boundingSphere = new T.Sphere(new T.Vector3(), 1.25); mesh.matrixAutoUpdate = false
    const group = new T.Group(); group.name = 'explorer'; group.add(mesh); group.visible = false; const motion = new Motion(engine, world.ground), sphere = new T.Sphere(new T.Vector3(), 1.6), color = new T.Color(); let knees = 0, fade = 0, goal = 1, level = 0, held = 1, first = true, last = null
    const range = l => { const r = levels[l]; geometry.setDrawRange(r.start, r.count) }
    mesh.onBeforeRender = () => knees ? geometry.setDrawRange(0, knees) : range(level); mesh.onBeforeShadow = () => range(Math.min(2, level + 1))
    const one = {
      name, group, head: new T.Vector3(), steps: motion.steps, motion,
      set({name, look} = {}) {
        if (name !== undefined) one.name = name; if (!look) return; Object.assign(wish, look); const l = {...SUIT, ...wish}, put = (k, c, w) => { color.set(c); who[k] = color.r; who[k + 1] = color.g; who[k + 2] = color.b; if (w !== undefined) who[k + 3] = w }
        put(0, l.suit); put(4, l.trim, ((Math.round(l.patch) || 0) % PATCHES + PATCHES) % PATCHES); put(8, l.visor, 0)
      },
      update(dt, input) { if (goal) move(dt, last = input) },
      // Our own rider has already cleared the hatch. Solve directly at
      // this frame's steering angle, without blending through a walking pose.
      sit(input, inside, reading) {
        if (!goal) return
        knees = !inside ? 0 : !input.seat.hands ? seated.legs : reading ? seated.left : seated.both
        motion.seat = 1
        motion.ride(0, input)
        who[3] = 1
        drape(motion.body, motion.spots, mats, 0)
        mesh.boundingSphere.center.copy(motion.body.p)
        group.visible = true
      },
      // Fades out by itself, on the spot. No more updates needed.
      remove() {
        if (!goal) return; goal = 0; knees = 0; if (!last || !group.visible) return gone_(); const {x, y, z, yaw, pitch, crouch, air, scan, seat} = last, rest = {x, y, z, yaw, pitch, crouch, air, scan, seat, vx: 0, vz: 0}; let was = performance.now()
        const out = now => { if (!all.has(one)) return; const dt = clamp((now - was) / 1000, 0, .1); was = now; move(dt, rest); if (all.has(one)) requestAnimationFrame(out) }; requestAnimationFrame(out)
      }
    }
    const move = (dt, input) => {
      look(); const {x, y, z} = input, d = Math.hypot(x - eye.x, y + 1 - eye.y, z - eye.z); sphere.center.set(x, y + .95, z); const inView = close || frustum.intersectsSphere(sphere)
      // Near ones live all the time, so that nobody wakes up when the head turns. Far ones only while they are in the picture.
      const away = !close && cycles && d > (motion.out === 1 ? FAR : FAR + 3), gone = !inView && (away || d > 12) && !first, body = motion.update(dt, input, {cycles: away ? cycles : null, calm: gone})
      fade = clamp(fade + (goal ? dt / .7 : -dt / .5)); who[3] = fade * fade * (3 - 2 * fade); group.visible = fade > 0 && (inView || d < 14)
      if (fade === 0 && !goal) return gone_()
      if (gone) { one.head.set(x, y + 2.02 - .6 * input.crouch, z); return }
      first = false; held = clamp(held + (input.seat ? -dt : dt) * 5); drape(body, motion.spots, mats, held); mesh.boundingSphere.center.copy(motion.body.p); const top = motion.spots[5]; one.head.set(top.x, top.y + .39, top.z)
      const k = LODS.map(v => v * (quality ? 1 : .7)); level = close || d < k[0] * (level === 0 ? 1.08 : 1) ? 0 : d < k[1] * (level < 2 ? 1.06 : 1) ? 1 : 2
      if (d < 40 && !input.seat && motion.out !== 1) for (const s of motion.steps) if (s.kind === 'step' && motion.stride.flat === null) world.step?.({x: s.x, y: world.ground.height(s.x, s.z), z: s.z, heading: s.heading, radius: .125, force: s.force * .7, toes: 0, toe: 0, side: s.side})
    }
    const gone_ = () => { if (!all.has(one)) return; all.delete(one); scene.remove(group); skeleton.dispose(); if (cabin) surface.dispose() }
    one.set({name, look: {...wish}}); all.add(one); scene.add(group); return one
  }
  return {add, all, engine: engine.name, paint, get ready() { return uRangeOn.value === 1 }, dispose() { for (const o of all) { scene.remove(o.group); o.group.children[0].skeleton.dispose(); if (o.group.children[0].material !== paint.material) o.group.children[0].material.dispose() } all.clear(); geometry.dispose(); paint.dispose() }}
}
