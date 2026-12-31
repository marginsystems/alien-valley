// The storm on its own. Drag to look, W A S D to walk, Space starts a storm from where you look, M turns the sound on,
// H stands in the shelter. tools/storm/shots.mjs drives the same page through window.still and window.time.
import * as THREE from 'three';
import { createWorld } from '../../src/world/index.js';
import { createStorm } from '../../src/storm/index.js';

const ask = new URLSearchParams(location.search), quality = +(ask.get('quality') ?? 1);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .85;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(65, 1, .05, 12000);
const size = (w, h) => { renderer.setPixelRatio(1); renderer.setSize(w, h); camera.aspect = w / h; camera.updateProjectionMatrix(); };
size(innerWidth, innerHeight);
const world = await createWorld({ renderer, scene, camera, quality }), loaded = performance.now();
const storm = await createStorm({ renderer, scene, camera, world, quality });
const made = performance.now() - loaded;

// Something to be hidden by the dust: grey posts of 2 m at 4, 8, 16, 32 and 64 m, and a plain cabin to look out of.
const grey = new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: .85 }), posts = new THREE.Group();
for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(.05 + i * .05, .05 + i * .05, 2, 20), grey); m.castShadow = m.receiveShadow = true; posts.add(m); }
const cabin = new THREE.Group(), dark = new THREE.MeshStandardMaterial({ color: 0x3b3a38, roughness: .7, side: THREE.DoubleSide });
for (const [w, h, x, y] of [[3.4, .95, 0, -.52 - .95 / 2 + .02], [3.4, .8, 0, .55 + .4], [.7, 2.4, -1.35, 0], [.7, 2.4, 1.35, 0]]) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, .12), dark); m.position.set(x, y, -.9); cabin.add(m); }
// A stand-in for the giant that walks past the window: 6 m high, on four legs.
const giant = new THREE.Group(), hide = new THREE.MeshStandardMaterial({ color: 0x6d6458, roughness: .8 });
for (const [r, l, x, y, z, a, b] of [[1.05, 2.6, 0, 3.6, 0, 0, Math.PI / 2], [.32, 2.4, 2.6, 5.0, 0, 0, -.75], [.34, .7, 3.6, 5.9, 0, 0, 1.4], [.3, 2.8, -1.2, 1.5, .5, 0, .08], [.3, 2.8, -1.0, 1.5, -.5, 0, -.12], [.3, 2.8, 1.3, 1.5, .5, 0, -.1], [.3, 2.8, 1.1, 1.5, -.5, 0, .14], [.2, 3, -2.7, 3.2, 0, 0, 1.15]]) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 8, 20), hide); m.position.set(x, y, z); m.rotation.set(a, 0, b); m.castShadow = m.receiveShadow = true; giant.add(m);
}
scene.add(posts, cabin, giant);
const focus = new THREE.Vector3(), eye = new THREE.Vector3(), aim = new THREE.Vector3();

