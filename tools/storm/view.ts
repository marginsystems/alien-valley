import * as THREE from 'three';
import { createWorld } from '../../src/world/index.ts';
import { createStorm } from '../../src/storm/index.ts';
import type { Storm, StormPhase, StormRoom, StormStart } from '../../src/storm/types.ts';
import type { Footfall, World } from '../../src/world/types.ts';

export interface StormShot {
  t?: number;
  storm?: StormStart;
  at?: [x: number, z: number];
  up?: number;
  heading?: number;
  pitch?: number;
  fov?: number;
  posts?: boolean;
  cabin?: boolean;
  shelter?: number;
  room?: Partial<StormRoom>;
  giant?: [ahead: number, side?: number] | null;
  ease?: number;
  flash?: [ago: number, strength: number, ahead: number, right?: number];
  calm?: boolean;
  sown?: number;
  wind?: [x: number, z: number];
  day?: number;
  moves?: number;
  steps?: Footfall[];
  wait?: number;
  radius?: number;
}

export type StormShots = Record<string, StormShot>;

export interface Still {
  picture: string;
  phase: StormPhase;
  lull?: number;
  eta: number;
  at: number;
  wind: number[];
  sun: number[];
  sky: number[];
}

export interface Timed {
  all: number;
  calm: number;
  parts?: Record<string, number>;
}

type Apart = [most: number, many: number];
type Step = [second: number, field: number, whole: number];

export interface Replay {
  steps: Step[];
  pictures: string[];
}

export interface Jumps {
  pictures: number;
  field: string[];
  whole: string[];
  hour?: { at: number; then: string; before: string; steps: string[] };
}

export interface Walked {
  usual: number;
  over2: number;
  over4: number;
  over8: number;
  of: number;
  top: string[];
}

export interface StormBench {
  still(o: StormShot, w?: number, h?: number): Promise<Still>;
  time(o: StormShot, w: number, h: number, frames?: number): Promise<Timed>;
  seams(o: StormShot, w: number, h: number): { first: Apart; last: Apart; after: Apart };
  jumps(
    o: StormShot,
    w?: number,
    h?: number,
    fps?: number,
    only?: readonly [from: number, to: number] | null,
    calm?: number,
  ): Promise<Replay | Jumps>;
  hear(o: StormShot, inside?: number, rate?: number): Promise<string>;
  walk(o: StormShot, w: number, h: number, metres?: number, pace?: number): Promise<Walked>;
  valley: {
    world: World;
    storm: Storm;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    renderer: THREE.WebGLRenderer;
    THREE: typeof THREE;
    frame(dt: number): void;
    look(o: StormShot, w: number, h: number): void;
  };
}

export type StormPage = typeof window & StormBench;

const ask = new URLSearchParams(location.search),
  quality = +(ask.get('quality') ?? 1);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
const scene = new THREE.Scene(),
  camera = new THREE.PerspectiveCamera(65, 1, 0.05, 12000);
const size = (w: number, h: number): void => {
  renderer.setPixelRatio(1);
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
};
size(innerWidth, innerHeight);
const world = await createWorld({ renderer, scene, camera, quality }),
  loaded = performance.now();
const storm = await createStorm({ renderer, scene, camera, world, quality });
const made = performance.now() - loaded;

const grey = new THREE.MeshStandardMaterial({ color: 0x77736c, roughness: 0.85 }),
  posts = new THREE.Group();
for (let i = 0; i < 5; i++) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05 + i * 0.05, 0.05 + i * 0.05, 2, 20), grey);
  m.castShadow = m.receiveShadow = true;
  posts.add(m);
}
const cabin = new THREE.Group(),
  dark = new THREE.MeshStandardMaterial({ color: 0x3b3a38, roughness: 0.7, side: THREE.DoubleSide });
for (const [w, h, x, y] of [
  [3.4, 0.95, 0, -0.52 - 0.95 / 2 + 0.02],
  [3.4, 0.8, 0, 0.55 + 0.4],
  [0.7, 2.4, -1.35, 0],
  [0.7, 2.4, 1.35, 0],
]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), dark);
  m.position.set(x, y, -0.9);
  cabin.add(m);
}
const giant = new THREE.Group(),
  hide = new THREE.MeshStandardMaterial({ color: 0x6d6458, roughness: 0.8 });
