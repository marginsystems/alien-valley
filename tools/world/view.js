// The valley with a grey ball (0.5 m) and a post (2 m) for scale. Drag to look, W A S D to move, no sound.
// tools/world/shoot.mjs drives the same page through window.shoot.
import * as THREE from 'three';
import { createWorld } from '../../src/world/index.js';

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, .05, 12000);
const size = (w, h) => { renderer.setPixelRatio(1); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
size(innerWidth, innerHeight);

const began = performance.now();
const ask = new URLSearchParams(location.search);
const world = await createWorld({ renderer, scene, camera, quality: +(ask.get("quality") ?? 2) });
const props = new THREE.Group();
const grey = new THREE.MeshStandardMaterial({ color: 0x808080, roughness: .8 });
const ball = new THREE.Mesh(new THREE.SphereGeometry(.25, 48, 32), grey), post = new THREE.Mesh(new THREE.CylinderGeometry(.03, .03, 2, 24), grey);
const chrome = new THREE.Mesh(new THREE.SphereGeometry(.15, 48, 32), new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: .05 }));
for (const m of [ball, post, chrome]) { m.castShadow = m.receiveShadow = true; props.add(m); }
scene.add(props);
const focus = new THREE.Vector3();
function put(x, z) {
  const h = (a, b) => world.ground.height(a, b);
  ball.position.set(x, h(x, z) + .25, z); post.position.set(x + .9, h(x + .9, z) + 1, z); chrome.position.set(x - .6, h(x - .6, z) + .15, z);
  focus.set(x, h(x, z) + .5, z);
}

// {from: [x, height above ground, z], to: [x, height above ground, z], fov, exposure, tone, props: [x, z], radius, steps, wait}
window.shoot = (o, w = 960, h = 540) => {
  size(w, h);
  const lift = p => new THREE.Vector3(p[0], world.ground.height(p[0], p[2]) + p[1], p[2]);
  camera.fov = o.fov ?? 40; camera.updateProjectionMatrix();
  camera.position.copy(lift(o.from)); camera.lookAt(lift(o.to));
  renderer.toneMapping = { agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping, neutral: THREE.NeutralToneMapping }[o.tone ?? 'aces'];
  renderer.toneMappingExposure = o.exposure ?? .85;
  props.visible = !!o.props;
  if (o.props) put(...o.props); else focus.copy(lift([o.to[0], .5, o.to[2]]));
  world.clear();
  for (const s of o.steps ?? []) { world.step({ ...s, y: world.ground.height(s.x, s.z) }); if (s.wait) world.update(s.wait, camera, focus, o.radius ?? 3); }
  renderer.info.autoReset = false; renderer.info.reset();
  world.update(o.wait ?? 0, camera, focus, o.radius ?? 3);
  renderer.render(scene, camera);
  const picture = renderer.domElement.toDataURL('image/jpeg', .9);
  return { picture, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
};
// Looks for things that pop: the camera travels, and every picture is compared with the one before, tile by tile. A
// steady move changes a tile steadily. A pop is one picture in which a tile changes far more than just before and after.
window.creep = ({ from, to, look, follow }, steps, w, h, only) => {
  size(w, h); camera.fov = 45; camera.updateProjectionMatrix(); props.visible = false; world.clear();
  const gl = renderer.getContext(), lift = p => new THREE.Vector3(p[0], world.ground.height(p[0], p[2]) + p[1], p[2]);
  const a = lift(from), b = lift(to), at = lift(look), end = follow ? at.clone().add(b).sub(a) : at, now = new Uint8Array(w * h * 4);
  const across = Math.ceil(w / 16), all = [], aim = new THREE.Vector3();
  let last = null;
  const pictures = [];
  for (let i = only ? only[0] : 0; i <= (only ? only[1] : steps); i++) {
    camera.position.lerpVectors(a, b, i / steps); aim.lerpVectors(at, end, i / steps); camera.lookAt(aim); focus.copy(aim);
    world.update(0, camera, focus, 2); renderer.render(scene, camera);
    if (only) { pictures.push(renderer.domElement.toDataURL('image/png')); continue; }
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, now);
    if (last) {
      const tiles = new Float32Array(across * Math.ceil(h / 16));
      for (let y = 0, o = 0; y < h; y++) for (let x = 0; x < w; x++, o += 4) tiles[(y >> 4) * across + (x >> 4)] += (Math.abs(now[o] - last[o]) + Math.abs(now[o + 1] - last[o + 1]) + Math.abs(now[o + 2] - last[o + 2])) / 768;
      all.push(tiles);
    }
    last = now.slice();
  }
  if (only) return pictures;
  const pops = [];
  let usual = 0, n = 0;
  for (let i = 1; i < all.length - 1; i++) for (let k = 0; k < all[i].length; k++) {
    const jump = all[i][k] - Math.max(all[i - 1][k], all[i + 1][k]);
    usual += all[i][k]; n++;
    if (jump > 0) pops.push({ jump, was: Math.max(all[i - 1][k], all[i + 1][k]), i: i + 1, x: (k % across) * 16, y: h - 16 - Math.floor(k / across) * 16 });
  }
  pops.sort((p, q) => q.jump - p.jump);
  return { usual: usual / n, over: [2, 4, 8].map(v => pops.filter(p => p.jump > v).length), tiles: n, top: pops.slice(0, 5) };
};

