import * as T from 'three';
import { Creature, Nursery } from './animal/creature.ts';
import {
  createWorld,
  createSkin,
  createStorm,
  createPod,
  createTool,
  createRides,
  createHeat,
  createPeople,
  createDrones,
} from './parts.ts';
import { valley } from './game/valley.ts';
import { Game } from './game/game.ts';
import { Input } from './game/input.ts';
import { Hud } from './game/ui.ts';
import { Bot } from './game/bot.ts';
import { Voices } from './game/voice.ts';
import { thrift } from './animal/thrift.ts';
import { Sound, ahead } from './sound.ts';
import { clamp } from './animal/random.ts';
import { plate } from './game/plate.ts';
import { Room } from './net/room.ts';
import { Together } from './net/together.ts';
import { Profile } from './game/profile.ts';
import { Explorer } from './game/explorer.ts';
import {
  LANDED,
  WELCOME,
  createOpening,
  landedBefore,
  loadFlight,
  loadWreck,
  bareGround,
  shapeGround,
  solids,
  waitInOrbit,
  type Conductor,
  type Flight,
  type Wreck,
} from './opening/index.ts';
import type { Body, Coat, Form, Grown, Wish } from './animal/types.ts';
import type { Sounds } from './game/game.ts';
import type { Keys, Kind, Make, Valley } from './game/types.ts';
import type { Drones } from './drone/index.ts';
import type { Heat } from './heat/types.ts';
import type { People } from './people/types.ts';
import type { Pod } from './pod/types.ts';
import type { Rides } from './ride/types.ts';
import type { Storm } from './storm/types.ts';
import type { Tool } from './tool/types.ts';
import type { Point, World } from './world/types.ts';

type Built = [
  Promise<Storm>,
  Promise<Pod>,
  Promise<Tool>,
  Promise<Heat | undefined>,
  Promise<Rides | undefined>,
  Promise<People | undefined>,
  Promise<Drones | undefined>,
];
type Kept = Record<string, number>;
interface PageSounds extends Sounds {
  c: AudioContext;
}
interface Rehearsal {
  (g: Game): Promise<void>;
  skins?: Creature[];
  stones?: boolean;
  storm?: boolean;
  drones?: boolean;
}
interface Busy {
  busy?: boolean;
}
interface Thing extends T.Object3D {
  isMesh?: true;
  isSkinnedMesh?: true;
  geometry?: T.BufferGeometry & Partial<Pick<T.InstancedBufferGeometry, 'isInstancedBufferGeometry' | 'instanceCount'>>;
  material?: T.Material;
}

const ask = new URLSearchParams(location.search),
  $ = <E extends Element = HTMLElement>(s: string) => document.querySelector<E>(s)!,
  film = ask.has('play');
const canvas = $<HTMLCanvasElement>('#view'),
  bar = $('#bar'),
  touch = matchMedia('(pointer: coarse)').matches,
  quality = +(ask.get('quality') ?? (touch ? 0 : 1));
const marks: string[] = (window.marks = []),
  mark = (name: string) => marks.push(name + ' ' + (performance.now() / 1000).toFixed(1));
mark('page');
const HOME = { x: 3, z: 32, heading: 1.15 };
const landing = ask.has('opening') || (!film && !ask.has('bot') && !ask.has('pod') && !landedBefore());
if (landing) waitInOrbit();
if (film) document.body.classList.add('film');
if (touch) document.body.classList.add('touch');
const renderer = new T.WebGLRenderer({
  canvas,
  antialias: true,
  preserveDrawingBuffer: film,
  powerPreference: 'high-performance',
});
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(64, 1, 0.03, 4000);
let sharp = film ? +(ask.get('dpr') ?? 1) : Math.min(devicePixelRatio, touch ? 1.25 : 1.5);
let wide = 64,
  live: Game | null = null;