for (const [r, l, x, y, z, a, b] of [
  [1.05, 2.6, 0, 3.6, 0, 0, Math.PI / 2],
  [0.32, 2.4, 2.6, 5.0, 0, 0, -0.75],
  [0.34, 0.7, 3.6, 5.9, 0, 0, 1.4],
  [0.3, 2.8, -1.2, 1.5, 0.5, 0, 0.08],
  [0.3, 2.8, -1.0, 1.5, -0.5, 0, -0.12],
  [0.3, 2.8, 1.3, 1.5, 0.5, 0, -0.1],
  [0.3, 2.8, 1.1, 1.5, -0.5, 0, 0.14],
  [0.2, 3, -2.7, 3.2, 0, 0, 1.15],
]) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, l, 8, 20), hide);
  m.position.set(x, y, z);
  m.rotation.set(a, 0, b);
  m.castShadow = m.receiveShadow = true;
  giant.add(m);
}
scene.add(posts, cabin, giant);
const focus = new THREE.Vector3(),
  eye = new THREE.Vector3(),
  aim = new THREE.Vector3();

function look(o: StormShot, w: number, h: number): void {
  size(w, h);
  camera.fov = o.fov ?? 65;
  camera.updateProjectionMatrix();
  const [x, z] = o.at ?? [0, 0],
    y = world.ground.height(x, z) + (o.up ?? 1.7),
    a = o.heading ?? 0,
    p = o.pitch ?? 0.06;
  camera.position.set(x, y, z);
  camera.lookAt(aim.set(x + Math.sin(a) * Math.cos(p), y + Math.sin(p), z + Math.cos(a) * Math.cos(p)));
  camera.updateMatrixWorld();
  eye.copy(camera.position);
  posts.visible = !!o.posts;
  cabin.visible = !!o.cabin;
  cabin.position.copy(camera.position);
  cabin.quaternion.copy(camera.quaternion);
  if (o.posts)
    posts.children.forEach((m, i) => {
      const r = 4 * 2 ** i,
        b = a + [-0.22, 0.16, -0.08, 0.25, 0.02][i],
        px = x + Math.sin(b) * r,
        pz = z + Math.cos(b) * r;
      m.position.set(px, world.ground.height(px, pz) + 0.95, pz);
    });
  giant.visible = !!o.giant;
  if (o.giant) {
    const [r, off = 0] = o.giant,
      px = x + Math.sin(a) * r + Math.cos(a) * off,
      pz = z + Math.cos(a) * r - Math.sin(a) * off;
    giant.position.set(px, world.ground.height(px, pz), pz);
    giant.rotation.y = a + Math.PI;
  }
  focus.set(x + Math.sin(a) * 6, 0, z + Math.cos(a) * 6);
  focus.y = world.ground.height(focus.x, focus.z);
}
const frame = (dt: number): void => {
  storm.update(dt, eye);
  world.update(dt, camera, focus, radius);
};
let last: string | null = null,
  radius = 24;
