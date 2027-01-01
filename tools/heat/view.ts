import * as T from 'three';
import { createWorld } from '../../src/world/index.ts';
import { createStorm } from '../../src/storm/index.ts';
import { createHeat, VEILED } from '../../src/heat/index.ts';
import { Creature, Nursery } from '../../src/animal/creature.ts';
import { createSkin } from '../../src/skin/index.ts';
import { valley } from '../../src/game/valley.ts';
import { plate } from '../../src/game/plate.ts';
import { createPeople } from '../../src/people/index.ts';
import type { Form, Grown, Wish } from '../../src/animal/types.ts';
import type { Resident } from '../../src/game/types.ts';
import type { HeatView, WarmSpot } from '../../src/heat/types.ts';
import type { VeilUniforms } from '../../src/heat/veil.ts';
import type { Explorer, ExplorerState, Look, People } from '../../src/people/types.ts';
import type { Storm, StormStart } from '../../src/storm/types.ts';
import type { Quality } from '../../src/world/types.ts';

type Tuned = {
  [K in keyof VeilUniforms]: VeilUniforms[K] extends T.IUniform<number> ? K : never;
}[keyof VeilUniforms];
interface Standing {
  at: number;
  off?: number;
  turn?: number;
  before?: number;
}
interface AnimalShot extends Standing {
  form?: Form;
  veiled?: number;
  seed?: number;
  height?: number;
  walk?: number | 'top' | 'trot';
  gaze?: boolean;
}
interface PersonShot extends Standing {
  look?: Partial<Look>;
  walk?: number;
  crouch?: number;
  scan?: boolean;
}
interface Viewpoint {
  eye?: [number, number];
  up?: number;
  pitch?: number;
  yaw?: number;
}
export interface HeatShot extends Viewpoint {
  mode?: 'plain' | 'heat' | 'both' | 'strip' | 'page' | 'walk';
  w?: number;
  h?: number;
  day?: number;
  strong?: number;
  look?: Partial<Record<Tuned, number>>;
  storm?: { t: number; plan?: StormStart };
  animals?: AnimalShot[];
  people?: PersonShot[];
  zoom?: number;
  frames?: number;
}
interface HeatStill {
  pictures: string[];
  at: [name: string, far: number, height: number, stir: number | null][];
  copies: number;
}
interface HeatTime {
  plain: number;
  heat: number;
  plainDraws: number[];
  heatDraws: number[];
}
export interface HeatWindow {
  still: (o: HeatShot, w?: number, h?: number) => Promise<HeatStill>;
  plans: (form: Form, from: number, to: number, height?: number) => Promise<unknown[][]>;
  time: (o: HeatShot, w: number, h: number, frames?: number) => Promise<HeatTime>;
}
interface Actor extends Resident {
  wants: number;
  gazes: boolean;
}
interface Walking {
  one: Explorer;
  input: ExplorerState;
  left: number;
  move(dt: number): void;
}

const ask = new URLSearchParams(location.search),
  quality = +(ask.get('quality') ?? 1) as Quality;
const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.85;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(65, 1, 0.05, 12000),
  size = (w: number, h: number) => {
    renderer.setPixelRatio(1);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  };
size(innerWidth, innerHeight);
const world = await createWorld({ renderer, scene, camera, quality }),
  nursery = new Nursery(),
  kinds = valley(1).species,
  bodies = new Map<string, Promise<Grown>>(),
  { ground } = world;
const heat = createHeat({ renderer, scene, camera, world, quality });
let storm: Storm | null = null;
const eye = new T.Vector3(),
  aim = new T.Vector3(),
  focus = new T.Vector3(),
  clock = { t: 0 };
const things: WarmSpot[] = [];
let animals: Actor[] = [],
  folk: Walking[] = [],
  people: People | null = null,
  yaw = 0;

