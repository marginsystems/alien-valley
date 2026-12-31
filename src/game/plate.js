// The page of the guide: the animal by itself, from the side, on paper. It is drawn with the valley's own light by hiding
// everything else for one picture, which nobody sees because the real one is drawn over it in the same moment.
import * as T from 'three'
const PAPER = '#cfc7b6', W = 720, H = 450

export function plate(a, {renderer, scene, sun, draw}) {
  const w = a.walker, s = Math.sin(w.yaw), c = Math.cos(w.yaw)
  // From the side the light falls on, a little from the front.
  const left = new T.Vector3(c, 0, -s), side = left.dot(sun) >= 0 ? 1 : -1, way = left.multiplyScalar(side).addScaledVector(new T.Vector3(s, 0, c), .38).normalize()
  const {looks, span} = a.wear, tall = looks[0].boundingBox ?? (looks[0].computeBoundingBox(), looks[0].boundingBox), up = Math.max(tall.max.y, .3), long = (span[1] - span[0]) * .935 + (tall.max.x - tall.min.x) * .36
  const fov = 14, need = Math.max(long * .56 / (W / H), up * .62), far = need / Math.tan(fov * Math.PI / 360), at = new T.Vector3((w.spine[0].p.x + w.head.base.x) / 2, 0, (w.spine[0].p.z + w.head.base.z) / 2)
  // Tails are long: the middle of the whole animal, not of its trunk.
  // The ground is the mean of all feet: one alone may stand far down a ledge.
  const mid = (span[0] + span[1]) / 2, floor = w.legs.reduce((sum, l) => sum + l.plant.y, 0) / w.legs.length; at.set(w.x + s * mid * .8, floor + up * .5, w.z + c * mid * .8)
  const camera = new T.PerspectiveCamera(fov, W / H, .1, far * 3); camera.position.copy(at).addScaledVector(way, far); camera.position.y += far * .06; camera.lookAt(at); camera.updateMatrixWorld()
  // On a slope the legs or the head would leave the page: then the camera goes along and further back.
  // The first point of the tail is left out: without a tail nobody sets it, and it lies at the origin of the world.
  const ends = [...w.legs.flatMap(l => [l.knee, l.ankle, l.foot]), ...w.tail.slice(1).map(t => t.p), w.head.base, w.head.base.clone().addScaledVector(w.head.dir, a.plan.head.length)], q = new T.Vector3(), box = new T.Box3()
  let foot = .5 + up * .5 / (2 * need), dist = camera.position.distanceTo(at)
  for (let i = 0; i < 2; i++) {
    box.makeEmpty(); for (const e of ends) box.expandByPoint(q.copy(e).project(camera))
    if (Math.max(box.max.x, box.max.y, -box.min.x, -box.min.y) < .97) break
    const high = Math.tan(fov * Math.PI / 360) * dist, back = Math.max(1, (box.max.x - box.min.x) / 1.76, (box.max.y - box.min.y) / 1.7)
    camera.translateX((box.max.x + box.min.x) / 2 * high * W / H); camera.translateY((box.max.y + box.min.y) / 2 * high); camera.translateZ(dist * (back - 1)); dist *= back; camera.updateMatrixWorld()
    foot = .5 - q.set(at.x, floor, at.z).project(camera).y / 2
  }
  const old = {geometry: a.mesh.geometry, scan: a.skin.scan?.y, seen: a.mesh.visible, eyes: a.eyes.map(e => e.visible)}
  const worn = a.mesh.material, eyes = a.eyes.map(e => e.material); if (a.veiled) { a.mesh.material = a.skin.material; for (const e of a.eyes) e.material = a.skin.eye } // on paper a see-through animal is as plain as the others
  a.mesh.visible = true; a.mesh.geometry = looks[0]; for (const e of a.eyes) e.visible = true; if (a.skin.scan) a.skin.scan.y = 0
  const page = onPaper({renderer, scene, only: a.group, camera, draw, W, H, foot})
  a.mesh.material = worn; a.eyes.forEach((e, i) => { e.material = eyes[i] }); a.mesh.geometry = old.geometry; a.mesh.visible = old.seen; a.eyes.forEach((e, i) => { e.visible = old.eyes[i] }); if (a.skin.scan) a.skin.scan.y = old.scan
  return page
}

// One picture of `only` and nothing else, on paper, with a soft shade at the height `foot` (0 top, 1 bottom).
export function onPaper({renderer, scene, only, camera, draw, W, H, foot, wide: far = .36}) {
  const box = renderer.getDrawingBufferSize(new T.Vector2()), k = Math.min(box.x / W, box.y / H), wide = Math.floor(W * k), high = Math.floor(H * k)
  const hidden = scene.children.filter(o => o.visible && !o.isLight && o !== only), back = scene.background, colour = renderer.getClearColor(new T.Color()), alpha = renderer.getClearAlpha(), auto = renderer.shadowMap.autoUpdate
  const before = scene.onBeforeRender, after = scene.onAfterRender; scene.onBeforeRender = scene.onAfterRender = () => {} // no storm on the page
  for (const o of hidden) o.visible = false
  scene.background = null; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(PAPER, 1)
  const ratio = renderer.getPixelRatio(), view = renderer.getViewport(new T.Vector4()), cut = renderer.getScissorTest()
  renderer.setScissorTest(false); renderer.clear(); renderer.setViewport(0, 0, wide / ratio, high / ratio); draw(camera)
  const page = document.createElement('canvas'); page.width = W; page.height = H; const g = page.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(renderer.domElement, 0, box.y - high, wide, high, 0, 0, W, H)
  renderer.setViewport(view); renderer.setScissorTest(cut); renderer.setClearColor(colour, alpha); renderer.shadowMap.autoUpdate = auto; scene.background = back; scene.onBeforeRender = before; scene.onAfterRender = after
  for (const o of hidden) o.visible = true
  const shade = g.createRadialGradient(W / 2, 0, 0, W / 2, 0, W * far); shade.addColorStop(0, '#8d806acc'); shade.addColorStop(1, '#8d806a00')
  g.globalCompositeOperation = 'multiply'; g.save(); g.translate(0, foot * H); g.scale(1, .1); g.fillStyle = shade; g.fillRect(0, -W * .4, W, W * .8); g.restore(); g.globalCompositeOperation = 'source-over'
  return page
}