const hour = async (o: StormShot): Promise<void> => {
  if (world.today !== (o.day ?? 0)) {
    storm.clear();
    last = null;
    world.clear();
    if (o.day) {
      await world.prepareDay(o.day);
      world.day(o.day);
    }
  }
  if (o.moves) await world.prepareDay(o.moves);
};
let thick = 0;
const moves = (o: StormShot, dt: number): void => {
  thick = storm.phase !== 'calm' && storm.at(eye.x, eye.z) > 0.85 ? thick + dt : 0;
  if (o.moves && thick > 3) world.day(o.moves);
};
(window as StormPage).still = async (o, w = 1280, h = 720) => {
  await hour(o);
  look(o, w, h);
  if (o.calm) {
    storm.clear();
    last = null;
    if (o.sown) {
      world.weather.fill(o.sown, ...(o.wind ?? [0.8, 0.6]));
      world.weather.drift(1);
    }
    storm.shelter = 0;
    for (let i = 0; i < 3; i++) frame(1 / 60);
    renderer.render(scene, camera);
    return {
      picture: renderer.domElement.toDataURL('image/jpeg', 0.95),
      phase: 'calm',
      eta: 0,
      at: 0,
      wind: [],
      sun: [],
      sky: [],
    };
  }
  const key = JSON.stringify([o.storm, o.at, o.shelter]);
  if (key !== last || storm.time > o.t! || storm.phase === 'calm') {
    storm.clear();
    storm.start(o.storm);
    last = key;
  }
  storm.shelter = o.shelter ?? 0;
  storm.room = o.room ? { x: eye.x, z: eye.z, heading: o.heading, ...o.room } : null;
  const until = (t: number): void => {
    while (storm.time < t - 1e-6 && storm.phase !== 'calm') {
      const dt = Math.min(1 / 30, t - storm.time);
      storm.update(dt, eye);
      if (o.moves) {
        moves(o, dt);
        world.update(dt, camera, focus, radius);
      }
    }
  };
  if (o.ease) {
    until(o.t! - o.ease);
    storm.ease(6);
  }
  if (o.flash) {
    const [ago, strong, ahead, right = 0] = o.flash,
      a = o.heading ?? 0;
    until(o.t! - ago);
    storm.flash(
      strong,
      eye.x + Math.sin(a) * ahead - Math.cos(a) * right,
      eye.z + Math.cos(a) * ahead + Math.sin(a) * right,
    );
  }
  until(o.t!);
  if (o.steps) for (const s of o.steps) world.step({ ...s, y: world.ground.height(s.x, s.z) });
  world.update(o.wait ?? 1 / 30, camera, focus, (radius = o.radius ?? 24));
  renderer.render(scene, camera);
  const f = (v: number): number => +v.toFixed(3);
  return {
    picture: renderer.domElement.toDataURL('image/jpeg', 0.93),
    phase: storm.phase,
    lull: f(storm.lull),
    eta: f(storm.eta),
    at: f(storm.at(eye.x, eye.z)),
    wind: storm.wind.toArray().map(f),
    sun: world.light.sunColor.value.toArray().map(f),
    sky: world.light.skyColor.value.toArray().map(f),
  };
};
(window as StormPage).time = async (o, w, h, frames = 120) => {
  await (window as StormPage).still(o, w, h);
  const gl = renderer.getContext(),
    dot = new Uint8Array(4),
    go = (n: number): void => {
      for (let i = 0; i < n; i++) {
        if (storm.phase !== 'calm') storm.update(0, eye);
        world.update(0, camera, focus, radius);
        renderer.render(scene, camera);
      }
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    };
  const measure = (): number => {
    go(20);
    const t = performance.now();
    go(frames);
    return (performance.now() - t) / frames;
  };
  const all = measure();
  storm.clear();
  const calm = measure();
  return { all, calm };
};
(window as StormPage).seams = (o, w, h) => {
  const gl = renderer.getContext(),
    read = (): Uint8Array => {
      world.update(0, camera, focus, radius);
      renderer.render(scene, camera);
      const a = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a);
      return a;
    };
  const apart = (a: Uint8Array, b: Uint8Array): Apart => {
    let most = 0,
      many = 0;
    for (let i = 0; i < a.length; i++) {
      const d = Math.abs(a[i] - b[i]);
      if (d > most) most = d;
      if (d > 2) many++;
    }
    return [most, many];
  };
  storm.clear();
  storm.shelter = 0;
  look(o, w, h);
  read();
  const calm = read();
  storm.start(o.storm);
  storm.update(1 / 60, eye);
  const first = read();
  while (storm.time < storm.end - 1 / 30) storm.update(1 / 60, eye);
  const last = read();
  while (storm.phase !== 'calm') storm.update(1 / 60, eye);
  const ended = read();
  storm.clear();
  const after = read();
  return { first: apart(calm, first), last: apart(ended, last), after: apart(calm, after) };
};
(window as StormPage).jumps = async (o, w = 640, h = 360, fps = 60, only = null, calm = 0) => {
  await hour(o);
  storm.clear();
  for (let i = 0; i < calm * 10; i++) storm.update(0.1, eye);
  storm.shelter = 0;
  look(o, w, h);
  storm.start({ ...o.storm, lightning: 0 });
  storm.shelter = o.shelter ?? 0;
  storm.room = o.room ? { x: eye.x, z: eye.z, heading: o.heading } : null;
  const gl = renderer.getContext(),
    a = new Uint8Array(w * h * 4),
    steps: Step[] = [],
    pictures: string[] = [],
    took: [ms: number, second: number][] = [];
  let before: Float32Array | null = null,
    turned: number | null = null;
  while (storm.phase !== 'calm') {
    const began = performance.now(),
      day = world.today;
    storm.update(1 / fps, eye);
    moves(o, 1 / fps);
    if (world.today !== day) turned = storm.time;
    if (only && storm.time > only[1]) break;
    if (only && storm.time < only[0]) continue;
    world.update(1 / fps, camera, focus, radius);
    renderer.render(scene, camera);
    if (only) pictures.push(renderer.domElement.toDataURL('image/jpeg', 0.9));
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, a);
    took.push([performance.now() - began, storm.time]);
    const fields = new Float32Array(144);
    for (let y = 0; y < h; y += 2)
      for (let x = 0; x < w; x += 2) {
        const i = (y * w + x) * 4;
        fields[(((y * 9) / h) | 0) * 16 + (((x * 16) / w) | 0)] +=
          (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / ((w * h) / 576);
      }
    if (before) {
      let most = 0,
        mean = 0;
      for (let i = 0; i < 144; i++) {
        const d = Math.abs(fields[i] - before[i]);
        most = Math.max(most, d);
        mean += (fields[i] - before[i]) / 144;
      }
      steps.push([+storm.time.toFixed(2), +most.toFixed(2), +mean.toFixed(2)]);
    }
    before = fields;
  }
  const top = (k: 1 | 2): string[] =>
    [...steps]
      .sort((p, q) => Math.abs(q[k]) - Math.abs(p[k]))
      .slice(0, 5)
      .map((s) => `${s[k]} at ${s[0]} s`);
  if (only) return { steps, pictures };
  const ms = (l: [ms: number, second: number][]): string => {
    const v = l.map((t) => t[0]).sort((p, q) => p - q);
    return v.length
      ? `middle ${v[v.length >> 1].toFixed(1)} ms, longest ${v
          .slice(-3)
          .reverse()
          .map((t) => t.toFixed(1))}`
      : 'none';
  };
  const near =
    turned === null
      ? null
      : {
          at: +turned.toFixed(2),
          then: ms(took.filter((t) => t[1] >= turned && t[1] < turned + 0.7)),
          before: ms(took.filter((t) => t[1] < turned && t[1] > turned - 2)),
          steps: steps
            .filter((s) => s[0] > turned - 0.02 && s[0] < turned + 5)
            .sort((p, q) => q[1] - p[1])
            .slice(0, 4)
            .map((s) => `${s[1]} at ${s[0]} s`),
        };
  return { pictures: steps.length, field: top(1), whole: top(2), ...(near ? { hour: near } : {}) };
};
(window as StormPage).hear = async (o, inside = 1e9, rate = 32000) => {
  storm.clear();
  storm.shelter = 0;
  look(o, 64, 36);
  const p = { warn: 60, hold: 40, ...o.storm },
    before = 2,
    secs = before + p.warn + p.hold + 12 + 4,
    ctx = new OfflineAudioContext(1, Math.ceil(secs * rate), rate),
    voice = storm.sound(ctx, ctx.destination),
    dt = 1 / 30;
  for (let t = dt; t < secs - dt; t += dt)
    void ctx.suspend(t).then(() => {
      if (t >= before && t - dt < before) storm.start(o.storm);
      storm.shelter = Math.min(1, Math.max(0, (t - before - inside) / 0.6));
      storm.update(dt, eye);
      void ctx.resume();
    });
  storm.update(0, eye);
  const bytes = new Uint8Array((await ctx.startRendering()).getChannelData(0).buffer);
  storm.clear();
  voice.dispose?.();
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
};
(window as StormPage).walk = async (o, w, h, metres = 4, pace = 0.025) => {
  await hour(o);
  storm.clear();
  storm.shelter = 0;
  const gl = renderer.getContext(),
    across = Math.ceil(w / 16),
    down = Math.ceil(h / 16),
    all: Float32Array[] = [],
    from = o.at!,
    a = o.heading ?? 0,
    n = Math.round(metres / pace);
  let last: Uint8Array | null = null;
  for (let i = 0; i <= n; i++) {
    const s = i * pace;
    look({ ...o, at: [from[0] + Math.sin(a) * s, from[1] + Math.cos(a) * s] }, w, h);
    radius = 24;
    storm.update(0, eye);
    world.update(0, camera, focus, 24);
    renderer.render(scene, camera);
    const now = new Uint8Array(w * h * 4);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, now);
    if (last) {
      const t = new Float32Array(across * down);
      for (let y = 0, k = 0; y < h; y++)
        for (let x = 0; x < w; x++, k += 4)
          t[(y >> 4) * across + (x >> 4)] +=
            (Math.abs(now[k] - last[k]) + Math.abs(now[k + 1] - last[k + 1]) + Math.abs(now[k + 2] - last[k + 2])) /
            768;
      all.push(t);
    }
    last = now;
  }
  const pops: [jump: number, picture: number, x: number, y: number][] = [];
  let usual = 0;
  for (let i = 1; i < all.length - 1; i++)
    for (let k = 0; k < all[i].length; k++) {
      usual += all[i][k];
      const b = Math.max(all[i - 1][k], all[i + 1][k]);
      pops.push([all[i][k] - b, i, (k % across) * 16, h - 16 - Math.floor(k / across) * 16]);
    }
  const jumps = pops.filter((p) => p[0] > 0).sort((p, q) => q[0] - p[0]);
  return {
    usual: +(usual / pops.length).toFixed(2),
    over2: jumps.filter((p) => p[0] > 2).length,
    over4: jumps.filter((p) => p[0] > 4).length,
    over8: jumps.filter((p) => p[0] > 8).length,
    of: pops.length,
    top: jumps.slice(0, 6).map((p) => `${p[0].toFixed(1)} at picture ${p[1] + 1}, ${p[2]} ${p[3]}`),
  };
};
(window as StormPage).valley = { world, storm, scene, camera, renderer, THREE, frame, look };
window.ready = `the storm was made in ${(made / 1000).toFixed(2)} s`;

