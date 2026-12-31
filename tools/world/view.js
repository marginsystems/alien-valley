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

// Which things a picture spends its triangles on, shadows apart.
const spent = new Map(), draw = renderer.renderBufferDirect;
renderer.renderBufferDirect = function (view, where, geometry, material, object, group) {
  const before = renderer.info.render.triangles; draw.call(renderer, view, where, geometry, material, object, group);
  const name = `${object.name || object.parent?.name || material.name || object.type}${view === camera ? '' : ' (shadow)'}`; spent.set(name, (spent.get(name) ?? 0) + renderer.info.render.triangles - before);
};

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
  world.clear(!!world.today);
  for (const s of o.steps ?? []) { world.step({ ...s, y: world.ground.height(s.x, s.z) }); if (s.wait) world.update(s.wait, camera, focus, o.radius ?? 3); }
  renderer.info.autoReset = false; renderer.info.reset(); spent.clear();
  world.update(o.wait ?? 0, camera, focus, o.radius ?? 3, o.exact);
  renderer.render(scene, camera);
  const picture = renderer.domElement.toDataURL('image/jpeg', .9);
  return { picture, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, spent: [...spent].filter(v => v[1] > 2e4).sort((p, q) => q[1] - p[1]) };
};
// Looks for things that pop: the camera travels, and every picture is compared with the one before, tile by tile. A
// steady move changes a tile steadily. A pop is one picture in which a tile changes far more than just before and after.
window.creep = ({ from, to, look, follow, reach = 2 }, steps, w, h, only) => {
  size(w, h); camera.fov = 45; camera.updateProjectionMatrix(); props.visible = false; world.clear();
  const gl = renderer.getContext(), lift = p => new THREE.Vector3(p[0], world.ground.height(p[0], p[2]) + p[1], p[2]);
  const a = lift(from), b = lift(to), at = lift(look), end = follow ? at.clone().add(b).sub(a) : at, now = new Uint8Array(w * h * 4);
  const across = Math.ceil(w / 16), all = [], aim = new THREE.Vector3();
  let last = null;
  const pictures = [];
  for (let i = only ? only[0] : 0; i <= (only ? only[1] : steps); i++) {
    camera.position.lerpVectors(a, b, i / steps); aim.lerpVectors(at, end, i / steps); camera.lookAt(aim); focus.copy(aim);
    world.update(0, camera, focus, reach); renderer.render(scene, camera);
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

// Milliseconds the page itself needs per picture while the eye moves at 14 m/s, drawing left out: mean and the slowest of `n`.
window.drive = (o, n = 300) => {
  window.shoot(o, 320, 180);
  const way = new THREE.Vector3(o.to[0] - o.from[0], 0, o.to[2] - o.from[2]).normalize().multiplyScalar(14 / 60), all = [];
  for (let i = 0; i < n; i++) {
    camera.position.add(way); focus.add(way); camera.position.y = world.ground.height(camera.position.x, camera.position.z) + o.from[1];
    const t = performance.now(); world.update(1 / 60, camera, focus, o.radius ?? 6); all.push(performance.now() - t);
  }
  all.sort((a, b) => a - b); return { mean: +(all.reduce((a, b) => a + b) / n).toFixed(2), slow: +all[Math.floor(n * .98)].toFixed(2), worst: +all[n - 1].toFixed(2) };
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
// Pictures are taken once the fine light of the wide land is there.
for (let i = 0; i < 2000 && !world.settled; i++) { world.update(.1, camera, focus, 3); await new Promise(r => setTimeout(r, 20)); }
// Another hour of the day, with its light on the wide land.
const settle = async () => { for (let i = 0; i < 4000 && !(world.settled && i > 60); i++) { world.update(.1, camera, focus, 3); await new Promise(r => setTimeout(r, 10)); } return world.settled; };
window.hour = async step => { await world.prepareDay(step); world.day(step); return settle(); };

// Does the picture lie where `height` says? The depth of random points of a picture, turned back into places of the land. Pebbles, which
// nobody feels, and dust are left out. {n, worst, p50, p99} in millimetres for what faces up within `far` metres, and the worst places.
const seen = new THREE.WebGLRenderTarget(4, 4, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const reads = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: { uDepth: { value: null } }, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform highp sampler2D uDepth; void main() { gl_FragColor = vec4(texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r, 0., 0., 1.); }', depthTest: false, depthWrite: false }));
window.depths = (o, w, h, many = 4000, far = 25) => {
  window.shoot(o, w, h);
  const deep = new THREE.WebGLRenderTarget(w, h, { depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) }), was = scene.children.filter(c => c.visible && /pebbles|dust/.test(c.name));
  for (const c of was) c.visible = false;
  const hadProps = props.visible;
  props.visible = false; renderer.setRenderTarget(deep); renderer.render(scene, camera);
  for (const c of was) c.visible = true; props.visible = hadProps;
  seen.setSize(w, h); reads.material.uniforms.uDepth.value = deep.depthTexture; renderer.setRenderTarget(seen); renderer.render(reads, flat); renderer.setRenderTarget(null);
  const all = new Float32Array(w * h * 4); renderer.readRenderTargetPixels(seen, 0, 0, w, h, all); deep.depthTexture.dispose(); deep.dispose();
  const p = new THREE.Vector3(), n = new THREE.Vector3(), soil = [], stone = [];
  let s = 11; const random = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < many * 20 && soil.length + stone.length < many; k++) {
    const x = Math.floor(random() * w), y = Math.floor(random() * h), z = all[(y * w + x) * 4];
    if (z >= 1) continue;
    p.set((x + .5) / w * 2 - 1, (y + .5) / h * 2 - 1, z * 2 - 1).unproject(camera);
    const d = p.distanceTo(camera.position); if (d > far) continue;
    world.ground.normal(p.x, p.z, n, .04); if (n.y < .8) continue;
    // The rim of a stone and the brink of a crack are walls: a hair sideways is a lot up and down.
    const around = [[.06, 0], [-.06, 0], [0, .06], [0, -.06]].map(([a, b]) => world.ground.height(p.x + a, p.z + b)); if (Math.max(...around) - Math.min(...around) > .12) continue;
    const off = (p.y - world.ground.height(p.x, p.z)) * 1000;
    (world.ground.stone(p.x, p.z) > .005 ? stone : soil).push({ off: Math.abs(off), sign: Math.sign(off), d: +d.toFixed(1), x: +p.x.toFixed(2), z: +p.z.toFixed(2) });
  }
  const sum = a => { a.sort((p, q) => p.off - q.off); const at = f => +(a[Math.min(a.length - 1, Math.floor(a.length * f))]?.off ?? 0).toFixed(1); return { n: a.length, p50: at(.5), p90: at(.9), p99: at(.99), over20: a.filter(v => v.off > 20).length, worst: a.slice(-3) }; };
  // Where somebody stands: within 6 m of the eye, or of the focus if the shot asks for exact ground there.
  const close = [...soil, ...stone].filter(v => v.d < 6 || (o.exact && Math.hypot(v.x - focus.x, v.z - focus.z) < o.exact));
  return { close: sum(close), soil: sum(soil), stone: sum(stone) };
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
