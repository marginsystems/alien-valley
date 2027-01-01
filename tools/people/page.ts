import * as T from 'three';
import { createWorld } from '../../src/world/index.ts';
import { createPeople } from '../../src/people/index.ts';
import type { Creature as Animal } from '../../src/animal/creature.ts';
import { Player } from '../../src/game/player.ts';
import type { Move } from '../../src/game/types.ts';
import type { Chair, Explorer, ExplorerState, Look, People } from '../../src/people/types.ts';
import type { Pod } from '../../src/pod/types.ts';
import type { Ground, Start, World } from '../../src/world/types.ts';
import { PATHS, type PathRow } from './paths.ts';
import type { Cam, Role, View } from './views.ts';

export interface Bench {
  shoot(view: View): Promise<{ picture: string; calls: number; triangles: number }>;
  cast_(list: Role[]): Promise<void>;
  run(secs: number, dt?: number): void;
  draw(a: Actor, radius?: number): void;
  eyeAt(a: Actor, cam: Cam): void;
  hour(n: number): Promise<void>;
  addPod(): Promise<Pod>;
  addAnimal(seed?: number, x?: number, z?: number): Promise<Animal>;
  cost(n: number, path: string, far: number): Promise<{ ms: number; n: number }>;
  made: number;
  people: People;
  world: World;
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  renderer: T.WebGLRenderer;
  start: Start;
  ground: Ground;
  readonly cast: Actor[];
  engine: string;
}