function size() {
  renderer.setPixelRatio(sharp);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = wide = camera.aspect > 1 ? 64 : 74;
  if (live) live.wide = wide;
  camera.updateProjectionMatrix();
  document.documentElement.style.setProperty(
    '--zoom',
    clamp(Math.min(innerHeight / 820, innerWidth / 1300), 1, 1.6).toFixed(3),
  );
}
addEventListener('resize', size);
size();

let number = Math.max(1, +(ask.get('valley') ?? 1) | 0);
const profile = new Profile(film ? { store: { getItem: () => null, setItem() {} }, chance: () => 0 } : {}),
  relay = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? ask.get('relay') : null;
const room = new Room({
    hope: () => !!window.OWA?.realtime && window.parent !== window,
    async ticket() {
      const t = relay
        ? { server: relay, ticket: 'dev:' + (ask.get('name') ?? 'somebody') }
        : await window.OWA?.realtime?.session?.();
      if (t) {
        profile.read(t.ticket);
        self?.who(!relay);
      }
      return t ?? null;
    },
  }),
  net = new Together(room);
let self: Explorer | null = null;
if (!film || relay) void net.join(number, { look: profile.look });
thrift.on = quality === 0;
let audio: PageSounds | null = null,
  opening: Conductor | null = null,
  paused = false,
  contextLost = false,
  loop: ((t: number) => void) | null = null,
  last = performance.now();
const stopLoop = () => {
  renderer.setAnimationLoop(null);
};
const startLoop = () => {
  if (!loop || contextLost) return;
  last = performance.now();
  renderer.setAnimationLoop(loop);
};
let flight: Promise<Flight> | null = thrift.on ? null : loadFlight({ renderer, quality, landing }),
  wreck: Promise<Wreck> | null = null;
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  contextLost = true;
  stopLoop();
  if (audio?.c.state === 'running') void audio.c.suspend().catch(() => {});
});
canvas.addEventListener('webglcontextrestored', () => {
  profile.save();
  location.reload();
});
const nursery = new Nursery(thrift.on ? { many: 1, fresh: true } : {}),
  grow = (seed: number, wish?: Wish) => nursery.grow(seed, wish),
  here = valley(number);
const few = (navigator.hardwareConcurrency ?? 4) <= 4;
if (few) nursery.limit = 2;
const ORDER: Form[] = ['grazer', 'strider', 'crab'],
  first = new Map<string, Promise<Grown>>();
if (!thrift.on)
  for (const k of here.species
    .filter((k) => k.wave === 0)
    .sort((a, b) => ORDER.indexOf(a.form) - ORDER.indexOf(b.form)))
    for (const young of k.young ? [false, true] : [false])
      first.set(k.form + young, grow(k.seed, { form: k.form, coat: k.coat, ...(young ? { young: 0.48 } : {}) }));
createStorm.ahead?.({ renderer, quality });
createSkin.ahead?.({ renderer });
createRides?.ahead?.({ scene, quality });
const SKINS: Coat[] = ['hide', 'scales', 'smooth'],
  worn = SKINS.filter((kind) => film || here.species.some((k) => k.wave === 0 && k.plan.skin.kind === kind));
let skins: Creature[] | null = null,
  building: ReturnType<typeof build> | null = null;
const soon = <P>(part: P) =>
    Promise.resolve(part).then((p) => {
      renderer.compile(scene, camera);
      return p;
    }),
  build = (world: World) =>
    Promise.all(
      [
        createStorm({ renderer, scene, camera, world, quality }),
        createPod({ renderer, scene, world, place: HOME, quality }),
        createTool({ renderer, scene, camera, world, quality }),
        createHeat?.({ renderer, scene, camera, world, quality }),
        createRides?.({ renderer, scene, world, quality }),
        createPeople?.({ renderer, scene, camera, world, quality }),
        ask.has('alone') ? null : createDrones?.({ renderer, scene, world, quality }),
      ].map(soon) as Built,
    );