if (!navigator.webdriver) {
  const keys = new Set<string>(),
    place = world.ground.starts[0];
  let yaw = 0,
    pitch = 0.05,
    from = 1.8,
    audio: AudioContext | null = null;
  camera.position.set(place.x, 0, place.z);
  posts.visible = cabin.visible = giant.visible = false;
  addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'Space') {
      from = yaw + Math.PI;
      storm.start({ from, warn: +(ask.get('warn') ?? 60), hold: +(ask.get('hold') ?? 40) });
    }
    if (e.code === 'KeyH') storm.shelter = storm.shelter ? 0 : 1;
    if (e.code === 'KeyM') {
      if (!audio) {
        audio = new AudioContext();
        storm.sound(audio, audio.destination);
      } else void (audio.state === 'running' ? audio.suspend() : audio.resume());
    }
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('resize', () => size(innerWidth, innerHeight));
  addEventListener('pointermove', (e) => {
    if (e.buttons) {
      yaw -= e.movementX * 0.003;
      pitch -= e.movementY * 0.003;
    }
  });
  let before = performance.now();
  renderer.setAnimationLoop((t) => {
    const dt = Math.min(0.05, (t - before) / 1000);
    before = t;
    const v = (keys.has('ShiftLeft') ? 12 : 3) * dt,
      f = (keys.has('KeyW') ? v : 0) - (keys.has('KeyS') ? v : 0),
      s = (keys.has('KeyD') ? v : 0) - (keys.has('KeyA') ? v : 0);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.position.x += -Math.sin(yaw) * f + Math.cos(yaw) * s;
    camera.position.z += -Math.cos(yaw) * f - Math.sin(yaw) * s;
    camera.position.y = world.ground.height(camera.position.x, camera.position.z) + 1.7;
    camera.updateMatrixWorld();
    eye.copy(camera.position);
    focus.set(eye.x, eye.y - 1.7, eye.z);
    frame(dt);
    renderer.render(scene, camera);
  });
}
