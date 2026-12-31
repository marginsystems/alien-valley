// The scanner in the hand. GAME.md says what it promises. It follows `camera` by itself, also when the camera moves after
// `update`, and is drawn in front of everything, so it never sticks in a wall.
import * as T from 'three'
import {createScreen} from './screen.js'
import {createMotion} from './motion.js'
import {createToolSound} from './sound.js'

export async function createTool({renderer, scene, camera, world, quality = 1}) {
  const screen = createScreen({anisotropy: Math.min(8, renderer?.capabilities.getMaxAnisotropy() ?? 1)}), motion = createMotion()
  const group = new T.Group(), hold = new T.Object3D(), local = new T.Matrix4(); group.name = 'scanner'; group.matrixAutoUpdate = false
  const body = new T.MeshStandardMaterial({color: 0x5d5c50, roughness: .65}), dark = new T.MeshStandardMaterial({color: 0x1d1e1e, roughness: .8}), lcd = new T.MeshStandardMaterial({color: 0xffffff, map: screen.texture, roughness: .3, emissive: 0xffffff, emissiveMap: screen.texture, emissiveIntensity: .18})
  const box = (m, w, h, d, x, y, z) => { const b = new T.Mesh(new T.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.receiveShadow = true; group.add(b); return b }
  box(body, .16, .115, .055, 0, 0, 0); box(dark, .13, .088, .004, 0, .006, .0285); box(dark, .045, .13, .05, 0, -.115, -.005); box(dark, .05, .05, .05, .03, .01, -.05)
  const lens = new T.Mesh(new T.PlaneGeometry(.12, .08), lcd); lens.position.set(0, .006, .0308); group.add(lens)
  // Squeezed into the nearest slice of depth: it covers walls it would poke into, its own parts still sort.
  const front = m => { m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = mix(-gl_Position.w, gl_Position.z, .08);') }; return m }
  for (const m of [body, dark, lcd]) front(m)
  group.traverse(o => { o.frustumCulled = false; o.renderOrder = -10 })
  const own = group.updateMatrixWorld
  group.updateMatrixWorld = function (force) { if (camera.parent === null) camera.updateMatrixWorld(); group.matrix.multiplyMatrices(camera.matrixWorld, local); group.matrixWorldNeedsUpdate = true; own.call(group, force) }
  scene.add(group)
  let sound = null
  const tool = {
    group,
    update(dt, state) {
      motion.update(dt, state); screen.update(dt); const a = motion.at
      hold.position.set(a.x, a.y, a.z); hold.rotation.set(a.pitch, a.yaw, a.roll, 'YXZ'); hold.updateMatrix(); local.copy(hold.matrix)
    },
    show(d) { screen.show(d) },
    sound(ctx, out) { sound?.dispose(); sound = createToolSound(ctx, out) },
    click() { sound?.click() }, tick(share) { sound?.tick(share) }, done() { sound?.done() }, warn() { sound?.warn() },
    dispose() { scene.remove(group); group.traverse(o => o.geometry?.dispose()); for (const m of [body, dark, lcd]) m.dispose(); screen.dispose(); sound?.dispose(); sound = null }
  }
  tool.update(0, {})
  return tool
}