function look(o, w, h) {
  size(w, h); camera.fov = o.fov ?? 65; camera.updateProjectionMatrix();
  const [x, z] = o.at ?? [0, 0], y = world.ground.height(x, z) + (o.up ?? 1.7), a = o.heading ?? 0, p = o.pitch ?? .06;
  camera.position.set(x, y, z); camera.lookAt(aim.set(x + Math.sin(a) * Math.cos(p), y + Math.sin(p), z + Math.cos(a) * Math.cos(p))); camera.updateMatrixWorld(); eye.copy(camera.position);
  posts.visible = !!o.posts; cabin.visible = !!o.cabin; cabin.position.copy(camera.position); cabin.quaternion.copy(camera.quaternion);
  if (o.posts) posts.children.forEach((m, i) => { const r = 4 * 2 ** i, b = a + [-.22, .16, -.08, .25, .02][i], px = x + Math.sin(b) * r, pz = z + Math.cos(b) * r; m.position.set(px, world.ground.height(px, pz) + .95, pz); });
  giant.visible = !!o.giant;
  if (o.giant) { const [r, off = 0] = o.giant, px = x + Math.sin(a) * r + Math.cos(a) * off, pz = z + Math.cos(a) * r - Math.sin(a) * off; giant.position.set(px, world.ground.height(px, pz), pz); giant.rotation.y = a + Math.PI; }
  focus.set(x + Math.sin(a) * 6, 0, z + Math.cos(a) * 6); focus.y = world.ground.height(focus.x, focus.z);
}
const frame = dt => { storm.update(dt, eye); world.update(dt, camera, focus, radius); };
let last = null, radius = 24;                         // as the game does it
// The storm runs up to `t` seconds and one picture is taken. Shots with the same storm, in order of time, go on from the last.
// The hour of a shot: `day` 0, 1 or 2. `moves` is the hour that comes while its storm is thickest, as in the game.
const hour = async o => { if (world.today !== (o.day ?? 0)) { storm.clear(); last = null; world.clear(); if (o.day) { await world.prepareDay(o.day); world.day(o.day); } } if (o.moves) await world.prepareDay(o.moves); };
let thick = 0;
const moves = (o, dt) => { thick = storm.phase !== 'calm' && storm.at(eye.x, eye.z) > .85 ? thick + dt : 0; if (o.moves && thick > 3) world.day(o.moves); };
window.still = async (o, w = 1280, h = 720) => {
  await hour(o); look(o, w, h);
  if (o.calm) { storm.clear(); last = null; if (o.sown) { world.weather.fill(o.sown, ...(o.wind ?? [.8, .6])); world.weather.drift(1); } storm.shelter = 0; for (let i = 0; i < 3; i++) frame(1 / 60); renderer.render(scene, camera); return { picture: renderer.domElement.toDataURL('image/jpeg', .95), phase: 'calm', eta: 0, at: 0, wind: [], sun: [], sky: [] }; }
  const key = JSON.stringify([o.storm, o.at, o.shelter]);
  if (key !== last || storm.time > o.t || storm.phase === 'calm') { storm.clear(); storm.start(o.storm); last = key; }
  storm.shelter = o.shelter ?? 0;
  storm.room = o.room ? { x: eye.x, z: eye.z, heading: o.heading, ...o.room } : null;
  const until = t => { while (storm.time < t - 1e-6 && storm.phase !== 'calm') { const dt = Math.min(1 / 30, t - storm.time); storm.update(dt, eye); if (o.moves) { moves(o, dt); world.update(dt, camera, focus, radius); } } };
  if (o.ease) { until(o.t - o.ease); storm.ease(6); }
  // [seconds ago, strength, metres ahead, metres to the right]
  if (o.flash) { const [ago, strong, ahead, right = 0] = o.flash, a = o.heading ?? 0; until(o.t - ago); storm.flash(strong, eye.x + Math.sin(a) * ahead - Math.cos(a) * right, eye.z + Math.cos(a) * ahead + Math.sin(a) * right); }
  until(o.t);
  if (o.steps) for (const s of o.steps) world.step({ ...s, y: world.ground.height(s.x, s.z) });
  world.update(o.wait ?? 1 / 30, camera, focus, radius = o.radius ?? 24);
  renderer.render(scene, camera);
  const f = v => +v.toFixed(3);
  return { picture: renderer.domElement.toDataURL('image/jpeg', .93), phase: storm.phase, lull: f(storm.lull), eta: f(storm.eta), at: f(storm.at(eye.x, eye.z)), wind: storm.wind.toArray().map(f), sun: world.light.sunColor.value.toArray().map(f), sky: world.light.skyColor.value.toArray().map(f) };
};
// Milliseconds a picture takes on the graphics card at `t` seconds, and what is left of it without the storm.
window.time = async (o, w, h, frames = 120) => {
  await window.still(o, w, h);
  const gl = renderer.getContext(), dot = new Uint8Array(4), go = n => { for (let i = 0; i < n; i++) { if (storm.phase !== 'calm') storm.update(0, eye); world.update(0, camera, focus, radius); renderer.render(scene, camera); } gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); };
  const measure = () => { go(20); const t = performance.now(); go(frames); return (performance.now() - t) / frames; };
  const all = measure(); storm.clear(); const calm = measure();
  return { all, calm };
};
// Three things that must not show: the first picture of a storm, the last one, and any trace of it afterwards. The largest
// step of any pixel, 0 to 255, and how many are more than two steps off.
window.seams = (o, w, h) => {
  const gl = renderer.getContext(), read = () => { world.update(0, camera, focus, radius); renderer.render(scene, camera); const a = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); return a; };
  const apart = (a, b) => { let most = 0, many = 0; for (let i = 0; i < a.length; i++) { const d = Math.abs(a[i] - b[i]); if (d > most) most = d; if (d > 2) many++; } return [most, many]; };
  storm.clear(); storm.shelter = 0; look(o, w, h); read(); const calm = read();
  storm.start(o.storm); storm.update(1 / 60, eye); const first = read();
  while (storm.time < storm.end - 1 / 30) storm.update(1 / 60, eye);
  // The storm ends by itself and leaves its sand; `clear` takes that away too.
  const last = read(); while (storm.phase !== 'calm') storm.update(1 / 60, eye); const ended = read(); storm.clear(); const after = read();
  return { first: apart(calm, first), last: apart(ended, last), after: apart(calm, after) };
};
// Goes through a whole storm and watches 16 x 9 fields of the picture: the largest change of a field's mean brightness, 0 to
// 255, from one picture to the next, and when. Lightning is left out, it has a test of its own.
// `only` [from, to] draws just those seconds and hands back the pictures.
window.jumps = async (o, w = 640, h = 360, fps = 60, only = null, calm = 0) => {
  await hour(o);
  storm.clear(); for (let i = 0; i < calm * 10; i++) storm.update(.1, eye); // the wind goes on from where it was, so every storm is another one
  storm.shelter = 0; look(o, w, h); storm.start({ ...o.storm, lightning: 0 }); storm.shelter = o.shelter ?? 0; storm.room = o.room ? { x: eye.x, z: eye.z, heading: o.heading } : null;
  const gl = renderer.getContext(), a = new Uint8Array(w * h * 4), steps = [], pictures = [], took = []; let before = null, turned = null;
  while (storm.phase !== 'calm') {
    const began = performance.now(), day = world.today; storm.update(1 / fps, eye); moves(o, 1 / fps); if (world.today !== day) turned = storm.time;
    if (only && storm.time > only[1]) break;
    if (only && storm.time < only[0]) continue;
    world.update(1 / fps, camera, focus, radius); renderer.render(scene, camera); if (only) pictures.push(renderer.domElement.toDataURL('image/jpeg', .9));
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a); took.push([performance.now() - began, storm.time]);
    const fields = new Float32Array(144); for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) { const i = (y * w + x) * 4; fields[(y * 9 / h | 0) * 16 + (x * 16 / w | 0)] += (a[i] * .3 + a[i + 1] * .59 + a[i + 2] * .11) / (w * h / 576); }
    if (before) { let most = 0, mean = 0; for (let i = 0; i < 144; i++) { const d = Math.abs(fields[i] - before[i]); most = Math.max(most, d); mean += (fields[i] - before[i]) / 144; } steps.push([+storm.time.toFixed(2), +most.toFixed(2), +mean.toFixed(2)]); }
    before = fields;
  }
  const top = k => [...steps].sort((p, q) => Math.abs(q[k]) - Math.abs(p[k])).slice(0, 5).map(s => `${s[k]} at ${s[0]} s`);
  if (only) return { steps, pictures };
  const ms = l => { const v = l.map(t => t[0]).sort((p, q) => p - q); return v.length ? `middle ${v[v.length >> 1].toFixed(1)} ms, longest ${v.slice(-3).reverse().map(t => t.toFixed(1))}` : 'none'; };
  const near = turned === null ? null : { at: +turned.toFixed(2), then: ms(took.filter(t => t[1] >= turned && t[1] < turned + .7)), before: ms(took.filter(t => t[1] < turned && t[1] > turned - 2)), steps: steps.filter(s => s[0] > turned - .02 && s[0] < turned + 5).sort((p, q) => q[1] - p[1]).slice(0, 4).map(s => `${s[1]} at ${s[0]} s`) };
  return { pictures: steps.length, field: top(1), whole: top(2), ...(near ? { hour: near } : {}) };
};
// A storm for the ears, drawn into a buffer: `inside` is the second one steps into the pod. Mono, 32 bit, base64.
window.hear = async (o, inside = 1e9, rate = 32000) => {
  storm.clear(); storm.shelter = 0; look(o, 64, 36);
  const p = { warn: 60, hold: 40, ...o.storm }, before = 2, secs = before + p.warn + p.hold + 12 + 4, ctx = new OfflineAudioContext(1, Math.ceil(secs * rate), rate), voice = storm.sound(ctx, ctx.destination), dt = 1 / 30;
  for (let t = dt; t < secs - dt; t += dt) ctx.suspend(t).then(() => { if (t >= before && t - dt < before) storm.start(o.storm); storm.shelter = Math.min(1, Math.max(0, (t - before - inside) / .6)); storm.update(dt, eye); ctx.resume(); });
  storm.update(0, eye);
  const bytes = new Uint8Array((await ctx.startRendering()).getChannelData(0).buffer); storm.clear(); voice.dispose?.();
  let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
};
// Walks `metres` ahead at 1.5 m/s and 60 pictures a second. In tiles of 16 dots: how much a picture usually differs from the last,
// and what jumps out: a change larger than those before and after it. That is a stone or an edge that pops.
// With `pace` in metres a picture small enough, the ground itself hardly changes and only shadow edges that jump are left.
window.walk = async (o, w, h, metres = 4, pace = .025) => {
  await hour(o);
  storm.clear(); storm.shelter = 0; const gl = renderer.getContext(), across = Math.ceil(w / 16), down = Math.ceil(h / 16), all = [], from = o.at, a = o.heading ?? 0, n = Math.round(metres / pace); let last = null;
  for (let i = 0; i <= n; i++) {
    const s = i * pace; look({ ...o, at: [from[0] + Math.sin(a) * s, from[1] + Math.cos(a) * s] }, w, h); radius = 24; storm.update(0, eye); world.update(0, camera, focus, 24); renderer.render(scene, camera);
    const now = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, now);
    if (last) { const t = new Float32Array(across * down); for (let y = 0, k = 0; y < h; y++) for (let x = 0; x < w; x++, k += 4) t[(y >> 4) * across + (x >> 4)] += (Math.abs(now[k] - last[k]) + Math.abs(now[k + 1] - last[k + 1]) + Math.abs(now[k + 2] - last[k + 2])) / 768; all.push(t); }
    last = now;
  }
  const pops = []; let usual = 0;
  for (let i = 1; i < all.length - 1; i++) for (let k = 0; k < all[i].length; k++) { usual += all[i][k]; const b = Math.max(all[i - 1][k], all[i + 1][k]); pops.push([all[i][k] - b, i, (k % across) * 16, h - 16 - Math.floor(k / across) * 16]); }
  const jumps = pops.filter(p => p[0] > 0).sort((p, q) => q[0] - p[0]);
  return { usual: +(usual / pops.length).toFixed(2), over2: jumps.filter(p => p[0] > 2).length, over4: jumps.filter(p => p[0] > 4).length, over8: jumps.filter(p => p[0] > 8).length, of: pops.length, top: jumps.slice(0, 6).map(p => `${p[0].toFixed(1)} at picture ${p[1] + 1}, ${p[2]} ${p[3]}`) };
};
window.valley = { world, storm, scene, camera, renderer, THREE, frame, look };
window.ready = `the storm was made in ${(made / 1000).toFixed(2)} s`;