async function body(form: Form, seed: number, wish: Wish): Promise<Grown> {
  const key = JSON.stringify([form, seed, wish]);
  if (!bodies.has(key))
    bodies.set(
      key,
      nursery.grow(seed, wish).then((g) => {
        (g as Grown & { keep?: boolean }).keep = true;
        return g;
      }),
    );
  return bodies.get(key)!;
}
async function put(o: AnimalShot): Promise<{ a: Actor; before: number }> {
  const own = o.veiled !== undefined ? VEILED[o.veiled] : null,
    k = own ?? kinds.find((s) => s.form === o.form)!,
    seed = o.seed ?? k.seed,
    wish: Wish = own ? { ...own.wish, ...(o.height ? { height: o.height } : {}) } : { form: k.form };
  const grown = await body(k.form, seed, wish),
    x = eye.x + Math.sin(yaw) * o.at - Math.cos(yaw) * (o.off ?? 0),
    z = eye.z + Math.cos(yaw) * o.at + Math.sin(yaw) * (o.off ?? 0),
    heading = yaw + (o.turn ?? 1.5),
    v = o.walk === 'top' ? grown.plan.top : o.walk === 'trot' ? grown.plan.trot : o.walk ? grown.plan.walk * 1.2 : 0;
  const before = o.walk ? (o.before ?? 6) : 0,
    a = new Creature(grown, {
      ground,
      scene,
      skin: createSkin({ renderer, plan: grown.plan, light: world.light, laid: grown.laid }),
      place: { x: x - Math.sin(heading) * v * before, z: z - Math.cos(heading) * v * before, heading },
    }) as Actor;
  a.onStep = (c, e) => heat.step(e);
  a.wants = v;
  a.gazes = !!o.gaze;
  if (own) heat.veil(a);
  animals.push(a);
  return { a, before };
}
async function join(o: PersonShot): Promise<void> {
  people ??= await createPeople({ renderer, scene, camera, world, quality, recorded: false });
  const heading = yaw + (o.turn ?? Math.PI),
    v = o.walk ?? 0,
    back = v * (o.before ?? 1.6),
    x = eye.x + Math.sin(yaw) * o.at - Math.cos(yaw) * (o.off ?? 0) - Math.sin(heading) * back,
    z = eye.z + Math.cos(yaw) * o.at + Math.sin(yaw) * (o.off ?? 0) - Math.cos(heading) * back;
  const one = people.add({ name: 'one', look: o.look }),
    input: ExplorerState = {
      x,
      y: ground.height(x, z),
      z,
      yaw: heading,
      pitch: 0,
      vx: Math.sin(heading) * v,
      vz: Math.cos(heading) * v,
      crouch: o.crouch ?? 0,
      air: false,
      scan: !!o.scan,
      seat: null,
    };
  folk.push({
    one,
    input,
    left: o.before ?? 1.6,
    move(dt: number) {
      if (this.left > 0) {
        input.x += input.vx * dt;
        input.z += input.vz * dt;
        input.y = ground.height(input.x, input.z);
      }
      this.left -= dt;
      one.update(dt, input);
      for (const s of one.steps)
        if (s.kind === 'step')
          heat.step({ x: s.x, z: s.z, heading: s.heading, radius: 0.125, force: s.force * 0.7, toes: 0, heat: 0.3 });
    },
  });
}
function look(o: Viewpoint, w: number, h: number): void {
  size(w, h);
  const [x, z] = o.eye ?? [0, 0],
    y = ground.height(x, z) + (o.up ?? 1.65),
    p = o.pitch ?? -0.02;
  yaw = o.yaw ?? 0;
  camera.position.set(x, y, z);
  camera.lookAt(aim.set(x + Math.sin(yaw) * Math.cos(p), y + Math.sin(p), z + Math.cos(yaw) * Math.cos(p)));
  camera.updateMatrixWorld();
  eye.copy(camera.position);
}
const lists = (): HeatView => ({ animals, people: [], warm: things, storm: storm ? storm.at(eye.x, eye.z) : 0, eye }),
  radius = 24;
