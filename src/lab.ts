import * as T from 'three';
import { Nursery, Creature } from './animal/creature.ts';
import { Pilot, clear } from './animal/pilot.ts';
import { Reel } from './film/reel.ts';
import { Chase } from './camera.ts';
import { clamp } from './animal/random.ts';
import { Sound, heard, mix } from './sound.ts';
import type { Form, Grown, Plan, StepEvent, Wish } from './animal/types.ts';
import type { Film, Live, Piloted, Vec } from './film/types.ts';
import type { PlainSkin, Skin, SkinOptions } from './skin/types.ts';
import type { Place, World, WorldOptions } from './world/types.ts';

interface LabSun extends T.Vector3 {
  value?: undefined;
}
interface LabWorld extends Pick<World, 'step'> {
  ground: Pick<World['ground'], 'height' | 'half'> & Partial<World['ground']>;
  light?: Partial<Omit<World['light'], 'sunDirection'>> & { sunDirection?: World['light']['sunDirection'] | LabSun };
  update(dt: number, camera: T.Camera, focus: T.Vector3, radius: number): void;
  render?(): void;
}
interface LabParts {
  createWorld(options: WorldOptions): Promise<LabWorld>;
  createSkin(options: SkinOptions): Skin | PlainSkin;
}
interface Busy {
  busy?: boolean;
}
interface Line extends Element {
  leaving?: boolean;
  style: CSSStyleDeclaration;
}
interface Fade {
  o: number;
  y: number;
}
type Row = [text: string, code: string, hint?: string, hold?: boolean];

const ask = new URLSearchParams(location.search),
  film = ask.has('film'),
  plain = ask.has('plain');
const canvas = document.querySelector<HTMLCanvasElement>('#view')!,
  card = document.querySelector<HTMLElement>('#card')!,
  keys = document.querySelector<HTMLElement>('#keys')!,
  veil = document.querySelector<HTMLElement>('#veil')!,
  bar = document.querySelector<HTMLElement>('#bar');
