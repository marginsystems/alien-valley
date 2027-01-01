import * as T from 'three';
import { createWorld } from '../../src/world/index.ts';
import { createPod } from '../../src/pod/index.ts';
import { createStorm } from '../../src/storm/index.ts';
import { createTool } from '../../src/tool/index.ts';
import { VIEWS, type View } from './views.ts';
import type { Triple } from '../../src/pod/shape.ts';
import type { BoardView } from '../../src/pod/types.ts';
import type { Storm } from '../../src/storm/types.ts';
import type { ToolMove } from '../../src/tool/types.ts';

interface RunOptions {
  storm?: number;
  state?: ToolMove;
  dt?: number;
}

interface Cost {
  none: number;
  pod: number;
  both: number;
  calls: number[];
}

type Bench = typeof bench;

export type BenchWindow = typeof window & { bench: Bench };

const ask = new URLSearchParams(location.search),
  quality = +(ask.get('quality') ?? 1);
const renderer = new T.WebGLRenderer({
  antialias: true,
  preserveDrawingBuffer: true,
  powerPreference: 'high-performance',
});
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.setPixelRatio(1);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(65, 1, 0.05, 12000),
  V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
const size = (w: number, h: number) => {
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
};
size(innerWidth, innerHeight);
camera.rotation.order = 'YXZ';
const world = await createWorld({ renderer, scene, camera, quality }),
  { ground } = world,
  start = ground.starts[+(ask.get('start') ?? 0)];
const sun = world.sun.direction,
  place = { x: start.x, z: start.z, heading: +(ask.get('heading') ?? Math.atan2(sun.x, sun.z) + 0.6) };
const t0 = performance.now(),
  pod = await createPod({ renderer, scene, world, place, quality }),
  t1 = performance.now(),
  tool = await createTool({ renderer, scene, camera, world, quality }),
  t2 = performance.now();
const made = { pod: Math.round(t1 - t0), tool: Math.round(t2 - t1) };
const picture = document.createElement('canvas');
picture.width = 320;
picture.height = 300;
{
  const g = picture.getContext('2d')!,
    k = g.createLinearGradient(0, 0, 0, 300);
  k.addColorStop(0, '#a9b9c4');
  k.addColorStop(0.6, '#d6b996');
  k.addColorStop(1, '#8a5a38');
  g.fillStyle = k;
  g.fillRect(0, 0, 320, 300);
  g.fillStyle = '#4b3527';
  g.beginPath();
  g.ellipse(160, 150, 90, 42, 0, 0, 7);
  g.fill();
  for (const x of [95, 130, 190, 225]) g.fillRect(x, 160, 13, 90);
}
const kinds: [string, number, number][] = [
  ['Dusk strider', 2, 1.7],
  ['Ridge grazer', 4, 1.3],
  ['Pale runner', 4, 0.9],
  ['Sand skink', 6, 0.4],
  ['Reed strand', 8, 1.9],
  ['Shield crab', 8, 0.7],
  ['Long giant', 4, 6.4],
  ['Hexer', 6, 1.4],
];
const facts: BoardView = {
  species: kinds.map(([name, legs, height], i) => ({
    name,
    legs,
    height,
    found: i < 3,
    carried: i === 3,
    picture: i < 3 ? picture : null,
  })),
  stored: 2,
  carried: 1,
  eta: 47,
  from: 2.2,
  phase: 'coming',
};
const out = ([x, y, z]: Triple, soil?: boolean) => {
  const p = pod.group.localToWorld(V(x, soil ? 0 : y, z));
  if (soil) p.y = ground.height(p.x, p.z) + y;
  return p;
};
let door = 0,
  gale: Storm | null = null,
  blown = false;