function tick(dt: number, draw = false): void {
  clock.t += dt;
  const line = (2 * Math.tan((camera.fov * Math.PI) / 360)) / renderer.domElement.height;
  for (const a of animals) {
    const w = a.walker;
    w.want.speed = a.wants;
    w.want.turn = 0;
    w.want.gaze = a.gazes ? eye : null;
    a.detail(eye, line);
    a.update(dt, world);
  }
  if (folk.length) renderer.info.render.frame++;
  for (const f of folk) f.move(dt);
  storm?.update(dt, eye);
  if (!draw) {
    heat.advance(dt);
    heat.parts.veil.update(dt, storm ? storm.at(eye.x, eye.z) : 0, eye);
    return;
  }
  focus.copy(animals[0]?.focus ?? eye);
  if (focus.distanceTo(eye) > 40) focus.copy(eye).addScaledVector(aim.clone().sub(eye), 6);
  world.update(dt, camera, focus, radius);
  camera.fov = heat.fov(65);
  camera.updateProjectionMatrix();
  heat.render(dt, lists());
}
const clean = async () => {
  for (const f of folk) f.one.remove();
  folk = [];
  while (people?.all.size) await new Promise(requestAnimationFrame);
  for (const a of animals) a.dispose();
  animals = [];
  heat.on = false;
  heat.zoom = 1;
  heat.clear();
  heat.advance(9);
  for (let i = 0; i < 40; i++) heat.advance(0.1);
  storm?.clear();
  world.clear();
  camera.fov = 65;
};
const hour = async (d: number) => {
  if ((world.today ?? 0) !== d) {
    await world.prepareDay(d);
    world.day(d);
  }
};
const shot = () => renderer.domElement.toDataURL('image/jpeg', 0.93);
(window as typeof window & HeatWindow).still = async (o, w = 1280, h = 720) => {
  await clean();
  await hour(o.day ?? 0);
  look(o, w, h);
  const V = heat.parts.veil.uniforms;
  V.uStrong.value = o.strong ?? 1;
  for (const [k, v] of Object.entries(o.look ?? {})) V[k as Tuned].value = v;
  if (o.storm) {
    storm ??= await createStorm({ renderer, scene, camera, world, quality });
    storm.start(o.storm.plan ?? { from: 1, warn: 20, hold: 40 });
    while (storm.time < o.storm.t - 7) storm.update(1 / 20, eye);
  }
  let longest = 0.5;
  for (const one of o.animals ?? []) {
    const { before } = await put(one);
    longest = Math.max(longest, before);
  }
  for (const one of o.people ?? []) {
    await join(one);
    longest = Math.max(longest, one.before ?? 1.6);
  }
  for (let t = 0; t < longest; t += 1 / 30) tick(1 / 30);
  const out: string[] = [];
  if (o.mode !== 'heat') {
    tick(1 / 60, true);
    tick(1 / 60, true);
    out.push(shot());
  }
  if (o.mode === 'heat' || o.mode === 'both') {
    heat.on = true;
    heat.zoom = o.zoom ?? 1;
    for (let i = 0; i < 60; i++) {
      heat.advance(1 / 60);
      storm?.update(1 / 60, eye);
      for (const a of animals) a.update(1 / 60, world);
    }
    tick(1 / 60, true);
    out.push(shot());
  }
  if (o.mode === 'strip') {
    heat.on = true;
    for (let i = 0; i < (o.frames ?? 11); i++) {
      tick(1 / 30, true);
      out.push(shot());
    }
    heat.on = false;
    for (let i = 0; i < (o.frames ?? 11); i++) {
      tick(1 / 30, true);
      out.push(shot());
    }
  }
  if (o.mode === 'page')
    out.push(
      ...animals.map((a) =>
        plate(a, { renderer, scene, sun: world.sun.direction, draw: (c) => heat.draw(c, [a]) }).toDataURL(
          'image/jpeg',
          0.93,
        ),
      ),
    );
  if (o.mode === 'walk')
    for (let i = 0; i < (o.frames ?? 8); i++) {
      for (let k = 0; k < 4; k++) tick(1 / 30);
      tick(1 / 30, true);
      out.push(shot());
    }
  return {
    pictures: out,
    at: animals.map((a) => [
      a.plan.name,
      +a.focus.distanceTo(eye).toFixed(1),
      +a.plan.height.toFixed(2),
      a.veiled ? +a.veiled.stir.toFixed(2) : null,
    ]),
    copies: heat.parts.veil.copies,
  };
};
(window as typeof window & HeatWindow).plans = (form, from, to, height) =>
  import('../../src/animal/genome.ts').then(({ grow }) =>
    Array.from({ length: to - from }, (_, i) => {
      const p = grow(from + i, { form, height });
      return [
        from + i,
        p.name,
        p.skin.kind,
        p.head.face,
        p.head.eyes,
        p.extras.horns,
        p.extras.ridge,
        +(p.neck.length / p.height).toFixed(2),
        +p.neck.rise.toFixed(2),
        +(p.tail.length / p.height).toFixed(2),
        p.tail.heavy,
        +p.stout.toFixed(2),
        +p.extras.dewlap.toFixed(2),
      ];
    }),
  );