function lit(part: World) {
  mark('light');
  skins = worn.map((kind, i) => dummy(kind, part, i));
  const a = skins[0],
    eyes = a.eyes.map((e): [T.Mesh, boolean] => [e, e.visible]);
  scene.add(a.group);
  a.mesh.visible = false;
  for (const [e] of eyes) e.visible = false;
  part.touch(a.focus);
  a.mesh.visible = true;
  for (const [e, v] of eyes) e.visible = v;
  scene.remove(a.group);
  for (const a of skins) renderer.compile(a.group, camera, scene);
  if (!thrift.on) {
    building = Promise.resolve(part).then(build);
    wreck = building.then(() => loadWreck({ renderer, scene, world: part, quality }));
  }
}
const world = await createWorld({
  renderer,
  scene,
  camera,
  quality,
  shape: { ground: shapeGround, solids: solids(), bare: bareGround() },
  onLight: lit,
  onProgress(p) {
    bar.style.transform = `scaleX(${p * 0.8})`;
  },
});
mark('world');
const [storm, pod, tool, heat, rides, people, drones] = await (building ?? build(world));
net.people = people;
if (heat) {
  const tread = world.step;
  world.step = (e) => {
    heat.step(e);
    tread?.call(world, e);
  };
}
const make: Make = {
  skin: (o) => createSkin({ light: world.light, renderer, ...o }),
  grow(seed, wish) {
    const k = wish!.form! + !!wish!.young,
      f = first.get(k);
    if (f) {
      first.delete(k);
      return f;
    }
    return grow(seed, wish);
  },
};
const hud = new Hud(touch),
  input = new Input(canvas);
let game: Game = null!;
const PARKED = [
  { x: HOME.x + 5, z: HOME.z + 19, heading: HOME.heading + 0.1 },
  { x: HOME.x - 4, z: HOME.z + 18, heading: HOME.heading + 0.15 },
];
function park() {
  if (!rides) return;
  for (const r of [...rides.list]) r.remove();
  rides.clear();
  for (const p of opening?.landing ? LANDED : PARKED) rides.add(p);
  if (audio) for (const r of rides.list) r.sound(audio.c, audio.steps.out);
}
flight ??= loadFlight({ renderer, quality, landing });
wreck ??= loadWreck({ renderer, scene, world, quality });
opening = await createOpening({
  renderer,
  quality,
  scene,
  world,
  pod,
  rides: rides ?? null,
  hud,
  touch,
  flight,
  wreck,
  toPod() {
    park();
    stepOut();
  },
});
bar.style.transform = 'scaleX(.88)';
mark('storm, pod, tool');

