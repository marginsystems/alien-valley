// Orren move by pushing successive rings of armour through two fixed holes.
// Nothing persists in the terrain, so the motion can be sampled in any order.
import * as T from 'three'
import {createSkin} from '../skin/index.js'
import {clamp, smooth} from './random.js'
import {growShared, sharedBody} from './shared.js'
import {length, spine} from './worm-form.js'
import {sandPaths} from './burrow.js'
import {createScree} from './scree.js'
import {createSpray} from './sand.js'

const step = length / (spine - 1)

// The arch supplies the world frames directly. Each bone's inverse takes
// a point back to its ring centre, or the pivot of a jaw, in the rest pose.
export function wormRig(joints, scale, eyes) {
  const bones = [], inverses = [], jaws = [], lids = []
  for (let i = 0; i < spine; i++) {
    bones.push(new T.Bone())
    inverses.push(new T.Matrix4().makeTranslation(0, 0, step * i))
  }
  for (const {angle, radius, z, swing} of joints) {
    const c = Math.cos(angle), s = Math.sin(angle), bone = new T.Bone()
    const pivot = new T.Vector3(c * radius, s * radius, z)
    bones.push(bone)
    inverses.push(new T.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z))
    jaws.push({bone, pivot, axis: new T.Vector3(-s, c, 0), swing})
  }
  for (const eye of eyes) {
    const axis = new T.Vector3().fromArray(eye.across)
    const pivot = new T.Vector3(eye.x, eye.y, eye.z + step * eye.seat)
    for (const swing of [.738, -.66]) {
      const bone = new T.Bone()
      bones.push(bone)
      inverses.push(new T.Matrix4().makeTranslation(-eye.x, -eye.y, -eye.z))
      lids.push({bone, pivot, axis, swing, seat: bones[eye.seat]})
    }
  }
  const skeleton = new T.Skeleton(bones, inverses)
  const x = new T.Vector3(), y = new T.Vector3(), z = new T.Vector3(), p = new T.Vector3()
  const size = new T.Vector3(scale, scale, scale)
  const head = {base: new T.Vector3(), dir: new T.Vector3()}
  const sphere = new T.Sphere()

  function pose({path, age, distance, gape}) {
    const lo = clamp(distance - length * scale, 0, path.length), hi = clamp(distance, 0, path.length)
    path.follow((lo + hi) / 2, sphere.center, z)
    sphere.radius = (hi - lo) * .5 + 14
    for (let i = 0; i < spine; i++) {
      path.follow(distance - i * step * scale, p, z)
      // A shallow rolling wave travels from the head to the tail.
      const roll = .18 * Math.sin(age * 1.13 - i * .193) + .075 * Math.sin(.67 * age + .24 * i)
      x.copy(path.right).applyAxisAngle(z, roll)
      y.crossVectors(z, x).normalize()
      bones[i].matrixWorld.makeBasis(x, y, z).scale(size).setPosition(p)
      if (!i) {
        head.dir.copy(z)
        head.base.copy(p).addScaledVector(z, -4.3 * scale)
      }
    }
    for (const {bone, pivot, axis, swing} of jaws) {
      const flex = 1 + .048 * Math.sin(3.4 * age + axis.y * 1.6 + axis.x)
      bone.matrixWorld.makeRotationAxis(axis, swing * gape * flex).setPosition(pivot).premultiply(bones[0].matrixWorld)
    }
    // Close the lids against the sand before diving, open as the dust clears.
    const open = smooth(6, 14, distance) * smooth(4, 14, path.length - distance)
    head.blink = .5 * (1 - open)
    for (const {bone, pivot, axis, swing, seat} of lids) {
      bone.matrixWorld.makeRotationAxis(axis, swing * (1 - open)).setPosition(pivot).premultiply(seat.matrixWorld)
    }
  }
  return {skeleton, pose, head, sphere}
}

export async function createWorms({seed, scene, world, renderer, camera, signal}) {
  const worker = new Worker(new URL('./worm-worker.js', import.meta.url), {type: 'module'})
  const {body, plans, joints, eyes, laid, drops} = await growShared(worker, seed, signal)
  const shared = sharedBody(body), paths = sandPaths(seed, world.ground)
  const ball = new T.SphereGeometry(1, 24, 16)
  const dust = new T.Group(), spray = createSpray(world, drops), sand = createScree(world, dust)
  const skins = [], animals = [], bodies = []
  // Unwinds whatever was built, so a failed build leaves nothing in the scene.
  function dispose() {
    for (const mesh of bodies) {
      mesh.removeFromParent()
      mesh.skeleton.dispose()
    }
    for (const skin of skins) skin.dispose()
    ball.dispose()
    shared.dispose()
    dust.removeFromParent()
    spray.dispose()
    sand.dispose()
  }
  try {
    const base = createSkin({plan: plans[0], renderer, light: world.light, laid})
    skins.push(base)
    base.ready(shared.geometry)
    dust.add(spray.mesh)
    scene.add(dust)
    // After the door opens, use the quiet seconds before the first eruption
    // to compile the two sand shaders. Never hold up entry or a late join.
    if (renderer && camera) renderer.compileAsync(dust, camera, scene).catch(() => {})
    plans.forEach((plan, i) => {
      const skin = i ? createSkin({plan, renderer, light: world.light, twin: base}) : base
      if (i) skins.push(skin)
      const mesh = new T.SkinnedMesh(shared.geometry, skin.material), rig = wormRig(joints, plan.scale, eyes)
      mesh.name = plan.name
      mesh.bind(rig.skeleton, new T.Matrix4())
      // An added listener can throw after Three has already parented the mesh.
      bodies.push(mesh)
      mesh.boundingSphere = rig.sphere
      mesh.receiveShadow = true
      mesh.visible = false
      const shade = shared.shadowFor(mesh, skin)
      const sockets = eyes.map(({x, y, z, radius, axis, seat}) => {
        const eye = new T.Mesh(ball, skin.eye)
        const rest = new T.Matrix4().lookAt(new T.Vector3().fromArray(axis), new T.Vector3(), eye.up)
        rest.scale(new T.Vector3(radius, radius, radius)).setPosition(x, y, z + seat * step)
        eye.matrixAutoUpdate = false
        mesh.add(eye)
        return {eye, rest, seat: rig.skeleton.bones[seat]}
      })
      scene.add(mesh)
      const walker = {head: rig.head, v: 0, w: 0}
      animals.push({group: mesh, mesh, shade, eyes: sockets.map(o => o.eye), skin, plan, walker, wear: shared.wear,
        focus: rig.sphere.center, size: 0, position(event) {
          rig.pose(event)
          this.size = rig.sphere.radius
          walker.v = event.path.speed
          skin.update(0, {blink: rig.head.blink})
          for (const {eye, rest, seat} of sockets) eye.matrix.multiplyMatrices(seat.matrixWorld, rest)
        }})
    })
  } catch (e) {
    dispose()
    throw e
  }

  function at(seconds) {
    const event = paths.read(seconds), {path, distance} = event
    const a = animals[path.index], scale = a.plan.scale
    for (const other of animals) other.mesh.visible = false
    if (distance >= -13 && distance <= path.length + length * scale + 12) {
      a.mesh.visible = true
      a.position(event)
    }
    spray.at(event, scale)
    sand.at(event, scale, length * scale / path.speed)
  }
  return {animals, at, dispose}
}