(window as typeof window & HeatWindow).time = async (o, w, h, frames = 12) => {
  await (window as typeof window & HeatWindow).still({ ...o, mode: 'plain' }, w, h);
  const gl = renderer.getContext(),
    dot = new Uint8Array(4),
    R = renderer.info.render;
  const go = (n: number) => {
      for (let i = 0; i < n; i++) {
        world.update(0, camera, focus, radius);
        heat.render(0, lists());
      }
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
    },
    measure = () => {
      go(3);
      const t = performance.now();
      go(frames);
      return +((performance.now() - t) / frames).toFixed(1);
    };
  const count = () => {
    renderer.info.autoReset = false;
    renderer.info.reset();
    heat.render(0, lists());
    const r = [R.calls, R.triangles];
    renderer.info.autoReset = true;
    return r;
  };
  const plain = measure(),
    a = count();
  heat.on = true;
  heat.advance(1);
  const warm = measure(),
    b = count();
  heat.on = false;
  heat.advance(1);
  return { plain, heat: warm, plainDraws: a, heatDraws: b };
};
const gl = renderer.getContext(),
  info = gl.getExtension('WEBGL_debug_renderer_info');
if (ask.has('play')) {
  look({ eye: [0, 0], yaw: 0 }, innerWidth, innerHeight);
  for (const o of [
    { form: 'grazer', at: 20 },
    { form: 'strider', at: 9, off: 3 },
    { veiled: 0, at: 6, walk: 1 },
    { veiled: 1, at: 11, off: -3 },
  ] as AnimalShot[])
    await put(o);
  const keys = new Set<string>();
  let pitch = 0,
    last = performance.now(),
    wide = 1;
  onkeydown = (e) => {
    keys.add(e.code);
    if (e.code === 'KeyH') heat.on = !heat.on;
  };
  onkeyup = (e) => keys.delete(e.code);
  onmousemove = (e) => {
    if (e.buttons) {
      yaw -= (e.movementX * 0.003) / heat.zoom;
      pitch = Math.max(-1.4, Math.min(1.4, pitch - (e.movementY * 0.003) / heat.zoom));
    }
  };
  onwheel = (e) => {
    heat.zoom = wide = Math.max(1, Math.min(6, wide * Math.exp(-e.deltaY * 0.002)));
  };
  onresize = () => size(innerWidth, innerHeight);
  renderer.setAnimationLoop((now) => {
    const dt = Math.min(0.05, (now - last) / 1000),
      f = Number(keys.has('KeyW')) - Number(keys.has('KeyS')),
      s = Number(keys.has('KeyD')) - Number(keys.has('KeyA'));
    last = now;
    eye.x += (Math.sin(yaw) * f - Math.cos(yaw) * s) * dt * 3;
    eye.z += (Math.cos(yaw) * f + Math.sin(yaw) * s) * dt * 3;
    eye.y = ground.height(eye.x, eye.z) + 1.65;
    camera.position.copy(eye);
    camera.lookAt(
      aim.set(
        eye.x + Math.sin(yaw) * Math.cos(pitch),
        eye.y + Math.sin(pitch),
        eye.z + Math.cos(yaw) * Math.cos(pitch),
      ),
    );
    camera.updateMatrixWorld();
    tick(dt, true);
  });
}
window.ready = `${info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'ready'}, samples ${gl.getParameter(gl.SAMPLES)}`;