async function arrive(v: Valley) {
  heat?.clear();
  park();
  const g = (live = new Game({
    renderer,
    scene,
    camera,
    world,
    storm,
    pod,
    tool,
    rides,
    heat,
    people,
    drones,
    valley: v,
    place: HOME,
    make,
    hud,
  }));
  g.welcome = opening!.landing ? WELCOME : null;
  opening!.enter(g);
  g.wide = wide;
  g.look = profile.look;
  const kinds = g.kindsOf(0),
    grown = new Map<Kind, Promise<unknown>>(),
    there = new Set<Kind>();
  for (const k of [...kinds].sort((a, b) => ORDER.indexOf(a.form) - ORDER.indexOf(b.form)))
    grown.set(
      k,
      Promise.all(k.young ? [g.body(k), g.body(k, true)] : [g.body(k)]).then(() => there.add(k)),
    );
  await rehearse(g);
  mark('rehearsal');
  await Promise.all(kinds.filter((k) => film || k.form === ORDER[0]).map((k) => grown.get(k)));
  mark('bodies');
  g.populate(0);
  const late = new Map(
    kinds.filter((k) => !there.has(k)).map((k): [Form, Promise<void>] => [k.form, follow(g, k, grown.get(k)!)]),
  );
  g.met = late.get(ORDER[1]);
  while (g.queue.length) g.queue.shift()!();
  for (let i = 0; i < 90; i++) {
    for (const h of g.herds) h.update(1 / 30);
    for (const m of g.minds) {
      m.update(1 / 30, null, null, g.minds);
      m.a.update(1 / 30, null);
    }
  }
  mark('herds');
  await renderer.compileAsync(scene, camera);
  mark('shaders');
  await meet(g);
  mark('first looks');
  await aside(() => opening!.rehearse(breath));
  mark('opening');
  if (!film || relay) {
    void net.enter(g, { look: profile.look });
    for (let i = 0; i < 40 && room.live && net.others.length; i++) {
      net.update(0.1);
      if (net.leads) {
        if (i > 5) break;
      } else {
        net.follow(0, () => true, true);
        if (net.known && g.minds.length + g.passers.length >= net.flock.size) break;
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    mark(net.leads ? 'alone' : 'joined');
  }
  hud.forget();
  return g;
}
async function follow(g: Game, k: Kind, grown: Promise<unknown>) {
  const empty = g.herds.find((h) => h.kind === k)!,
    at = { x: empty.x, z: empty.z },
    p = g.player,
    seen = () => Math.cos(Math.atan2(at.x - p.pos.x, at.z - p.pos.z) - p.yaw) > 0.3;
  g.herds.splice(g.herds.indexOf(empty), 1);
  await grown;
  while (seen()) await new Promise((r) => setTimeout(r, 200));
  if (!g.gone && !g.wave && net.leads) {
    g.settle(k, at);
    mark(k.form);
  }
}
const breath = () => new Promise((r) => setTimeout(r)),
  seen = new WeakSet(),
  aside = async (f: () => Promise<void>) => {
    const at = camera.position.clone(),
      turn = camera.quaternion.clone();
    await f();
    camera.position.copy(at);
    camera.quaternion.copy(turn);
    camera.updateMatrixWorld();
  };
function look(a: Creature) {
  camera.position.set(a.focus.x + a.size + 2, a.focus.y + 1, a.focus.z + 1);
  camera.lookAt(a.focus);
  camera.updateMatrixWorld();
  a.mesh.visible = a.shade.visible = true;
  for (const e of a.eyes) e.visible = true;
  world.update(1 / 60, camera, a.focus, 24);
  const { looks, shades } = a.wear,
    all = !seen.has(a.wear);
  seen.add(a.wear);
  for (let i = all ? looks.length - 1 : 0; i >= 0; i--) {
    a.mesh.geometry = looks[i];
    a.shade.geometry = shades[Math.min(i, shades.length - 1)];
    renderer.render(scene, camera);
  }
}
function dummy(
  kind: Coat,
  { light, ground }: Pick<World, 'light' | 'ground'>,
  i: number,
  at: Point = { x: HOME.x + 6 + i, z: HOME.z + 6 },
) {
  const body = {
    position: new Float32Array([0, 0.5, 0, 0.3, 1, 0, 0, 1, 0.3]),
    normal: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]),
    tone: new Float32Array(12),
    part: new Float32Array(12),
    grain: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]),
    bone: new Uint8Array(12),
    weight: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
    index: new Uint32Array([0, 1, 2]),
    light: [],
    eyes: [{ centre: [0, 0, 0], r: 0.03, out: [1, 0, 0], up: [0, 1, 0], axis: [0, 0, 1], close: 1 }],
  };
  const first = here.species[0].plan,
    plan = { ...first, skin: { ...first.skin, kind } },
    laid = { vertices: 3, data: new Float32Array(12) };
  return new Creature(
    { plan, body: body as unknown as Body, laid },
    { ground, scene: new T.Group(), place: { ...at, heading: 0 }, skin: createSkin({ light, renderer, plan, laid }) },
  );
}
async function later() {
  await heat?.warm?.(game.warmth());
  if (self!.pose()) {
    await renderer.compileAsync(self!.one!.group, camera, scene).catch(() => {});
    self!.paint();
  }
  for (const kind of SKINS) {
    if (worn.includes(kind)) continue;
    worn.push(kind);
    const a = dummy(kind, world, 0, { x: 700, z: 700 });
    skins!.push(a);
    await renderer.compileAsync(a.group, camera, scene).catch(() => {});
    scene.add(a.group);
    for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
    scene.remove(a.group);
  }
}
const rehearse: Rehearsal = (g) =>
  aside(async () => {
    if (!rehearse.skins) {
      rehearse.skins = skins ??= worn.map((kind, i) => dummy(kind, world, i));
      for (const a of rehearse.skins) scene.add(a.group);
      await renderer.compileAsync(scene, camera);
      mark('shaders of all');
      for (const a of rehearse.skins) {
        look(a);
        await breath();
        scene.remove(a.group);
      }
    }
    if (!rehearse.stones) {
      rehearse.stones = true;
      const was: [Thing, boolean, boolean, number | undefined, T.Object3D['onBeforeShadow']][] = [],
        idle = () => {};
      scene.traverse((o: Thing) => {
        const many = o.geometry?.isInstancedBufferGeometry;
        if (
          !o.isMesh ||
          o.isSkinnedMesh ||
          !(many ? /rocks|pebbles/.test(o.parent?.name as string) : /^(pod|relic)/.test(o.material!.name))
        )
          return;
        was.push([o, o.visible, o.frustumCulled, o.geometry!.instanceCount, o.onBeforeShadow]);
        o.visible = true;
        o.frustumCulled = false;
        if (many && !o.geometry!.instanceCount) {
          o.geometry!.instanceCount = 1;
          o.onBeforeShadow = idle;
        }
      });
      camera.layers.enable(1);
      try {
        renderer.render(scene, camera);
      } finally {
        camera.layers.disable(1);
        for (const [o, visible, culled, count, before] of was) {
          o.visible = visible;
          o.frustumCulled = culled;
          o.onBeforeShadow = before;
          if (count !== undefined) o.geometry!.instanceCount = count;
        }
      }
      await breath();
    }
    const hand = (up: number) => {
      for (let i = 0; i < 40; i++)
        tool.update(0.05, { speed: 0, crouch: 0, turn: { x: 0, y: 0 }, raise: up, storm: 0 });
    };
    hand(1);
    g.draw(1 / 60);
    await breath();
    hand(0);
    for (const r of rides?.list ?? []) {
      camera.position.set(r.pos.x + 9, r.pos.y + 3, r.pos.z + 6);
      camera.lookAt(r.pos);
      camera.updateMatrixWorld();
      r.update(1 / 60, null);
      renderer.render(scene, camera);
      await breath();
    }
    if (rides?.list.length) {
      rides.list[0].view(camera, 1 / 60, { seat: 0, yaw: 0, pitch: 0 });
      renderer.render(scene, camera);
      rides.list[0].leave();
      await breath();
    }
    if (drones && !rehearse.drones) {
      rehearse.drones = true;
      await drones.rehearse(camera, () => renderer.render(scene, camera), breath);
    }
    if (!rehearse.storm) {
      rehearse.storm = true;
      storm.start({ from: 4.75, warn: 2, hold: 6 });
      for (let i = 0; i < 6; i++) {
        storm.update(1, camera.position);
        g.draw(1 / 60);
        await breath();
      }
      storm.flash?.(0.01, 0, 0);
      storm.update(0.1, camera.position);
      g.draw(1 / 60);
      storm.clear();
      await breath();
    }
  });