if (film) document.body.classList.add('film');
const renderer = new T.WebGLRenderer({
  canvas,
  antialias: true,
  preserveDrawingBuffer: film,
  powerPreference: 'high-performance',
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.setPixelRatio(film ? +(ask.get('dpr') ?? 1) : Math.min(devicePixelRatio, 1.5));
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(30, 1, 0.05, 4000);
const parts: LabParts = plain ? await import('./animal/standin.ts') : { ...(await import('./parts.ts')) };
let seed = +(ask.get('seed') ?? 9);
const nursery = new Nursery({ plain }),
  early = film ? null : nursery.grow(seed);
const world = await parts.createWorld({
    renderer,
    scene,
    camera,
    ...(film || ask.has('quality') ? { quality: +(ask.get('quality') ?? 2) } : {}),
    onProgress(p) {
      if (bar) bar.style.transform = `scaleX(${p * 0.8})`;
    },
  }),
  { ground } = world;
const chase = new Chase(camera, ground),
  animals: Piloted[] = [];
let now: Piloted = null!,
  pilot: Pilot = null!,
  hands = 0;
const from = world.light?.sunDirection?.value ?? (world.light?.sunDirection as LabSun | undefined),
  sun = from ? Math.atan2(from.x, from.z) : 0.94;
const held = new Set<string>();

function size() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
}
addEventListener('resize', size);
size();

const make = (grown: Grown, place: Place) => {
  const a = new Creature(grown, {
    ground,
    scene,
    place,
    skin: parts.createSkin({ plan: grown.plan, light: world.light as World['light'], renderer, laid: grown.laid }),
  });
  a.pilot = new Pilot(a.walker, ground, grown.plan.seed);
  return a as Piloted;
};
const add = (grown: Grown, place: Place) => {
  const a = make(grown, place);
  animals.push(a);
  return a;
};
const start: Place = { x: -32, z: 20, heading: 1.1 };

const eyeTo = new T.Vector3(),
  looks = new T.Vector3();
const seen = (x: number, y: number, z: number, r: number) => {
  camera.getWorldDirection(looks);
  eyeTo.set(x, y, z).sub(camera.position);
  const d = eyeTo.length();
  return (
    d < r * 2 ||
    eyeTo.angleTo(looks) <
      Math.atan(Math.tan((camera.fov * Math.PI) / 360) * Math.max(1, camera.aspect) * 1.1) + Math.atan(r / d)
  );
};
function meeting(plan: Plan, size: number): Place {
  let best: (Place & { cost: number }) | null = null;
  for (let i = 0; i < 160; i++) {
    const p = ground.path ? ground.path(i / 160, { x: 0, z: 0 }) : { x: Math.sin(i) * 20, z: Math.cos(i * 1.7) * 20 },
      q = ground.path ? ground.path(i / 160 + 0.01, { x: 0, z: 0 }) : { x: 0, z: 0 },
      away = Math.hypot(p.x - now.walker.x, p.z - now.walker.z),
      want = now.size * 0.8 + size + 6 + plan.height;
    let cost =
      Math.abs(away - want) / want + (seen(p.x, ground.height(p.x, p.z) + plan.height * 0.6, p.z, size) ? 3 : 0);
    for (const a of animals) {
      const d = Math.hypot(a.walker.x - p.x, a.walker.z - p.z) - a.size - size;
      if (d < 1) cost += 4;
    }
    if (ground.stone)
      for (let k = 0; k < 8; k++)
        cost += Math.max(
          0,
          ground.stone(p.x + Math.sin(k * 0.785) * size * 0.7, p.z + Math.cos(k * 0.785) * size * 0.7) / plan.height -
            0.15,
        );
    if (!best || cost < best.cost) best = { cost, x: p.x, z: p.z, heading: Math.atan2(q.x - p.x, q.z - p.z) };
  }
  return best!;
}
const reachOf = (p: Plan) =>
  (p.gap * (p.pairs - 1) + p.front + p.rear + p.neck.length + p.head.length + p.tail.length * 0.5) * 0.5 +
  p.height * 0.35;
const forms: Record<string, Form[] | undefined> = {
  Digit2: ['strider'],
  Digit4: ['runner', 'grazer', 'crawler'],
  Digit6: ['hexer', 'skink'],
  Digit8: ['strand', 'crab'],
  KeyG: ['giant'],
};
const stock = new Map<string, Promise<Grown>>(),
  small = matchMedia('(pointer: coarse)').matches;
const grown = (key: string) => {
  const n = ++seed,
    f = forms[key];
  return nursery.grow(n, f ? { form: f[n % f.length] } : {});
};
async function refill() {
  if ((refill as Busy).busy) return;
  (refill as Busy).busy = true;
  for (;;) {
    const key = (small ? ['Space'] : ['Space', 'KeyG', 'Digit8', 'Digit6', 'Digit2', 'Digit4']).find(
      (k) => !stock.has(k),
    );
    if (!key || (meet as Busy).busy) break;
    const job = grown(key);
    stock.set(key, job);
    await job;
  }
  (refill as Busy).busy = false;
}
async function meet(key = 'Space', first?: Promise<Grown> | null): Promise<Creature | undefined> {
  if ((meet as Busy).busy) return;
  (meet as Busy).busy = true;
  wait(true);
  const job = first ?? stock.get(key) ?? grown(key);
  stock.delete(key);
  const body = await job,
    { plan } = body,
    place = now ? meeting(plan, reachOf(plan)) : start,
    a = make(body, place);
  a.group.visible = false;
  a.walker.want.speed = plan.walk;
  await renderer.compileAsync(scene, camera);
  animals.push(a);
  a.onStep = hear;
  a.group.visible = true;
  now = a;
  pilot = a.pilot;
  hands = 0;
  wait(false);
  label(a);
  chase.greet(a.walker.yaw, sun, plan.giant);
  (meet as Busy).busy = false;
  setTimeout(refill, 900);
  return a;
}
function tidy() {
  if (animals.length < 4) return;
  let out = animals.find((a) => a !== now && !seen(a.focus.x, a.focus.y, a.focus.z, a.size));
  if (!out && animals.length > 6) out = animals.find((a) => a !== now);
  if (out) {
    animals.splice(animals.indexOf(out), 1);
    out.dispose();
  }
}
function apart(a: Creature) {
  const w = a.walker,
    s = Math.sin(w.yaw),
    c = Math.cos(w.yaw);
  for (const o of animals) {
    if (o === a) continue;
    const dx = o.focus.x - a.focus.x,
      dz = o.focus.z - a.focus.z,
      ahead = dx * s + dz * c,
      left = dx * c - dz * s,
      room = (a.size + o.size) * 0.75 + 1;
    if (ahead < 0 || Math.hypot(dx, dz) > room + w.v * 1.5) continue;
    const near = clamp(1.6 - Math.hypot(dx, dz) / room, 0, 1),
      side = Math.abs(left) < 0.2 ? (a.plan.seed % 2 ? 1 : -1) : -Math.sign(left);
    w.want.turn = clamp(w.want.turn + side * near * 1.6, -1, 1);
    if (o.size > a.size * 0.6 || near < 0.5) w.want.speed *= 1 - near * 0.45;
  }
}

function spring(el: Line, from: Fade, to: Fade, done: (() => void) | null, delay = 0, k = 170) {
  let x = 0,
    v = 0,
    last = performance.now() + delay;
  const c = 1.7 * Math.sqrt(k);
  const step = (t: number) => {
    const dt = clamp((t - last) / 1000, 0, 0.03);
    if (t > last) last = t;
    v += (k * (1 - x) - c * v) * dt;
    x += v * dt;
    el.style.opacity = clamp(from.o + (to.o - from.o) * x, 0, 1) as number | string as string;
    el.style.transform = `translateY(${from.y + (to.y - from.y) * x}px)`;
    if (Math.abs(1 - x) + Math.abs(v) > 0.004) requestAnimationFrame(step);
    else done?.();
  };
  requestAnimationFrame(step);
}
const count = ['', '', 'Two', '', 'Four', '', 'Six', '', 'Eight'];
let late: ReturnType<typeof setTimeout> | number = 0;
function wait(on: boolean) {
  clearTimeout(late);
  if (on && !film && card.children.length)
    late = setTimeout(() => say('Growing the next one', 'A new body, new legs, a new hide'), 280);
}
function label({ plan }: Pick<Creature, 'plan'>) {
  const kg = plan.mass;
  if (!film)
    say(
      plan.name,
      `${count[plan.legs]} legs, ${plan.height.toFixed(plan.height < 1 ? 2 : 1)} m at the hip, ${kg > 1500 ? (kg / 1000).toFixed(1) + ' t' : Math.round(kg) + ' kg'}`,
    );
}
function say(title: string, line: string) {
  const old = [...card.children] as Line[];
  for (const o of old) {
    if (o.leaving) continue;
    o.leaving = true;
    spring(o, { o: +o.style.opacity, y: 0 }, { o: 0, y: -8 }, () => o.remove(), 0, 900);
  }
  const d = document.createElement('div'),
    h = document.createElement('h1'),
    p = document.createElement('p');
  h.textContent = title;
  p.textContent = line;
  d.append(h, p);
  d.style.opacity = 0 as number | string as string;
  card.append(d);
  spring(d, { o: 0, y: 12 }, { o: 1, y: 0 }, null, old.length ? 130 : 0);
}
let sounds: HTMLButtonElement = null!,
  audio: Sound<AudioContext> | null = null,
  on = false;
function hear(a: Creature, e: StepEvent) {
  if (on) audio!.step(heard(a, e, camera, camera.position));
}
function listen() {
  if (!audio) {
    const c = new AudioContext();
    audio = new Sound(c);
    audio.wind();
    audio.out.gain.value = 0;
  }
  on = !on;
  const c = audio.ctx;
  void c.resume();
  audio.out.gain.setTargetAtTime(on ? 1 : 0, c.currentTime, 0.12);
  sounds.classList.toggle('on', on);
  sounds.setAttribute('aria-pressed', on as boolean | string as string);
}
const rows: Row[][] = [
  [
    ['New animal', 'Space'],
    ['2 legs', 'Digit2', '2'],
    ['4 legs', 'Digit4', '4'],
    ['6 legs', 'Digit6', '6'],
    ['8 legs', 'Digit8', '8'],
    ['Giant', 'KeyG', 'G'],
  ],
  [
    ['Walk', 'KeyW', 'W', true],
    ['Run', 'ShiftLeft', 'Shift', true],
    ['Left', 'KeyA', 'A', true],
    ['Right', 'KeyD', 'D', true],
    ['Sound', 'KeyM', 'M'],
  ],
];
for (const row of rows) {
  const group = document.createElement('div');
  keys.append(group);
  for (const [text, code, hint = code, hold] of row) {
    const b = document.createElement('button'),
      k = document.createElement('kbd'),
      [a, more] = text.split(' legs');
    b.type = 'button';
    b.append(a);
    if (more !== undefined) {
      const s = document.createElement('span');
      s.textContent = 'legs';
      b.append(s);
      b.setAttribute('aria-label', text);
    }
    k.textContent = hint;
    if (hint !== a) b.append(k);
    group.append(b);
    if (code === 'KeyM') {
      sounds = b;
      b.setAttribute('aria-pressed', false as boolean | string as string);
      b.onclick = listen;
      continue;
    }
    if (!hold) {
      b.onclick = () => meet(code);
      continue;
    }
    const free = () => {
      held.delete(code);
      b.classList.remove('on');
    };
    b.onpointerdown = (e) => {
      b.setPointerCapture(e.pointerId);
      held.add(code);
      b.classList.add('on');
    };
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = free;
    b.onkeydown = (e) => {
      if (e.code === 'Enter') {
        held.add(code);
        b.classList.add('on');
      }
    };
    b.onkeyup = b.onblur = free;
  }
}

addEventListener('keydown', (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  held.add(e.code);
  if (e.repeat) {
    if (e.code === 'Space') e.preventDefault();
    return;
  }
  if (e.code === 'Space') {
    e.preventDefault();
    (document.activeElement as HTMLElement | null)?.blur?.();
    void meet();
  } else if (forms[e.code]) void meet(e.code);
  else if (e.code === 'KeyM') listen();
  else if (e.code === 'KeyH') document.body.classList.toggle('quiet');
});
addEventListener('keyup', (e) => held.delete(e.code));
addEventListener('blur', () => held.clear());
const touch = new Map<number, [number, number]>();
let pinch = 0;
canvas.addEventListener('pointerdown', (e) => {
  canvas.setPointerCapture(e.pointerId);
  touch.set(e.pointerId, [e.clientX, e.clientY]);
});
canvas.addEventListener('pointermove', (e) => {
  const o = touch.get(e.pointerId);
  if (!o) return;
  const dx = e.clientX - o[0],
    dy = e.clientY - o[1];
  touch.set(e.pointerId, [e.clientX, e.clientY]);
  if (touch.size === 1) chase.drag(dx, dy);
  else if (touch.size === 2) {
    const [a, b] = [...touch.values()],
      d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (pinch) chase.zoom(pinch / d);
    pinch = d;
  }
});
for (const n of ['pointerup', 'pointercancel'] as const)
  canvas.addEventListener(n, (e) => {
    touch.delete(e.pointerId);
    pinch = 0;
  });
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    chase.zoom(Math.exp(clamp(e.deltaY, -60, 60) * 0.004));
  },
  { passive: false },
);

