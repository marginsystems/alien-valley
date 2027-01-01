import * as T from 'three';
import { createWorld } from '../../src/world/index.ts';
import { createStorm } from '../../src/storm/index.ts';
import { createPod } from '../../src/pod/index.ts';
import { createRides } from '../../src/ride/index.ts';
import { S } from '../../src/ride/drive.ts';
import type { Ride, RideLook, Rides, RideWant } from '../../src/ride/types.ts';
import type { Pod } from '../../src/pod/types.ts';
import type { Storm, StormStart } from '../../src/storm/types.ts';
import type { Quality, World } from '../../src/world/types.ts';

interface Spot {
  stone?: number;
  steep?: number;
}
interface RideCamera extends RideLook {
  fov?: number;
  look?: number[];
  az?: number;
  dist?: number;
  eye?: number;
  high?: number;
}
type Leg = [seconds: number, want: RideWant];
interface Scenery {
  cam: RideCamera;
  day?: number;
  start?: number;
  at?: number[];
  heading?: number;
  find?: Spot;
  lamps?: boolean;
  person?: number[];
  turn?: number;
  pod?: number[];
  podTurn?: number;
  storm?: StormStart & { t?: number };
  reach?: number;
  fps?: number;
  wide?: number;
  tall?: number;
}
export interface RideShot extends Scenery {
  drive?: Leg[];
}
interface Drawn {
  calls: number;
  triangles: number;
}
interface RideStill extends Drawn {
  picture: string;
  v: number;
  at: number[];
  lean: number[];
  took: number;
}
interface RideFilm {
  pictures: string[];
  said: number[][];
}
interface RideCost {
  calls: Record<string, number>;
  middle: number;
  high: number;
  most: number;
  faces: Record<string, Record<string, unknown>>;
}
interface RideBench {
  T: typeof T;
  world: World;
  storm: Storm | null;
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  renderer: T.WebGLRenderer;
  rides: Rides;
  ride: Ride;
  look(cam: RideCamera, dt?: number): void;
  draw(dt: number, reach?: number): Drawn;
  set(o: RideShot): Promise<void>;
  readonly pod: Pod | null;
}
export interface RideWindow {
  still: (o: RideShot, w?: number, h?: number) => Promise<RideStill>;
  cost: (seconds?: number) => RideCost;
  hear: (inside?: boolean) => Promise<{ peak: number; db: string }>;
  valley: RideBench;
}
export interface RideFilms {
  film: (o: RideShot, w?: number, h?: number, fps?: number) => Promise<RideFilm>;
}

const ask = new URLSearchParams(location.search),
  quality = +(ask.get('quality') ?? 1) as Quality,
  at = '/ride/';