// Milliseconds a picture takes on the graphics card, over many pictures. `without` leaves parts out, to see what each costs.
window.time = (o, w, h, frames = 120, without = []) => {
  window.shoot(o, w, h);
  const gl = renderer.getContext(), dot = new Uint8Array(4), parts = scene.children.filter(c => without.includes(c.name) && c.name !== 'sun');
  for (const p of parts) p.visible = false;
  world.sun.light.castShadow = !without.includes('sun');
  const go = n => { for (let i = 0; i < n; i++) { if (!without.includes('update')) world.update(1 / 60, camera, focus, o.radius ?? 3); for (const p of parts) p.visible = false; renderer.render(scene, camera); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); };
  go(20); const t = performance.now(); go(frames); const ms = (performance.now() - t) / frames;
  for (const p of parts) p.visible = true;
  world.sun.light.castShadow = true;
  return { ms, calls: renderer.info.render.calls / (frames + 21), triangles: renderer.info.render.triangles / (frames + 21) };
};
window.world = world;
window.ready = `loaded in ${((performance.now() - began) / 1000).toFixed(1)} s`;

const keys = new Set();
let yaw = Math.PI, pitch = -.08, free = false;
const place = world.ground.starts[0];
camera.position.set(place.x, world.ground.height(place.x, place.z) + 1.7, place.z);
addEventListener('keydown', e => { keys.add(e.code); free = true; }); addEventListener('keyup', e => keys.delete(e.code));
addEventListener('pointermove', e => { if (e.buttons) { yaw -= e.movementX * .003; pitch -= e.movementY * .003; free = true; } });
if (!navigator.webdriver) {
  put(place.x + Math.sin(place.heading) * 5, place.z + Math.cos(place.heading) * 5);
  addEventListener('resize', () => size(innerWidth, innerHeight));
  let last = performance.now();
  renderer.setAnimationLoop(t => {
    const dt = Math.min(.05, (t - last) / 1000); last = t;
    const v = (keys.has('ShiftLeft') ? 12 : 3) * dt, f = (keys.has('KeyW') ? v : 0) - (keys.has('KeyS') ? v : 0), s = (keys.has('KeyD') ? v : 0) - (keys.has('KeyA') ? v : 0);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.position.x += -Math.sin(yaw) * f + Math.cos(yaw) * s; camera.position.z += -Math.cos(yaw) * f - Math.sin(yaw) * s;
    camera.position.y = world.ground.height(camera.position.x, camera.position.z) + 1.7;
    world.update(dt, camera, focus, 3);
    renderer.render(scene, camera);
  });
}