const meet = (g: Game) =>
  aside(async () => {
    for (const h of g.herds)
      for (const m of h.members) {
        look(m.a);
        await breath();
      }
    const a = g.minds[0]?.a;
    if (a) {
      plate(a, { renderer, scene, sun: world.sun.direction, draw: (c) => renderer.render(scene, c) });
      await breath();
      a.skin.scan!.y = 0.3;
      g.draw(1 / 60);
      await breath();
      a.skin.scan!.y = 0;
    }
  });
game = await arrive(here);
bar.style.transform = 'scaleX(1)';

let loud = !film && !ask.has('bot') && !ask.has('mute');
function wakeAudio() {
  if (!document.hidden && !paused && loud && audio && audio.c.state !== 'running' && audio.c.state !== 'closed')
    void audio.c.resume().catch(() => {});
}
function listen(on = !loud, start = game.state !== 'title') {
  if (on && start && !audio) {
    const c = new AudioContext(),
      out = c.createGain();
    c.addEventListener('statechange', wakeAudio);
    out.gain.value = 0;
    const steps = new Sound(c, out);
    out.connect(c.destination);
    audio = { c, out, steps, voices: new Voices(c, steps.out) };
    storm.sound(c, steps.out);
    pod.sound(c, steps.out);
    tool.sound(c, steps.out);
    opening!.listen(c, steps.out, () => steps.wind(0, 0.05));
    heat?.sound(c, steps.out);
    for (const r of rides?.list ?? []) r.sound(c, steps.out);
    drones?.sound(c, steps.out);
  }
  loud = on;
  if (audio) {
    void audio.c.resume();
    audio.out.gain.setTargetAtTime(on ? 1 : 0, audio.c.currentTime, 0.15);
  }
  game.sounds = audio;
  for (const b of [$('#sound'), $('#sound2')]) {
    b.textContent = on ? 'Sound on' : 'Sound off';
    b.setAttribute('aria-pressed', on as boolean | string as string);
  }
}
listen(loud, false);
if (!film) void ahead();