if (!navigator.webdriver) {
  const keys = new Set(), place = world.ground.starts[0]; let yaw = 0, pitch = .05, from = 1.8, audio = null;
  camera.position.set(place.x, 0, place.z); posts.visible = cabin.visible = giant.visible = false;
  addEventListener('keydown', e => {
    keys.add(e.code);
    if (e.code === 'Space') { from = yaw + Math.PI; storm.start({ from, warn: +(ask.get('warn') ?? 60), hold: +(ask.get('hold') ?? 40) }); }
    if (e.code === 'KeyH') storm.shelter = storm.shelter ? 0 : 1;
    if (e.code === 'KeyM') { if (!audio) { audio = new AudioContext(); storm.sound(audio, audio.destination); } else audio.state === 'running' ? audio.suspend() : audio.resume(); }
  });
  addEventListener('keyup', e => keys.delete(e.code)); addEventListener('resize', () => size(innerWidth, innerHeight));
  addEventListener('pointermove', e => { if (e.buttons) { yaw -= e.movementX * .003; pitch -= e.movementY * .003; } });
  let before = performance.now();
  renderer.setAnimationLoop(t => {
    const dt = Math.min(.05, (t - before) / 1000); before = t;
    const v = (keys.has('ShiftLeft') ? 12 : 3) * dt, f = (keys.has('KeyW') ? v : 0) - (keys.has('KeyS') ? v : 0), s = (keys.has('KeyD') ? v : 0) - (keys.has('KeyA') ? v : 0);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.position.x += -Math.sin(yaw) * f + Math.cos(yaw) * s; camera.position.z += -Math.cos(yaw) * f - Math.sin(yaw) * s;
    camera.position.y = world.ground.height(camera.position.x, camera.position.z) + 1.7; camera.updateMatrixWorld(); eye.copy(camera.position);
    focus.set(eye.x, eye.y - 1.7, eye.z); frame(dt); renderer.render(scene, camera);
  });
}
