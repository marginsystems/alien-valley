// A flight of five. Sample the shared valley clock directly so a late arrival
// sees the same turn, down to the wrist of the last bird. No ground gait involved.
import * as T from 'three'
import {seeded, smooth} from './random.js'
import {createSkin} from '../skin/index.js'
import {growShared} from './shared.js'

const tau = 2 * Math.PI
export function flightPath(seed, ground) {
  const r = seeded(seed ^ 0x440bb1), sign = r.chance(.5) ? 1 : -1
  const radius = Math.min(57, .56 * ground.half), speed = r.range(9.6, 11.2), rate = sign * speed / radius
  // A first crossing in front of the open pod, then one circuit every half minute.
  const offsetZ = .32 * radius, start = r.range(.61, .74) - rate * r.range(4.6, 5.6)
  const phases = Array.from({length: 5}, () => r.range(0, tau))
  // Clear the highest outcrop on the entire circuit. Avoid following every
  // bump of the terrain. Include outer wings when measuring the corridor.
  let floor = -Infinity
  for (let i = 0; i < 360; i++) {
    const a = i * tau / 360
    for (let offset = -12; offset <= 12; offset += 1.5) {
      floor = Math.max(floor, ground.height((radius + offset) * Math.sin(a), offsetZ + (.78 * radius + offset) * Math.cos(a)))
    }
  }

  return function pose(t, i, out) {
    // V formation. Outer birds trail their leader and catch up on the straight.
    const rank = Math.ceil(i / 2), wing = i % 2 ? 1 : -1, phase = phases[i]
    const lag = t * .59 + phase, delay = rank * (.46 + .065 * Math.sin(lag))
    const a = start + (t - delay) * rate, sa = Math.sin(a), ca = Math.cos(a)
    const pace = rate * (1 - rank * .065 * .59 * Math.cos(lag))
    const lane = rank * wing * (4.25 + .42 * Math.sin(2 * a))
    const rx = radius + lane, rz = .78 * radius + lane
    // Differentiate the path with respect to a, including the changing
    // spacing of the outer birds. Convert tangent and turn to seconds once.
    const spread = rank * wing * .84 * Math.cos(2 * a), bend = -rank * wing * 1.68 * Math.sin(2 * a)
    const dx = rx * ca + spread * sa, dz = -rz * sa + spread * ca
    const ddx = (bend - rx) * sa + 2 * spread * ca, ddz = (bend - rz) * ca - 2 * spread * sa
    const length = Math.hypot(dx, dz), v = Math.abs(pace) * length
    const turn = pace * (dz * ddx - dx * ddz) / (length * length)
    const lift = .5 + .5 * Math.sin(3 * a + .8), effort = smooth(.24, .78, lift)
    const beat = t * (10.4 + .08 * phase) + phase
    const climb = .31 * t + phases[0]
    out.set(rx * sa, floor + 8.8 + 2.4 * Math.sin(2 * a) + 1.51 * Math.sin(climb)
      + .49 * Math.sin(t + phase) - .055 * effort * Math.sin(beat), offsetZ + rz * ca)
    return {
      speed: v, turn, heading: Math.atan2(dx * sign, dz * sign),
      pitch: Math.atan2(4.8 * pace * Math.cos(2 * a) + .4681 * Math.cos(climb) + .49 * Math.cos(t + phase), v),
      bank: -Math.atan2(v * turn, 9.81),
      stroke: .13 + effort * .58 * Math.sin(beat),
      wrist: -.16 + effort * (.34 * Math.sin(beat - 1.3) - .2),
      // Fold and feather the hand during recovery. Leave the leading edge
      // out into the air on the power stroke. Tail fans trim each bank.
      sweep: .012 + .23 * effort * smooth(-.5, .98, Math.cos(beat)),
      twist: .065 + .21 * effort * Math.cos(beat - .64),
      tail: .09 * Math.sin(t * 2 + phase) + .08 * effort * Math.sin(beat - 1.9)
    }
  }
}

function rig(mesh) {
  const root = new T.Bone(), bones = [root]
  mesh.add(root)
  for (const side of [1, -1]) {
    const shoulder = new T.Bone(), wrist = new T.Bone()
    shoulder.position.x = side * .12
    wrist.position.x = side * .83
    root.add(shoulder)
    shoulder.add(wrist)
    bones.push(shoulder, wrist)
  }
  const tail = new T.Bone()
  tail.position.z = -.42
  root.add(tail)
  bones.push(tail)
  mesh.updateMatrixWorld(true)
  mesh.bind(new T.Skeleton(bones))
  return bones
}