const ask = new URLSearchParams(location.search),
  quality = +(ask.get('quality') ?? 1),
  V = (x: number, y: number, z: number) => new T.Vector3(x, y, z);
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
  camera = new T.PerspectiveCamera(50, 1, 0.05, 12000),
  size = (w: number, h: number) => {
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
size(innerWidth, innerHeight);
const world = await createWorld({ renderer, scene, camera, quality }),
  { ground } = world,
  start = ground.starts[+(ask.get('start') ?? 0)],
  t0 = performance.now(),
  people = await createPeople({ renderer, scene, camera, world, quality, recorded: !ask.has('plain') }),
  made = Math.round(performance.now() - t0);
const LOOKS: Look[] = [
  { suit: '#a8a190', trim: '#9e4c22', visor: '#c9a24a', patch: 0 },
  { suit: '#8e9a9c', trim: '#c9b23a', visor: '#7fa6b8', patch: 1 },
  { suit: '#7d8568', trim: '#d8d2c0', visor: '#b8884a', patch: 2 },
  { suit: '#a5583a', trim: '#2f3236', visor: '#a7b0b4', patch: 3 },
  { suit: '#4f5964', trim: '#c4692c', visor: '#c2a05c', patch: 5 },
  { suit: '#b9a36b', trim: '#5a2f28', visor: '#8fa89a', patch: 6 },
];
class Actor {
  declare p: Player;
  declare home: T.Vector3;
  declare one: Explorer;
  declare path: PathRow[];
  declare i: number;
  declare t: number;
  declare y: number;
  declare seat: null;
  declare input: ExplorerState;
  constructor({ path = 'stand', x = start.x, z = start.z, heading = 0, look = 0 }: Role) {
    this.p = new Player(ground, { x, z, heading });
    this.home = this.p.pos.clone();
    this.one = people.add({ name: path as string, look: LOOKS[look % LOOKS.length] });
    this.path = typeof path === 'string' ? PATHS[path] : path;
    this.i = 0;
    this.t = 0;
    this.y = this.p.pos.y;
    this.seat = null;
  }
  step(dt: number) {
    let row = this.path[Math.min(this.i, this.path.length - 1)];
    this.t += dt;
    if (this.t > row[0] && this.i < this.path.length) {
      this.i++;
      this.t = 0;
      row = this.path[Math.min(this.i, this.path.length - 1)];
    }
    const [, want, { turn = 0, pitch, scan = false, seat = null } = {}] = row,
      p = this.p;
    p.yaw += turn * dt;
    if (pitch !== undefined) p.pitch += (pitch - p.pitch) * (1 - Math.exp(-dt * 6));
    p.update(dt, { x: 0, z: 0, ...want } as Move);
    this.y = p.air ? p.pos.y : this.y + (p.pos.y - this.y) * (1 - Math.exp(-dt * 22));
    this.input = {
      x: p.pos.x,
      y: this.y,
      z: p.pos.z,
      yaw: p.yaw,
      pitch: p.pitch,
      vx: p.vel.x,
      vz: p.vel.z,
      crouch: p.crouch,
      air: p.air,
      scan,
      seat: (seat && {
        eye: V(p.pos.x, p.pos.y + seat, p.pos.z),
        turn: new T.Quaternion().setFromAxisAngle(V(0, 1, 0), p.yaw),
      }) as Chair | null,
    };
    this.one.update(dt, this.input);
  }
}
let cast: Actor[] = [],
  pod: Pod | null = null,
  animal: Animal | null = null;
const clear = async () => {
  for (const a of cast) a.one.remove();
  cast = [];
  while (people.all.size) await new Promise(requestAnimationFrame);
};
const eyeAt = (a: Actor, { round = 0, far = 2.6, high = 1.1, aim = 1, fov = 40, fixed = null, side = 0 }: Cam) => {
  const p = fixed ? a.home : a.p.pos,
    b = (fixed ? 0 : a.p.yaw) + (round * Math.PI) / 180,
    x = p.x + Math.sin(b) * far,
    z = p.z + Math.cos(b) * far;
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.position.set(x, Math.max(p.y + high, ground.height(x, z) + 0.25), z);
  camera.lookAt(p.x + Math.cos(b) * side, p.y + aim, p.z - Math.sin(b) * side);
  camera.updateMatrixWorld();
};
const draw = (a: Actor, radius = 5) => {
  world.update(1 / 60, camera, a.p.pos.clone().setY(a.p.pos.y + 1), radius);
  renderer.info.autoReset = false;
  renderer.info.reset();
  renderer.render(scene, camera);
};
async function hour(n: number) {
  await world.prepareDay(n);
  world.day(n);
  for (let i = 0; i < 400; i++) world.update(1 / 60, camera, camera.position, 5);
}
const cast_ = async (list: Role[]) => {
  await clear();
  cast = list.map((o) => new Actor(o));
};
const run = (secs: number, dt = 1 / 60) => {
  renderer.info.render.frame++;
  for (let t = 0; t < secs - 1e-6; t += dt) for (const a of cast) a.step(dt);
};
const steep = (k: number) => {
  let best: { bad: number; x: number; z: number; heading: number } | null = null;
  for (let r = 4; r < 90; r += 2)
    for (let a = 0; a < 40; a++) {
      const x = start.x + Math.cos((a / 40) * 6.283) * r,
        z = start.z + Math.sin((a / 40) * 6.283) * r,
        h = (u: number, w: number) => ground.height(x + u, z + w),
        gx = (h(1, 0) - h(-1, 0)) / 2,
        gz = (h(0, 1) - h(0, -1)) / 2,
        g = Math.hypot(gx, gz),
        rough =
          Math.abs(h((gx / g) * 2, (gz / g) * 2) - h(0, 0) - 2 * g) +
          Math.abs(h((-gx / g) * 2, (-gz / g) * 2) - h(0, 0) + 2 * g),
        bad = Math.abs(g - k) * 4 + rough * 2 + r * 0.004;
      if (!best || bad < best.bad)
        best = { bad, x: x - (gx / g) * 2, z: z - (gz / g) * 2, heading: Math.atan2(gx, gz) };
    }
  return best;
};
async function shoot({ actors, at = 1, cam = {}, cams, strip, w = 960, h = 720, radius, beside, slope }: View) {
  if (beside === 'pod') await addPod();
  if (beside === 'animal') await addAnimal();
  if (slope) {
    const p = steep(slope);
    actors = actors.map((a) => ({ ...a, ...p }));
  }
  await cast_(actors);
  size(w, h);
  eyeAt(cast[0], cams?.[0] ?? cam);
  run(at);
  const views = cams ?? Array.from({ length: strip?.n ?? 1 }, () => cam),
    cols = strip?.cols ?? views.length,
    rows = Math.ceil(views.length / cols),
    sheet = document.createElement('canvas');
  sheet.width = w * cols;
  sheet.height = h * rows;
  const c = sheet.getContext('2d')!;
  views.forEach((v, i) => {
    if (i && strip) run(strip.every);
    eyeAt(cast[0], v);
    run(1e-5, 1e-5);
    draw(cast[0], radius);
    c.drawImage(renderer.domElement, (i % cols) * w, Math.floor(i / cols) * h);
  });
  return {
    picture: sheet.toDataURL('image/jpeg', 0.9),
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
  };
}
async function addPod() {
  if (pod) return pod;
  const { createPod } = await import('../../src/pod/index.ts');
  return (pod = await createPod({
    renderer,
    scene,
    world,
    place: { x: start.x - 5, z: start.z + 4, heading: 1.2 },
    quality,
  }));
}
async function addAnimal(seed = 7, x = start.x + 3, z = start.z + 1) {
  if (animal) return animal;
  const [{ raise }, { Creature }, { createSkin }] = await Promise.all([
      import('../../src/animal/raise.ts'),
      import('../../src/animal/creature.ts'),
      import('../../src/skin/index.ts'),
    ]),
    g = raise({ seed, wish: {}, plain: false });
  animal = new Creature(g, {
    ground,
    scene,
    place: { x, z, heading: 2 },
    skin: createSkin({ plan: g.plan, light: world.light, renderer, laid: g.laid }),
  });
  for (let i = 0; i < 60; i++) animal.update(1 / 60);
  return animal;
}
async function cost(n: number, path: string, far: number) {
  const c = camera.position.clone();
  await cast_(
    Array.from({ length: n }, (_, i) => ({
      path,
      x: start.x + (i % 4) * 1.4,
      z: start.z + far + (i >> 2) * 1.4,
      look: i,
    })),
  );
  camera.position.set(start.x + 2, ground.height(start.x, start.z) + 1.7, start.z - 2);
  camera.lookAt(start.x + 2, ground.height(start.x, start.z + far) + 1, start.z + far);
  run(1);
  let ms = 0,
    k = 0;
  const real = cast.map((a) => a.one.update);
  cast.forEach((a, i) => {
    a.one.update = (dt: number, q: ExplorerState) => {
      const t = performance.now();
      real[i](dt, q);
      ms += performance.now() - t;
      k++;
    };
  });
  run(2);
  camera.position.copy(c);
  return { ms: ms / k, n };
}
(window as typeof window & { bench: Bench }).bench = {
  shoot,
  cast_,
  run,
  draw,
  eyeAt,
  hour,
  addPod,
  addAnimal,
  cost,
  made,
  people,
  world,
  scene,
  camera,
  renderer,
  start,
  ground,
  get cast() {
    return cast;
  },
  engine: people.engine,
};
for (let i = 0; i < 900 && !people.ready; i++) {
  renderer.info.render.frame++;
  const a = cast[0] ?? (cast = [new Actor({})])[0];
  a.step(1 / 60);
}
await clear();
window.ready = true;
if (!navigator.webdriver) {
  const keys = new Set<string>(),
    a = new Actor({}),
    k = (n: string) => (keys.has(n) ? 1 : 0);
  cast = [a];
  let round = 200,
    pitch = 0.1,
    last = performance.now();
  addEventListener('keydown', (e) => keys.add(e.code));
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('resize', () => size(innerWidth, innerHeight));
  addEventListener('pointermove', (e) => {
    if (e.buttons & 1) {
      round -= e.movementX * 0.4;
      pitch += e.movementY * 0.004;
    }
    if (e.buttons & 2) {
      a.p.yaw -= e.movementX * 0.004;
      round += e.movementX * 0.004 * 57.3;
    }
  });
  renderer.setAnimationLoop((t) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    a.path = [
      [
        1e9,
        {
          z: k('KeyW') - k('KeyS'),
          x: k('KeyD') - k('KeyA'),
          run: k('ShiftLeft'),
          crouch: k('KeyC'),
          jump: k('Space'),
        },
        { scan: !!k('KeyR'), turn: (k('KeyQ') - k('KeyE')) * 2 },
      ],
    ];
    a.i = 0;
    a.t = 0;
    a.step(dt);
    eyeAt(a, { round, far: 3.2, high: 1 + pitch * 3 });
    world.update(dt, camera, a.p.pos, 6);
    renderer.render(scene, camera);
  });
}