const kept = ((): Kept => {
  try {
    const v = JSON.parse(localStorage.getItem('alien valley') ?? '{}') as Kept | null;
    return v && typeof v === 'object'
      ? Object.fromEntries(Object.entries(v).filter(([, n]) => Number.isInteger(n) && n > 0 && n <= 8))
      : {};
  } catch {
    return {};
  }
})();
function count() {
  const all = Object.values(kept),
    n = all.reduce((a, b) => a + b, 0);
  $('#kept').textContent =
    `Valley ${number}.` +
    (n ? ` Your guide holds ${n} kinds from ${all.length} valley${all.length > 1 ? 's' : ''}.` : '');
}
const keep = (g: Game) => {
  g.onSight = (k) => {
    const id = `${g.valley.number} ${k.form}`;
    if (!film && !profile.veiled.includes(id)) {
      profile.veiled.push(id);
      profile.save();
    }
  };
  g.onStore = (n) => {
    if (film || n <= (kept[g.valley.number] ?? 0)) return;
    kept[g.valley.number] = n;
    self?.tell();
    try {
      localStorage.setItem('alien valley', JSON.stringify(kept));
    } catch {}
    count();
  };
};
keep(game);
count();

const lines = touch
  ? 'Left thumb walks, right thumb looks.'
  : [
      ['W A S D', 'walk'],
      ['Shift', 'run'],
      ['C', 'crouch'],
      ['E', 'door, crawler'],
      ['Q', 'heat view'],
      ...(drones ? [['R', 'cloak']] : []),
      ['Tab', 'guide'],
      ['', 'left button scans'],
    ]
      .map(
        ([k, what]) =>
          `<span>${k
            .split(' ')
            .filter(Boolean)
            .map((k) => `<kbd>${k}</kbd>`)
            .join('')} ${what}</span>`,
      )
      .join(' ');
