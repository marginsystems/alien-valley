// The skin bench: one animal, a low sun, sky light from a photographed sky and a dusty plane.
import * as T from 'three'
import {HDRLoader} from 'three/examples/jsm/loaders/HDRLoader.js'
import {createSkin} from '../../src/skin/index.js'
import {standIn, eyeStudy} from './body.js'
import {looks} from './looks.js'

const renderer = new T.WebGLRenderer({antialias: true, preserveDrawingBuffer: true})
renderer.setPixelRatio(1); renderer.setSize(innerWidth, innerHeight); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = .62
document.body.append(renderer.domElement)
const scene = new T.Scene(), camera = new T.PerspectiveCamera(32, innerWidth / innerHeight, .02, 200), V = (x, y, z) => new T.Vector3(x, y, z)

// The sun leaves the photograph and becomes a lamp of the same strength, so it is not counted twice.
const sky = await new HDRLoader().setDataType(T.FloatType).loadAsync(new URL('./sky.hdr', import.meta.url).href)
const {data, width, height} = sky.image, sun = V(0, 0, 0), sunLight = new T.Color(0, 0, 0), zenith = new T.Color(0, 0, 0), ambient = new T.Color(0, 0, 0)
let top = 0
for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
  const i = (y * width + x) * 4, theta = (y + .5) / height * Math.PI, phi = (x + .5) / width * Math.PI * 2, area = Math.sin(theta) * Math.PI / height * Math.PI * 2 / width, up = Math.cos(theta), l = Math.max(data[i], data[i + 1], data[i + 2])
  const dir = V(-Math.sin(theta) * Math.cos(phi), up, -Math.sin(theta) * Math.sin(phi)), limit = 6
  if (l > limit) { const k = 1 - limit / l; sunLight.r += data[i] * k * area; sunLight.g += data[i + 1] * k * area; sunLight.b += data[i + 2] * k * area; sun.addScaledVector(dir, l * area); for (let c = 0; c < 3; c++) data[i + c] *= limit / l }
  if (theta < .5) { zenith.r += data[i] * area; zenith.g += data[i + 1] * area; zenith.b += data[i + 2] * area; top += area }
  if (up > 0) { ambient.r += data[i] * area * up; ambient.g += data[i + 1] * area * up; ambient.b += data[i + 2] * area * up }
}
sunLight.lerp(new T.Color(1, 1, 1).multiplyScalar(sunLight.r * .3 + sunLight.g * .6 + sunLight.b * .1), .3); sun.normalize(); zenith.multiplyScalar(1 / top)
sky.mapping = T.EquirectangularReflectionMapping; sky.needsUpdate = true
scene.environment = sky; scene.background = sky
const lamp = new T.DirectionalLight(0xffffff, 1); lamp.color.copy(sunLight); lamp.castShadow = true; lamp.shadow.mapSize.set(4096, 4096); lamp.shadow.radius = 1.6
Object.assign(lamp.shadow.camera, {left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 16}); lamp.shadow.bias = -.0002; lamp.shadow.normalBias = .012
const turn = new T.Group(); scene.add(turn, lamp, lamp.target)
const soil = new T.Color(.27, .22, .165), lit = ambient.clone().add(sunLight.clone().multiplyScalar(sun.y)).multiplyScalar(1 / Math.PI).multiply(soil)
const light = {sunDirection: {value: sun}, sunColor: {value: sunLight}, skyColor: {value: zenith}, groundColor: {value: lit}, hazeColor: {value: new T.Color(.7, .72, .75)}, hazeDensity: {value: .0006}}
console.log('sun', sun.toArray().map(v => v.toFixed(2)), 'irradiance', sunLight.toArray().map(v => v.toFixed(2)), 'sky', ambient.toArray().map(v => v.toFixed(2)), 'zenith', zenith.toArray().map(v => v.toFixed(2)), 'ground', lit.toArray().map(v => v.toFixed(3)))
const ground = new T.Mesh(new T.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({color: soil, roughness: 1})); ground.receiveShadow = true; scene.add(ground)
ground.material.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 at;').replace('#include <begin_vertex>', '#include <begin_vertex>\nat = position;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 at; float h21(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } float vn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }').replace('#include <color_fragment>', 'float fw = length(fwidth(at)); diffuseColor.rgb *= .7 + .35 * vn(at.xz * 3.) + .25 * (vn(at.xz * 40.) - .5) * smoothstep(.02, .005, fw) + .3 * (vn(at.xz * 170.) - .5) * smoothstep(.006, .001, fw);') }