function steer(dt: number) {
  const w = now.walker,
    p = now.plan,
    on = (c: string[]) => c.some((k) => held.has(k)),
    go = on(['KeyW', 'ArrowUp']),
    run = on(['ShiftLeft', 'ShiftRight']),
    left = on(['KeyA', 'ArrowLeft']),
    right = on(['KeyD', 'ArrowRight']),
    stop = on(['KeyS', 'ArrowDown']);
  if (go || run || left || right || stop) hands = 7;
  hands = Math.max(0, hands - dt);
  if (!hands) return pilot.update(dt);
  w.want.speed = stop ? 0 : run ? p.top : go ? p.walk : left || right ? w.want.speed : 0;
  w.want.turn = clear(w, ground, (left ? 1 : 0) - (right ? 1 : 0));
}
function advance(dt: number) {
  for (const a of animals) {
    if (a === now) {
      if (!film) steer(dt);
    } else a.pilot.update(dt);
    if (!film && (a !== now || !hands)) apart(a);
    a.update(dt, world);
  }
  if (!film) tidy();
}
function draw(dt: number) {
  let r = now.size * 1.15;
  for (const a of animals) {
    const d = a.focus.distanceTo(now.focus) + a.size;
    if (d < Math.max(now.size * 3, 14)) r = Math.max(r, d);
  }
  world.update(dt, camera, now.focus, r);
  if (world.render) world.render();
  else renderer.render(scene, camera);
}