const renderer = new T.WebGLRenderer({
  antialias: true,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: true,
});
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(64, 1, 0.05, 12000),
  size = (w: number, h: number) => {
    renderer.setPixelRatio(1);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
size(innerWidth, innerHeight);
const world = await createWorld({ renderer, scene, camera, quality }),
  began = performance.now(),
  rides = await createRides({ renderer, scene, world, quality, at }),
  took = performance.now() - began;
const storm = ask.has('storm') ? await createStorm({ renderer, scene, camera, world, quality }) : null,
  home = world.ground.starts[0];
const ride = rides.add({ ...home }),
  focus = new T.Vector3(),
  V = new T.Vector3();
let pod: Pod | null = null;

const person = new T.Group(),
  cloth = new T.MeshStandardMaterial({ color: 0x9a8f7c, roughness: 0.8 });
for (const [r, l, x, y] of [
  [0.17, 0.5, 0, 1.17],
  [0.085, 0.72, 0.1, 0.45],
  [0.085, 0.72, -0.1, 0.45],
  [0.06, 0.5, 0.26, 1.12],
  [0.06, 0.5, -0.26, 1.12],
]) {
  const m = new T.Mesh(new T.CapsuleGeometry(r, l, 6, 14), cloth);
  m.position.set(x, y, 0);
  person.add(m);
}
{
  const m = new T.Mesh(new T.SphereGeometry(0.13, 20, 14), cloth);
  m.position.y = 1.67;
  person.add(m);
}
person.traverse((o) => {
  o.castShadow = o.receiveShadow = true;
});
scene.add(person);
const put = (o: T.Object3D, x: number, z: number, heading = 0) => {
  o.position.set(x, world.ground.height(x, z), z);
  o.rotation.y = heading;
};

function find({ stone, steep }: Spot, n = 0): number[] {
  const g = world.ground,
    all: number[][] = [];
  for (let x = -44; x <= 44; x += stone ? 0.4 : 2)
    for (let z = -44; z <= 44; z += stone ? 0.4 : 2) {
      if (stone) {
        const h = g.stone(x, z);
        if (Math.abs(h - stone) > 0.05) continue;
        let r = 0;
        for (const [a, b] of [
          [0.7, 0],
          [-0.7, 0],
          [0, 0.7],
          [0, -0.7],
        ])
          r = Math.max(r, g.stone(x + a, z + b));
        if (r > stone + 0.1) continue;
        const yaw = home.heading + x,
          c = Math.cos(yaw),
          s = Math.sin(yaw),
          px = x - (2.41 * c + 4.27 * s),
          pz = z - (-2.41 * s + 4.27 * c);
        let rest = 0;
        for (const [p, q] of [
          [-2.41, 4.27],
          [2.41, -4.27],
          [-2.41, -4.27],
          [1.44, 1.47],
          [-1.44, 1.47],
          [0, 4.27],
          [0, 0],
        ])
          rest = Math.max(rest, g.stone(px + p * c + q * s, pz - p * s + q * c));
        all.push([rest, px, pz, yaw]);
      } else {
        const dx = (g.height(x + 4, z) - g.height(x - 4, z)) / 8,
          dz = (g.height(x, z + 4) - g.height(x, z - 4)) / 8,
          s = Math.hypot(dx, dz);
        let rest = 0;
        for (let k = 0; k < 8; k++) rest = Math.max(rest, g.stone(x + Math.sin(k) * 4, z + Math.cos(k) * 4));
        all.push([Math.abs(s - steep!) * 6 + rest, x, z, Math.atan2(dx, dz)]);
      }
    }
  all.sort((a, b) => a[0] - b[0]);
  return all[n].slice(1);
}
const tick = (dt: number, want: RideWant) => {
  world.uniforms.uNow.value += dt;
  ride.update(dt, want);
};
async function hour(n: number): Promise<void> {
  if (world.today !== n) {
    world.clear();
    if (n) {
      await world.prepareDay(n);
      if (!world.day(n)) throw new Error(`hour ${n} is not here`);
    }
  }
}
async function set(o: Omit<RideShot, 'cam'>): Promise<void> {
  storm?.clear();
  await hour(o.day ?? 0);
  const b = world.ground.starts[o.start ?? 0],
    x = o.at?.[0] ?? b.x,
    z = o.at?.[1] ?? b.z,
    a = o.heading ?? b.heading;
  rides.clear();
  ride.drive.place(x, z, a);
  ride.trail.lift();
  ride.leave();
  ride.update(0, null);
  if (o.find) {
    const [px, pz, h] = find(o.find, o.start ?? 0);
    ride.drive.place(px, pz, h);
    ride.update(0, null);
  }
  const total = (o.drive ?? []).reduce((s, [t]) => s + t, 0);
  world.uniforms.uNow.value -= total;
  for (const [t, want] of o.drive ?? []) for (let i = 0; i < t * 60; i++) tick(1 / 60, want);
  if (o.lamps) for (let i = 0; i < 60; i++) (ride.update(0, null), (ride.shine = 1));
  const c = Math.cos(ride.yaw),
    n = Math.sin(ride.yaw),
    to = ([p, q]: number[]): [number, number] => [ride.pos.x + p * c + q * n, ride.pos.z - p * n + q * c];
  person.visible = !!o.person;
  if (o.person) put(person, ...to(o.person), ride.yaw + (o.turn ?? 0));
  pod?.dispose();
  pod = null;
  if (o.pod) {
    const [px, pz] = to(o.pod);
    pod = await createPod({
      renderer,
      scene,
      world,
      place: { x: px, z: pz, heading: ride.yaw + (o.podTurn ?? Math.PI / 2) },
      quality,
    });
  }
  if (storm && o.storm) {
    storm.start({ from: ride.yaw + 2.4, warn: 40, hold: 30, seed: 5, ...o.storm });
    const t = o.storm.t ?? 60;
    while (storm.time < t) storm.update(1 / 30, ride.pos);
  }
}
function look(cam: RideCamera, dt = 0): void {
  camera.fov = cam.fov ?? 64;
  camera.updateProjectionMatrix();
  if (cam.chase || cam.seat != null) {
    ride.view(camera, dt, { yaw: 0, pitch: 0, ...cam });
    return;
  }
  ride.leave();
  const [lx, ly, lz] = cam.look ?? [0, 1.8, 0],
    c = Math.cos(ride.yaw),
    n = Math.sin(ride.yaw),
    a = ride.yaw + (cam.az ?? 0.7),
    d = cam.dist ?? 12;
  V.set(ride.pos.x + lx * c + lz * n, ride.pos.y + ly, ride.pos.z - lx * n + lz * c);
  const x = V.x + Math.sin(a) * d,
    z = V.z + Math.cos(a) * d;
  camera.position.set(
    x,
    Math.max(
      world.ground.height(x, z) + 0.3,
      cam.eye != null ? world.ground.height(x, z) + cam.eye : V.y + (cam.high ?? 0),
    ),
    z,
  );
  camera.lookAt(V);
  camera.updateMatrixWorld();
}
const draw = (dt: number, reach = 7.5): Drawn => {
  focus.copy(ride.pos);
  world.update(dt, camera, focus, reach);
  pod?.update(dt, { eye: camera.position, storm: 0 });
  renderer.info.reset();
  renderer.info.autoReset = false;
  renderer.render(scene, camera);
  const i = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
  renderer.info.autoReset = true;
  return i;
};
(window as typeof window & RideWindow).still = async (o, w = 960, h = 540) => {
  size(w, h);
  await set(o);
  look(o.cam);
  if (o.cam.chase) for (let i = 0; i < 90; i++) look(o.cam, 1 / 60);
  ride.update(0, null);
  if (o.lamps) {
    ride.shine = 1;
    ride.lit = true;
    ride.update(0, { brake: true, lamps: true });
    ride.shine = 1;
  }
  draw(1 / 60, o.reach);
  ride.update(0, o.lamps ? { brake: true, lamps: true } : null);
  const info = draw(1 / 60, o.reach);
  return {
    picture: renderer.domElement.toDataURL('image/jpeg', 0.92),
    ...info,
    v: +ride.speed.toFixed(2),
    at: [ride.pos.x, ride.pos.z, ride.yaw].map((v) => +v.toFixed(2)),
    lean: [ride.drive.seen[S.pitch], ride.drive.seen[S.roll]].map((v) => +(v * 57.3).toFixed(1)),
    took: Math.round(took),
  };
};
(window as unknown as RideFilms).film = async (o, w = 480, h = 270, fps = 6) => {
  size(w, h);
  const { drive, ...rest } = o;
  await set(rest);
  const out: string[] = [],
    said: number[][] = [];
  let t = 0,
    next = 0;
  for (const [seconds, want] of drive!)
    for (let i = 0; i < seconds * 60; i++) {
      ride.update(1 / 60, want);
      if (o.storm) storm?.update(1 / 60, ride.pos);
      world.uniforms.uNow.value += 1 / 60;
      look(o.cam, 1 / 60);
      t += 1 / 60;
      if (t >= next) {
        next += 1 / fps;
        world.uniforms.uNow.value -= 1 / 60;
        const keep = world.uniforms.uNow.value;
        focus.copy(ride.pos);
        world.update(0, camera, focus, 7.5);
        world.uniforms.uNow.value = keep;
        renderer.render(scene, camera);
        world.uniforms.uNow.value += 1 / 60;
        out.push(renderer.domElement.toDataURL('image/jpeg', 0.85));
        said.push([
          +t.toFixed(2),
          +ride.speed.toFixed(1),
          +(ride.drive.seen[S.pitch] * 57.3).toFixed(1),
          +(ride.drive.seen[S.roll] * 57.3).toFixed(1),
        ]);
      }
    }
  const wide = o.wide ?? 5,
    tall = o.tall ?? 5,
    sheets: string[] = [];
  for (let i = 0; i < out.length; i += wide * tall) {
    const c = document.createElement('canvas'),
      some = out.slice(i, i + wide * tall);
    c.width = w * wide;
    c.height = h * Math.ceil(some.length / wide);
    const x = c.getContext('2d')!;
    for (const [k, p] of some.entries()) {
      const m = new Image();
      m.src = p;
      await m.decode();
      x.drawImage(m, (k % wide) * w, Math.floor(k / wide) * h);
    }
    sheets.push(c.toDataURL('image/jpeg', 0.88));
  }
  return { pictures: sheets, said };
};
(window as typeof window & RideWindow).cost = (seconds = 6) => {
  ride.drive.place(home.x, home.z, home.heading);
  const all: number[] = [];
  for (let i = 0; i < seconds * 60; i++) {
    const t = performance.now();
    ride.update(1 / 60, { drive: 1, steer: Math.sin(i / 40) });
    all.push(performance.now() - t);
  }
  all.sort((a, b) => a - b);
  person.visible = false;
  look({ az: 0.75, dist: 11, eye: 1.7 });
  const calls: Record<string, number> = {};
  ride.group.removeFromParent();
  calls.none = draw(1 / 60).calls;
  scene.add(ride.group);
  calls.one = draw(1 / 60).calls;
  const two = rides.add({ x: home.x + 9, z: home.z - 7, heading: 1 });
  two.update(1 / 60, null);
  calls.two = draw(1 / 60).calls;
  two.remove();
  look({ seat: 0 });
  calls.seat = draw(1 / 60).calls;
  ride.leave();
  return {
    calls,
    middle: +all[all.length >> 1].toFixed(3),
    high: +all[Math.floor(all.length * 0.98)].toFixed(3),
    most: +all.at(-1)!.toFixed(3),
    faces: Object.fromEntries(
      (['near', 'far', 'shade', 'panes', 'room'] as const).map((k) => [k, rides.model[k].userData]),
    ),
  };
};
(window as typeof window & RideWindow).hear = async (inside = false) => {
  const seconds = 16,
    rate = 32000,
    ctx = new OfflineAudioContext(1, seconds * rate, rate);
  ride.drive.place(home.x, home.z, home.heading);
  ride.update(0, null);
  ctx.listener.positionX?.setValueAtTime(ride.pos.x + 6, 0);
  ctx.listener.positionZ?.setValueAtTime(ride.pos.z, 0);
  ride.sound(ctx, ctx.destination);
  await new Promise<void>((r) => setTimeout(r, 1500));
  const step = 0.05;
  for (let t = step; t < seconds - step; t += step)
    void ctx.suspend(t).then(() => {
      ride.inside = inside ? 0 : null;
      ride.update(
        step,
        t < 2 ? { drive: 0 } : t < 9 ? { drive: 1, steer: Math.sin(t) } : t < 12 ? { brake: true } : { drive: -1 },
      );
      ctx.listener.positionX?.setValueAtTime(ride.pos.x + 6, ctx.currentTime);
      ctx.listener.positionZ?.setValueAtTime(ride.pos.z, ctx.currentTime);
      void ctx.resume();
    });
  const d = (await ctx.startRendering()).getChannelData(0),
    out: number[] = [];
  let peak = 0;
  for (let i = 0; i < d.length; i += rate / 2) {
    let s = 0;
    for (let k = i; k < i + rate / 2; k++) {
      s += d[k] * d[k];
      peak = Math.max(peak, Math.abs(d[k]));
    }
    out.push(Math.round(10 * Math.log10(s / (rate / 2) + 1e-9)));
  }
  ride.inside = null;
  ride.voice!.dispose();
  ride.voice = null;
  return { peak: +peak.toFixed(2), db: out.join(' ') };
};
(window as typeof window & RideWindow).valley = {
  T,
  world,
  storm,
  scene,
  camera,
  renderer,
  rides,
  ride,
  look,
  draw,
  set,
  get pod() {
    return pod;
  },
};
window.ready = `crawler here in ${Math.round(took)} ms`;

if (!navigator.webdriver) {
  const keys = new Set<string>();
  let yaw = 0,
    pitch = 0,
    chase = true,
    lit = false,
    before = performance.now();
  person.visible = false;
  addEventListener('resize', () => size(innerWidth, innerHeight));
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('pointermove', (e) => {
    if (e.buttons) {
      yaw -= e.movementX * 0.004;
      pitch -= e.movementY * 0.004;
    }
  });
  addEventListener('keydown', (e) => {
    if (!e.repeat) {
      if (e.code === 'KeyV') chase = !chase;
      if (e.code === 'KeyL') lit = !lit;
    }
    keys.add(e.code);
  });
  const k = (c: string) => (keys.has(c) ? 1 : 0);
  renderer.setAnimationLoop((t) => {
    const dt = Math.min(0.1, (t - before) / 1000);
    before = t;
    ride.update(dt, {
      drive: k('KeyW') - k('KeyS'),
      steer: k('KeyA') - k('KeyD'),
      boost: !!k('ShiftLeft'),
      brake: !!k('Space'),
      lamps: lit,
    });
    storm?.update(dt, camera.position);
    ride.view(camera, dt, { seat: 0, yaw, pitch, chase });
    draw(dt);
  });
}