export async function createFlock({seed, scene, world, renderer, signal}) {
  const worker = new Worker(new URL('./flight-worker.js', import.meta.url), {type: 'module'})
  const {body, plan, eyes, face, laid} = await growShared(worker, seed, signal)
  const pose = flightPath(seed, world.ground), geometry = new T.BufferGeometry()
  for (const [key, size] of Object.entries({position: 3, normal: 3, grain: 3, tone: 4, part: 4, bone: 4, weight: 4})) {
    const name = key === 'bone' ? 'skinIndex' : key === 'weight' ? 'skinWeight' : key
    geometry.setAttribute(name, new T.BufferAttribute(body[key], size))
  }
  geometry.setIndex(new T.BufferAttribute(body.index, 1))
  const base = createSkin({plan, renderer, light: world.light, laid})
  base.fit(geometry)
  // Like a walking animal, keep a separate shadow for the veil and heat passes.
  // Share vertices, indices and bones. Only the two draw ranges are independent.
  const shadow = new T.BufferGeometry(), hidden = new T.MeshBasicMaterial({colorWrite: false, depthWrite: false})
  for (const [name, a] of Object.entries(geometry.attributes)) shadow.setAttribute(name, a)
  shadow.setIndex(geometry.index)
  geometry.computeBoundingBox()
  const {min, max} = geometry.boundingBox
  const wear = {looks: [geometry], shades: [shadow], span: [min.z, max.z]}
  const ball = new T.SphereGeometry(1, 24, 16)
  const animals = Array.from({length: 5}, (_, i) => {
    // Share the fit, but give every bird its own scan and movement uniforms.
    const skin = i ? createSkin({plan, renderer, light: world.light, twin: base}) : base
    skin.face(face)
    const mesh = new T.SkinnedMesh(geometry, skin.material), bones = rig(mesh)
    mesh.name = plan.name
    mesh.boundingSphere = new T.Sphere(new T.Vector3(), 2.6)
    mesh.receiveShadow = true
    const shade = new T.SkinnedMesh(shadow, hidden)
    shade.bind(mesh.skeleton, mesh.bindMatrix)
    shade.boundingSphere = mesh.boundingSphere
    shade.castShadow = true
    shade.customDepthMaterial = skin.depth
    shade.onBeforeShadow = () => shadow.setDrawRange(0, Infinity)
    mesh.onBeforeRender = (r, s, c, g, m) => g.setDrawRange(0, m.name === 'valley contact' ? 0 : Infinity)
    shade.onBeforeRender = (r, s, c, g, m) => g.setDrawRange(0, m.name === 'valley contact' ? Infinity : 0)
    mesh.add(shade)
    const pupils = eyes.map(({x, y, z, radius}) => {
      const eye = new T.Mesh(ball, skin.eye)
      eye.position.set(x, y, z)
      eye.scale.setScalar(radius)
      eye.rotation.y = Math.sign(x) * 1.11
      mesh.add(eye)
      return eye
    })
    scene.add(mesh)
    // The heat pass reads the head in world space.
    const walker = {head: {base: new T.Vector3(), dir: new T.Vector3()}}
    return {mesh, group: mesh, eyes: pupils, shade, focus: mesh.position, size: 2.6, plan, walker, wear, skin, bones}
  })
  function at(seconds) {
    for (let i = 0; i < animals.length; i++) {
      const {mesh, bones, walker} = animals[i]
      const p = pose(seconds, i, mesh.position)
      mesh.rotation.set(-p.pitch, p.heading, p.bank, 'YXZ')
      walker.v = p.speed
      walker.w = p.turn
      walker.head.dir.set(0, 0, 1).applyQuaternion(mesh.quaternion)
      walker.head.base.set(0, .06, .32).applyQuaternion(mesh.quaternion).add(mesh.position)
      bones[1].rotation.z = p.stroke
      bones[2].rotation.set(p.twist, p.sweep, p.wrist, 'ZYX')
      bones[3].rotation.z = -p.stroke
      bones[4].rotation.set(p.twist, -p.sweep, -p.wrist, 'ZYX')
      bones[5].rotation.x = p.tail
    }
  }
  at(0)
  return {animals, at, dispose() {
    for (const {mesh, skin} of animals) {
      scene.remove(mesh)
      mesh.skeleton.dispose()
      skin.dispose()
    }
    ball.dispose()
    geometry.dispose()
    shadow.dispose()
    hidden.dispose()
  }}
}