if (film) {
  window.film = {
    mix,
    T,
    scene,
    camera,
    renderer,
    world,
    ground,
    animals,
    nursery,
    chase,
    get now() {
      return now;
    },
    async grow(n: number, wish?: Wish, place?: Place) {
      const g = await nursery.grow(n, wish);
      const a = add(g, place ?? start);
      now = a;
      return {
        name: a.plan.name,
        form: a.plan.form,
        height: a.plan.height,
        size: a.size,
        walk: a.plan.walk,
        trot: a.plan.trot,
        top: a.plan.top,
        kind: a.plan.skin.kind,
      };
    },
    put(g: Grown, place: Place) {
      const a = add(g, place);
      now ??= a;
      return a;
    },
    focusOn(a: Piloted) {
      now = a;
    },
    clear() {
      while (animals.length) animals.shift()!.dispose();
      now = null!;
    },
    advance,
    draw,
    look(eye: Vec, at: Vec, fov = 30) {
      camera.fov = fov;
      camera.position.set(...eye);
      camera.lookAt(...at);
      camera.near = 0.02;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
    },
  } as Film;
  window.film.reel = new Reel(window.film, clamp);
  window.ready = true;
} else {
  await meet('Space', early);
  if (bar) bar.style.transform = 'scaleX(1)';
  advance(1 / 60);
  chase.update(1 / 60, now.focus, now.size, now.walker.yaw);
  draw(1 / 60);
  veil.classList.add('gone');
  window.ready = true;
  window.live = {
    animals,
    camera,
    ground,
    get now() {
      return now;
    },
  } as Live;
  let last = performance.now();
  renderer.setAnimationLoop((t) => {
    const dt = Math.min(0.05, Math.max(0, (t - last) / 1000));
    last = t;
    advance(dt);
    chase.update(dt, now.focus, now.size, now.walker.yaw, hands > 0 && !!(held.size || hands > 5));
    draw(dt);
  });
}