$('#keysline').innerHTML = lines;
const play = () => {
  paused = game.resting = false;
  void audio?.c.resume();
  hud.pause.set(false);
  input.on = true;
  if (!touch) input.lock();
};
const rest = () => {
  if ((game.state !== 'play' && !opening!.flying) || paused || auto) return;
  paused = game.resting = true;
  if (opening!.flying) void audio?.c.suspend();
  $('#pause h2').textContent = net.crowded ? 'The valley goes on' : 'Paused';
  input.on = false;
  input.drop();
  input.free();
  hud.pause.set(true);
  hud.all.set(false);
  hud.pads.set(false);
};
function stepOut() {
  if (game.state !== 'title' || !game.ready || opening!.flying) return;
  if (!opening!.start()) game.begin();
  play();
  listen(loud, true);
}
$('#go').onclick = stepOut;
$('#on').onclick = play;
$('#sound').onclick = $('#sound2').onclick = () => listen();
$('#stay').onclick = () => {
  game.state = 'play';
  play();
};
async function elsewhere() {
  if ((elsewhere as Busy).busy) return;
  (elsewhere as Busy).busy = true;
  input.on = false;
  input.free();
  $('#waitText').textContent = 'Flying to another valley';
  bar.style.transform = 'scaleX(.1)';
  $('#veil').classList.remove('gone');
  await new Promise((r) => setTimeout(r, 1250));
  opening!.finish();
  const old = game;
  if (old.seat) old.getOut(true);
  old.gloves?.dispose();
  old.lookWarm(false);
  old.gone = true;
  number++;
  storm.clear();
  old.empty();
  old.finds.dispose();
  for (const j of old.grown.values())
    if (j.ready) {
      j.ready.trial?.dispose();
      j.ready.base.dispose();
      j.ready.shared?.dispose();
    }
  world.clear();
  bar.style.transform = 'scaleX(.5)';
  net.leave();
  if (!film || relay) void net.join(number, { look: profile.look });
  const g = (game = await arrive(valley(number)));
  game.sounds = audio;
  keep(game);
  count();
  void Promise.resolve(g.met).then(() => {
    g.ready = true;
  });
  hud.end.set(false);
  $('#endTitle').textContent = '';
  bar.style.transform = 'scaleX(1)';
  $('#veil').classList.add('gone');
  (elsewhere as Busy).busy = false;
}
$('#other').onclick = $('#again').onclick = elsewhere;
$('#closeBook').onclick = () => {
  game.reading = false;
  play();
};
input.onFree = () => {
  if (game.reading || game.state !== 'play') return;
  rest();
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    rest();
    net.leaveScreen(true);
    if (audio?.c.state === 'running') void audio.c.suspend().catch(() => {});
    if (!auto) stopLoop();
  } else {
    net.leaveScreen(false);
    if (!auto) startLoop();
    wakeAudio();
  }
});
addEventListener('pointerdown', wakeAudio, { passive: true });
addEventListener('keydown', wakeAudio, { passive: true });
addEventListener('pagehide', (e) => {
  profile.save();
  room.leave();
  if (audio && audio.c.state !== 'closed') void audio.c.suspend().catch(() => {});
  if (e.persisted) return;
  stopLoop();
  nursery.dispose();
  if (audio && audio.c.state !== 'closed') void audio.c.close().catch(() => {});
  opening?.dispose();
  world.dispose();
});
const pad = (id: string, down: () => unknown, up?: () => void) => {
  const b = $(id);
  b.onpointerdown = (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    b.classList.add('on');
    down();
  };
  b.onpointerup = b.onpointercancel = () => {
    if (id !== '#padLow' || !input.low || game.seat) b.classList.remove('on');
    up?.();
  };
};
pad(
  '#padScan',
  () => {
    input.scanTouch = true;
  },
  () => {
    input.scanTouch = false;
  },
);
pad(
  '#padLow',
  () => {
    if (game.seat) input.brake = true;
    else input.low = !input.low;
  },
  () => {
    input.brake = false;
  },
);
pad('#padDoor', () => input.hits.push('KeyE'));
pad('#padBook', () => input.hits.push('Tab'));
pad('#padHeat', () => input.hits.push('KeyQ'));
pad('#padView', () => input.hits.push('KeyV'));
for (const [id, key] of [
  ['#padDown', 'BracketLeft'],
  ['#padUp', 'BracketRight'],
  ['#padAuto', 'Digit0'],
  ['#padLamp', 'KeyL'],
])
  pad(id, () => input.hits.push(key));