const thick = () => (gale && blown ? gale.at(place.x, place.z) : 0);
async function weather(secs: number) {
  if (!gale) {
    gale = await createStorm({ renderer, scene, camera, world, quality });
    gale.room = { ...place, width: 3.4, depth: 3.1 };
  }
  if (blown) for (let i = 0; i < 4000 && gale!.phase !== 'calm'; i++) gale.update(0.1, camera.position);
  blown = secs > 0;
  if (blown) gale.start({ from: place.heading + Math.PI + 0.3, warn: 4, hold: 60, strength: 1, seed: 5 });
}
function run(secs: number, { storm = 0, state = {}, dt = 1 / 60 }: RunOptions = {}) {
  for (let t = 0; t < secs - 1e-6; t += dt) {
    if (blown) {
      gale!.shelter = pod.inside(camera.position) * (1 - pod.open);
      gale!.update(dt, camera.position);
      storm = thick();
    }
    pod.update(dt, { eye: camera.position, storm });
    tool.update(dt, { storm, ...state });
  }
}
async function shoot(
  {
    real = 0,
    from,
    to,
    soil = false,
    fov = 65,
    open = 0,
    storm = 0,
    hand = null,
    show = null,
    wait = 0.5,
    radius = 8,
    focus = null,
    crop = null,
    about = null,
    nod = -0.05,
    size: own = null,
  }: View,
  w = 1280,
  h = 720,
) {
  if (own) [w, h] = own;
  camera.clearViewOffset();
  size(w, h);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.position.copy(out(from, soil));
  if (about === null) camera.lookAt(out(to));
  else {
    const a = Math.atan2(sun.x, sun.z) + (about * Math.PI) / 180;
    camera.lookAt(camera.position.clone().add(V(Math.sin(a), nod, Math.cos(a))));
  }
  camera.updateMatrixWorld();
  if (real || blown) await weather(real);
  if (open !== door) {
    pod.door(open > 0.5);
    if (open > 0 && open < 1) {
      pod.door(true);
      while (pod.open < open) run(1 / 60);
    } else run(3);
    door = open;
  }
  pod.board(facts);
  tool.group.visible = !!hand;
  tool.show(show ?? { mode: 'idle' });
  run(real ? real - (open !== door ? 3 : 0) : wait + (hand ? 1.2 : 0), { storm, state: hand ?? {} });
  if (crop) camera.setViewOffset(w / crop[2], h / crop[2], (w / crop[2]) * crop[0], (h / crop[2]) * crop[1], w, h);
  world.update(1 / 60, camera, focus ? out(focus) : pod.group.position.clone().setY(pod.group.position.y + 1), radius);
  renderer.info.autoReset = false;
  renderer.info.reset();
  renderer.render(scene, camera);
  return { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
}
async function time(view: View, w: number, h: number, frames = 200) {
  await shoot(view, w, h);
  const gl = renderer.getContext(),
    dot = new Uint8Array(4),
    focus = pod.group.position.clone().setY(pod.group.position.y + 1);
  const go = (n: number, on: boolean, hand: boolean) => {
    pod.group.visible = on;
    tool.group.visible = hand && !!view.hand;
    for (let i = 0; i < n; i++) {
      if (on) pod.update(1 / 60, { eye: camera.position, storm: view.storm ?? 0 });
      if (hand) tool.update(1 / 60, view.hand ?? {});
      world.update(1 / 60, camera, focus, view.radius ?? 8);
      renderer.render(scene, camera);
    }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
  };
  const ms = (on: boolean, hand: boolean) => {
    go(20, on, hand);
    const t = performance.now();
    go(frames, on, hand);
    return (performance.now() - t) / frames;
  };
  const calls = (on: boolean, hand: boolean) => {
    renderer.info.autoReset = false;
    renderer.info.reset();
    go(1, on, hand);
    return renderer.info.render.calls;
  };
  const r = {} as Cost;
  for (let k = 0; k < 3; k++)
    for (const [name, a, b] of [
      ['none', false, false],
      ['pod', true, false],
      ['both', true, true],
    ] as const)
      r[name] = Math.min(r[name] ?? 1e9, ms(a, b));
  r.calls = [calls(false, false), calls(true, false), calls(true, true)];
  pod.group.visible = true;
  return r;
}
const bench = { shoot, time, VIEWS, pod, tool, world, scene, camera, renderer, made, run, facts, out };
(window as BenchWindow).bench = bench;
window.ready = true;
if (!navigator.webdriver) {
  const keys = new Set<string>(),
    p = out([0, 0, 6]);
  let yaw = pod.group.rotation.y + Math.PI,
    pitch = 0,
    raise = 0;
  const turn = { x: 0, y: 0 };
  let last = performance.now(),
    feet: number | null = null,
    on = false,
    storm = 0;
  addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (e.code === 'KeyE') pod.door((on = !on));
    if (e.code === 'KeyT') storm = storm ? 0 : 1;
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('resize', () => size(innerWidth, innerHeight));
  addEventListener('pointermove', (e) => {
    if (e.buttons) {
      yaw -= e.movementX * 0.003;
      pitch -= e.movementY * 0.003;
      turn.x -= e.movementX * 0.003 * 60;
      turn.y -= e.movementY * 0.003 * 60;
    }
  });
  pod.board(facts);
  renderer.setAnimationLoop((t) => {
    const dt = Math.min(0.05, (t - last) / 1000),
      k = (n: string) => (keys.has(n) ? 1 : 0);
    last = t;
    const v = keys.has('ShiftLeft') ? 6 : 2,
      f = k('KeyW') - k('KeyS'),
      s = k('KeyA') - k('KeyD');
    p.x += (Math.sin(yaw) * f + Math.cos(yaw) * s) * v * dt;
    p.z += (Math.cos(yaw) * f - Math.sin(yaw) * s) * v * dt;
    const h = pod.walk(p, 0.3) ?? ground.height(p.x, p.z);
    feet = feet === null ? h : feet + (h - feet) * (1 - Math.exp(-dt * 14));
    p.y = feet;
    camera.position.set(p.x, feet + 1.7, p.z);
    camera.rotation.set(pitch, yaw + Math.PI, 0);
    raise += (k('KeyR') - raise) * (1 - Math.exp(-dt * 8));
    pod.update(dt, { eye: camera.position, storm });
    tool.show({ mode: k('KeyR') ? 'scan' : 'idle', name: 'Ridge grazer', share: (t / 6000) % 1, far: 7.4 });
    tool.update(dt, { speed: f || s ? v : 0, turn, raise, storm: storm * (1 - pod.inside(camera.position)) });
    turn.x *= 0.8;
    turn.y *= 0.8;
    world.update(dt, camera, p, 9);
    renderer.render(scene, camera);
  });
}