let now = null
const bodies = {}
// Put a skin on the stand-in.
function dress(look, extra = {}) {
  const skinPlan = {...(looks[look] || looks.elephant), ...extra}, started = performance.now()
  const skin = createSkin({plan: {height: 1.15, skin: skinPlan}, light, renderer}), made = performance.now()
  if (now) { turn.remove(now.body.mesh); now.skin.dispose() }
  const body = bodies.one || (bodies.one = standIn(skin, skin.eye))
  body.mesh.material = skin.material; body.balls.forEach(b => b.material = skin.eye); body.mesh.customDepthMaterial = undefined
  const grown = performance.now(), f = skin.fit(body.mesh.geometry), done = performance.now()
  turn.add(body.mesh)
  now = {skin, body, look}
  return {look, kind: skin.kind, create: Math.round(made - started), body: Math.round(grown - made), fit: Math.round(done - grown), bytes: f.bytes, scales: f.body.scales?.many, lost: f.body.scales?.lost, style: f.body.scales?.style.name, vertices: f.body.vertices}
}
// Where to look: a point of the rest pose, the side it is seen from, how far away.
const spots = {
  flank: [V(.3, 1.2, .1), V(1, .12, .12)], back: [V(.12, 1.47, 0), V(.55, .8, -.3)], shoulder: [V(.25, 1.1, .45), V(1, .1, .5)], knee: [V(.3, .62, .5), V(1, .1, .55)], foot: [V(.27, .08, .5), V(.8, .35, 1)],
  belly: [V(.2, .92, .05), V(1, -.35, .1)], head: [V(.1, 1.58, 1.25), V(1, .1, .75)], eye: [V(.13, 1.62, 1.215), V(.86, .16, .5)], ear: [V(.2, 1.6, .95), V(.35, .1, 1)], horn: [V(.2, 1.9, 1.02), V(1, .1, .6)], throat: [V(.05, 1.25, .85), V(1, -.1, .5)], whole: [V(0, 1, -.1), V(1, .16, .55)], front: [V(0, 1.1, .3), V(.35, .08, 1)]
}
// `sunAt`: degrees between the look and the sun, 0 behind the camera, 90 from the side, 180 into the sun.
function shot({at = 'whole', far = 6, sunAt = 60, bend = 0, jiggle = 0, fov = 32, exposure} = {}) {
  const [point, side] = spots[at], {body, skin} = now
  const view = side.clone().normalize(), want = Math.atan2(sun.x, sun.z) + sunAt * Math.PI / 180, have = Math.atan2(view.x, view.z)
  turn.rotation.y = want - have
  for (const l of body.legs) { const a = bend * (l.z > 0 ? 1 : -1); body.rig[l.hip].rotation.x = -a * .9; body.rig[l.knee].rotation.x = a * 1.5; body.rig[l.ankle].rotation.x = -a * .8 }
  body.rig[body.B.neck].rotation.x = bend * .3
  turn.updateMatrixWorld(true)
  skin.update(1 / 60, {jiggle: V(0, -jiggle, jiggle * .4)})
  // Follow the point as the bones carry it: the nearest vertex of the rest pose.
  const p = body.mesh.geometry.attributes.position, q = V(0, 0, 0); let near = 9, who = 0
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); const d = q.distanceToSquared(point); if (d < near) { near = d; who = i } }
  body.mesh.skeleton.update(); body.mesh.getVertexPosition(who, q); const target = at === 'whole' || at === 'front' ? turn.localToWorld(point.clone()) : turn.localToWorld(q.clone())
  view.applyAxisAngle(V(0, 1, 0), turn.rotation.y)
  camera.fov = fov; camera.aspect = innerWidth / innerHeight; camera.position.copy(target).addScaledVector(view, far); camera.position.y = Math.max(.06, camera.position.y); camera.near = far * .05; camera.far = 300; camera.lookAt(target); camera.updateProjectionMatrix()
  lamp.target.position.set(0, .9, 0); lamp.position.copy(lamp.target.position).addScaledVector(sun, 8)
  if (exposure) renderer.toneMappingExposure = exposure
  const t = performance.now(); renderer.render(scene, camera); const gl = renderer.getContext(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))
  return Math.round(performance.now() - t)
}
function size(w, h) { renderer.setSize(w, h) }
// An eye by itself, at two metres: `yaw` and `pitch` turn it, `look` moves the ball between its lids.
function eye({look = 'elephant', far = .16, sunAt = 50, yaw = 0, pitch = 0, gaze = 0, extra = {}} = {}) {
  const plan = {...looks[look], ...extra}; plan.grain *= .32
  const skin = createSkin({plan: {height: 1.15, skin: plan}, light, renderer}), study = eyeStudy(skin), had = turn.visible
  turn.visible = false; study.group.position.set(0, 2, 0); scene.add(study.group); study.ball.rotation.set(0, gaze, 0)
  const face = Math.atan2(sun.x, sun.z) + sunAt * Math.PI / 180; study.group.rotation.set(-pitch, face + yaw, 0, 'YXZ')
  camera.fov = 24; camera.aspect = innerWidth / innerHeight; camera.near = .01; camera.far = 300; camera.position.set(Math.sin(face) * far, 2, Math.cos(face) * far); camera.lookAt(0, 2, 0); camera.updateProjectionMatrix()
  const old = {left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 16}; Object.assign(lamp.shadow.camera, {left: -.09, right: .09, top: .09, bottom: -.09, near: 1, far: 9}); lamp.shadow.camera.updateProjectionMatrix(); lamp.shadow.normalBias = .0006
  lamp.target.position.set(0, 2, 0); lamp.position.set(0, 2, 0).addScaledVector(sun, 4)
  renderer.render(scene, camera); renderer.render(scene, camera)
  Object.assign(lamp.shadow.camera, old); lamp.shadow.camera.updateProjectionMatrix(); lamp.shadow.normalBias = .012; scene.remove(study.group); turn.visible = had; skin.dispose(); study.lids.geometry.dispose()
}
window.bench = {dress, shot, eye, size, renderer, scene, camera, get now() { return now }}
const ask = new URLSearchParams(location.search)
if (ask.has('look')) { dress(ask.get('look')); shot({at: ask.get('at') || 'whole', far: +(ask.get('far') || 5), sunAt: +(ask.get('sun') || 60)}) }
window.ready = true