if (drones) pad('#padCloak', () => input.hits.push('KeyR'));
addEventListener('keydown', (e) => {
  if (e.code === 'KeyM' && !e.repeat) listen();
  if (e.code === 'Enter' && game.state === 'title' && document.activeElement === document.body) $('#go').click();
});

let auto: Bot | null = ask.has('bot') ? new Bot(game) : null;
const nothing: Keys = { x: 0, z: 0, turnX: 0, turnY: 0, hits: [] };
self = new Explorer({
  profile,
  hud,
  people,
  renderer,
  scene,
  camera,
  world,
  net,
  kept,
  game: () => game,
  valleys: () => Object.keys(kept).length,
  open(on) {
    if (on) {
      input.on = false;
      input.free();
    }
  },
  changed(look) {
    room.dress({ look });
    if (live) {
      live.look = look;
      live.self?.set({ look });
    }
  },
});
self.who(!relay);
function step(dt: number, want: Keys | null) {
  if (contextLost) return;
  game.advance(dt, opening!.update(dt, want ?? nothing));
  self!.update(dt);
  game.draw(dt);
}
window.game = () => game;
window.parts = {
  T,
  Bot,
  plate,
  Voices,
  Sound,
  renderer,
  scene,
  camera,
  world,
  storm,
  pod,
  tool,
  hud,
  input,
  valley,
  listen,
  rides,
  heat,
  people,
  drones,
  net,
  room,
  profile,
  self,
  opening,
};
if (film) {
  window.step = step;
  window.ready = true;
} else {
  const g = game;
  void Promise.resolve(g.met).then(() => {
    g.ready = window.ready = true;
    mark('button');
  });
  step(1 / 60, nothing);
  mark('first picture');
  $('#veil').classList.add('gone');
  nursery.limit = Infinity;
  nursery.next();
  void Promise.resolve(g.met).then(later);
  let slow = 0,
    count = 0,
    late = 0,
    calm = 0,
    tries = 0;
  const most = sharp,
    least = touch ? 0.65 : 1;
  loop = (t) => {
    if (contextLost) return;
    const raw = (t - last) / 1000;
    last = t;
    if ((elsewhere as Busy).busy) return;
    const dt = clamp(raw, 0, 0.05);
    const own = input.read(),
      want = auto && input.on ? (auto.g === game ? auto : (auto = new Bot(game))).update(dt) : own;
    const held = paused && (!net.crowded || opening!.flying);
    if (!held) game.advance(dt, opening!.update(dt, input.on ? want : nothing));
    else hud.update(dt);
    profile.count(game.stats, dt);
    self!.update(dt);
    if (game.reading && input.locked) input.free();
    if (game.state === 'end' && input.on) {
      input.on = false;
      input.free();
    }
    if (game.state === 'end' && !$('#endTitle').textContent) {
      const took = Math.round(game.took);
      $('#endTitle').textContent = 'The guide is full';
      $('#endLine').textContent =
        `All eight kinds of valley ${number}, in ${Math.floor(took / 60)} minutes ${took % 60} seconds. ${game.storms} storm${game.storms === 1 ? '' : 's'} sat out in the pod.${game.finds.kept ? ` ${game.finds.kept} of 8 things from the sand under the window.` : ''}`;
    }
    game.draw(held ? 0 : dt);
    if (!paused && raw < 0.2) {
      slow += raw;
      if (++count === 90) {
        const each = slow / 90;
        slow = count = 0;
        late = each > 0.0215 ? late + 1 : 0;
        calm = each < 0.0185 ? calm + 1 : 0;
        if (late === 2 && sharp > least) {
          sharp = Math.max(least, sharp * 0.85);
          late = 0;
          tries++;
          size();
        } else if (calm === 12 && sharp < most && tries < 3) {
          calm = 0;
          sharp = Math.min(most, sharp / 0.85);
          size();
        }
      }
    }
  };
  if (!document.hidden || auto) startLoop();
}
