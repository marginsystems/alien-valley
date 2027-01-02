import { thrift } from '../animal/thrift.ts';
import * as T from 'three';
import { Creature } from '../animal/creature.ts';
import { startWildlife } from '../animal/wildlife.ts';
import { seeded, clamp, lerp, smooth } from '../animal/random.ts';
import { shift } from '../ride/plan.ts';
import { Boarding } from '../ride/boarding.ts';
import { makeGloves } from '../ride/hands.ts';
import { Herd, Mind } from './herd.ts';
import { Far } from './far.ts';
import { Player } from './player.ts';
import { Scanner } from './scan.ts';
import { plate } from './plate.ts';
import { Tremor } from './tremor.ts';
import { Finds } from './finds.ts';
import { words, weight, metres, mph } from './valley.ts';
import { heard } from '../sound.ts';
import { DOOR, HULL, PANE } from '../pod/plan.ts';
import type { Form, Random, StepEvent } from '../animal/types.ts';
import type { Walker } from '../animal/walker.ts';
import type { Drones } from '../drone/index.ts';
import type { Heat, HeatView } from '../heat/types.ts';
import type { Together } from '../net/together.ts';
import type { BodyState, Course, Goal, Other, SeatAt, Sky } from '../net/types.ts';
import type { Explorer, Look, People } from '../people/types.ts';
import type { Pod } from '../pod/types.ts';
import type { Ride } from '../ride/types.ts';
import type { Skin } from '../skin/types.ts';
import type { Stage } from '../opening/host.ts';
import type { Sound } from '../sound.ts';
import type { StormRoom } from '../storm/types.ts';
import type { Tool, ToolView } from '../tool/types.ts';
import type { Circle, Ground, Place, Point, Point3, World } from '../world/types.ts';
import type { Find } from './finds.ts';
import type {
  Animal,
  Birth,
  Call,
  GameStorm,
  HerdPlace,
  Home,
  Job,
  Keys,
  Kind,
  Make,
  Move,
  Passer,
  Raised,
  Resident,
  Threat,
  Valley,
  You,
} from './types.ts';
import type { Hud, Page, Tag } from './ui.ts';
import type { Voices } from './voice.ts';

const FIRST = 170,
  REST = 180,
  KNOW = 7,
  WARN = 56,
  HOLD = 32,
  AIR = 15;
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

export interface Sounds {
  c: BaseAudioContext;
  out: GainNode;
  steps: Sound;
  voices: Voices;
}
export interface GameOptions {
  renderer?: T.WebGLRenderer;
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  world: World;
  storm: GameStorm;
  pod: Pod;
  tool: Tool;
  valley: Valley;
  place: Home;
  make: Make;
  hud?: Hud;
  rides?: { list: Ride[] } | null;
  heat?: Heat | null;
  people?: People | null;
  drones?: Drones | null;
  seed?: number;
}
type Gloves = ReturnType<typeof makeGloves>;
type Arrival = Pick<Birth, 'young' | 'id'> & { id: number; passer?: boolean };
interface Spotted {
  cost: number;
  x: number;
  z: number;
}

export const facts = (s: Pick<Kind, 'plan'>): string =>
  `${words(s.plan.legs)} legs, ${metres(s.plan.height)} at the hip, ${weight(s.plan.mass)}, up to ${mph(s.plan.top)}`;

export class Game {
  declare renderer?: T.WebGLRenderer;
  declare scene: T.Scene;
  declare camera: T.PerspectiveCamera;
  declare world: World;
  declare storm: GameStorm;
  declare pod: Pod;
  declare tool: Tool;
  declare valley: Valley;
  declare make: Make;
  declare hud?: Hud;
  declare heat: Heat | null;
  declare people: People | null;
  declare drones: Drones | null;
  declare home: Home;
  declare solid: Ground;
  declare ground: Ground;
  declare r: Random;
  declare player: Player;
  declare scanner: Scanner;
  declare minds: Mind[];
  declare herds: Herd[];
  declare passers: Passer[];
  declare grown: Map<string, Job>;
  declare found: Map<Kind, Page>;
  declare sights: Map<Kind, Page>;
  declare stored: Set<Kind>;
  declare known: Set<Kind>;
  declare told: Set<string>;
  declare sounds: Sounds | null;
  declare state: 'title' | 'play' | 'end';
  declare time: number;
  declare wave: number;
  declare next: number;
  declare sky: Threat | null;
  declare air: number;
  declare black: number;
  declare queue: (() => void)[];
  declare shut: boolean;
  declare storms: number;
  declare you: You;
  declare lit: number;
  declare lamp: number;
  declare rides: Ride[];
  declare seat: SeatAt | null;
  declare head: { yaw: number; pitch: number };
  declare chase: boolean;
  declare lamps: boolean;
  declare stats: { steps: number; drive: number; storms: number };
  declare nextId: number;
  declare net: Together | null;
  declare crowd: You[];
  declare overs: number;
  declare finds: Finds;
  declare far: Far;
  declare inside: number;
  declare exposed: number;
  declare turning: number;
  declare since: number;
  declare passed: number;
  declare rushIn: number;
  declare took: number;
  declare faint: number;
  declare showKeys: number;
  declare aimedFor: number;
  declare lost: Kind[];
  declare ready?: boolean;
  declare gone?: boolean;
  declare resting?: boolean;
  declare dressing?: boolean;
  declare reading?: boolean;
  declare leaving?: boolean;
  declare boarded?: boolean;
  declare pressing?: boolean;
  declare trouble?: boolean;
  declare called?: boolean;
  declare swapped?: boolean;
  declare eased?: boolean;
  declare bared?: boolean | 0;
  declare wide?: number;
  declare look?: Look;
  declare met?: Promise<void>;
  declare self?: Explorer | null;
  declare gloves?: Gloves;
  declare climb?: Boarding | null;
  declare fresh?: Animal | null;
  declare picked?: Find | null;
  declare welcome?: Partial<Record<Form, Point>> | null;
  declare opening?: Stage | null;
  declare unarmed?: boolean;
  declare wildlife?: ReturnType<typeof startWildlife>;
  declare tremor?: Tremor;
  declare birth?: number;
  declare gear?: number;
  declare idle?: number;
  declare cover?: number;
  declare from?: number;
  declare day?: number;
  declare dark?: number;
  declare lastShape?: number;
  declare odd?: number;
  declare ajar?: number;
  declare asked?: number;
  declare boardIn?: number;
  declare side?: number;
  declare reach?: number;
  declare lens?: number;
  declare lean?: number;
  declare aimed?: Animal | null;
  declare board2?: SeatAt | null;
  declare doorAt?: Home;
  declare cabin?: StormRoom;
  declare podRoom?: StormRoom;
  declare hot?: Required<HeatView>;
  declare planes?: T.Frustum;
  declare spot?: T.Sphere;
  declare ball?: T.Sphere;
  declare mat?: T.Matrix4;
  declare tagged?: Tag[];
  declare at2?: T.Vector3;
  declare mark?: T.Vector3;
  declare focus?: T.Vector3;
  declare tmp?: T.Vector3;
  declare tmp2?: T.Vector3;
  declare circles?: Circle[];
  declare sight?: Animal[];
  declare quick?: (kind: Kind) => boolean;
  declare onStore?: (stored: number) => void;
  declare onSight?: (kind: Kind) => void;
  constructor({
    renderer,
    scene,
    camera,
    world,
    storm,
    pod,
    tool,
    valley,
    place,
    make,
    hud,
    rides = null,
    heat = null,
    people = null,
    drones = null,
    seed = 5,
  }: GameOptions) {
    Object.assign(this, {
      renderer,
      scene,
      camera,
      world,
      storm,
      pod,
      tool,
      valley,
      make,
      hud,
      heat,
      people,
      home: place,
    });
    const g = (this.solid = world.ground);
    this.ground = {
      ...g,
      stone: (x: number, z: number) => {
        for (const c of pod.solid) if (Math.hypot(x - c.x, z - c.z) < c.r + 0.9) return 5;
        for (const m of this.rides) {
          if (Math.hypot(x - m.pos.x, z - m.pos.z) < 7)
            for (const c of m.solid) if (Math.hypot(x - c.x, z - c.z) < c.r + 0.7) return 5;
        }
        return g.stone?.(x, z) ?? 0;
      },
    };
    this.r = seeded(seed ^ (valley.number * 101));
    this.player = new Player(g, place);
    this.player.pod = pod;
    this.scanner = new Scanner(g);
    this.scanner.wall = (e, f) => this.wall(e, f);
    this.minds = [];
    this.herds = [];
    this.grown = new Map();
    this.found = new Map();
    this.stored = new Set();
    this.known = new Set();
    this.sounds = null;
    this.state = 'title';
    this.time = 0;
    this.wave = 0;
    this.next = FIRST;
    this.sky = null;
    this.air = 1;
    this.black = 0;
    this.queue = [];
    this.passers = [];
    this.shut = true;
    this.storms = 0;
    this.you = { x: 0, y: 0, z: 0, vx: 0, vz: 0, speed: 0, crouch: 0, hidden: true };
    this.told = new Set();
    this.lit = 0;
    this.lamp = 0;
    this.rides = rides?.list ?? [];
    this.seat = null;
    this.head = { yaw: 0, pitch: 0 };
    this.chase = false;
    this.lamps = false;
    this.sights = new Map();
    this.stats = { steps: 0, drive: 0, storms: 0 };
    this.nextId = 0;
    this.net = null;
    this.crowd = [this.you];
    this.overs = 0;
    this.player.place(pod.stand, 0);
    this.player.yaw = pod.stand.heading;
    pod.door(false);
    this.finds = new Finds(this);
    this.far = new Far({ ground: g, home: place, seed: valley.number * 977 + 3 });
    this.drones = drones;
    drones?.settle(this);
  }

  kindsOf(wave: number): Kind[] {
    return this.valley.species.filter((s) => s.wave <= wave);
  }
  keyOf(kind: Kind, young?: boolean): string {
    return (kind.veiled ? 'veiled ' : '') + kind.form + (young ? ' young' : '');
  }
  body(kind: Kind, young = false): Job {
    const key = this.keyOf(kind, young);
    let job = this.grown.get(key);
    if (job) return job;
    job = (
      this.make.grow(kind.seed, {
        ...(kind.wish ?? { form: kind.form, coat: kind.coat }),
        ...(young ? { young: 0.48 } : {}),
      }) as Promise<Raised>
    ).then((g) => {
      g.base = this.make.skin({ plan: g.plan, laid: g.laid });
      job!.ready = g;
      void this.meet(g);
      return g;
    });
    this.grown.set(key, job);
    return job;
  }
  meet(g: Raised): Promise<unknown> | undefined {
    if (!this.renderer) return;
    const a = new Creature(g, {
      ground: this.ground,
      scene: new T.Group(),
      place: { x: 0, z: 0, heading: 0 },
      skin: this.make.skin({ plan: g.plan, twin: g.base as Skin }),
    });
    a.wear.keep = true;
    g.trial = a;
    a.skin.ready?.(a.mesh.geometry);
    return this.renderer.compileAsync(a.group, this.camera, this.scene).catch(() => {});
  }
  async prepare(wave: number): Promise<void> {
    const s = this.valley.species.filter((s) => s.wave === wave),
      jobs = s.map((k) => this.body(k));
    for (const k of s) if (k.young) jobs.push(this.body(k, true));
    await Promise.all(jobs);
  }
  born(kind: Kind, at: Place, birth: Birth & { herd: Herd }): Mind | null;
  born(kind: Kind, at: Place, birth?: Birth & { herd?: null }): Resident | null;
  born(kind: Kind, at: Place, { young = false, herd, id = this.freeId() }: Birth = {}): Resident | Mind | null {
    const g = this.grown.get(this.keyOf(kind, young))?.ready;
    if (!g) return null;
    if (herd) this.solid.free?.(at, 1 + (g.plan.gap * (g.plan.pairs - 1) + g.plan.front + g.plan.rear) * 0.5);
    const n = seeded(this.valley.number * 4099 + id * 31).int(1, 1e6),
      plan = { ...g.plan, seed: g.plan.seed + n, skin: { ...g.plan.skin, seed: g.plan.skin.seed + (n % 997) } };
    const a: Resident = new Creature(Object.assign(g, {}), {
      ground: this.ground,
      scene: this.scene,
      place: at,
      skin: this.make.skin({ plan, twin: g.base as Skin }),
    });
    a.wear.keep = true;
    a.walker.random = seeded(n);
    a.onStep = (c, e) => this.hear(c, e);
    if (kind.veiled && this.heat) {
      this.heat.veil(a);
      if (this.renderer) {
        const compiled = this.renderer.compileAsync(a.group, this.camera, this.scene);
        a.group.visible = false;
        void compiled.catch(() => {}).then(() => (a.group.visible = true));
      }
    }
    if (!herd) {
      a.id = id;
      return a;
    }
    const m = herd.add(a, young);
    m.id = id;
    m.onCall = (mind, what) => this.cry(mind, what);
    m.onHit = () => (m.you?.who ? this.net?.hit(m.you.who, m) : this.struck(m));
    this.minds.push(m);
    return m;
  }
  freeId(): number {
    const used = (i: number) => this.minds.some((m) => m.id === i) || this.passers.some((m) => m.id === i);
    do this.nextId = (this.nextId + 1) & 4095;
    while (used(this.nextId));
    return this.nextId;
  }
  settle(kind: Kind, at: HerdPlace): Herd {
    const h = new Herd(kind, this.ground, at, this.r.int(1, 1e9));
    this.herds.push(h);
    const g = this.grown.get(this.keyOf(kind))?.ready;
    if (!g) return h;
    const wide = (g.plan.gap * (g.plan.pairs - 1) + g.plan.front + g.plan.rear) * 0.8 + 1.4;
    for (let i = 0; i < kind.many + kind.young; i++) {
      let x = at.x,
        z = at.z,
        turn = this.r.range(0, 6.28);
      const young = i >= kind.many;
      if (kind.file) {
        const p = { x: 0, z: 0 },
          q = { x: 0, z: 0 },
          k = h.k - (h.way * i * wide * 1.35) / 270;
        h.go(k, p);
        h.go(k + h.way * 0.004, q);
        x = p.x;
        z = p.z;
        turn = Math.atan2(q.x - p.x, q.z - p.z);
      } else if (i) {
        const best = { d: -1 } as { d: number; u: number; v: number };
        for (let t = 0; t < 14; t++) {
          const a = this.r.range(0, 6.28),
            l = young ? wide * 0.8 : wide * this.r.range(1, 1.9 + i * 0.3),
            u = at.x + Math.sin(a) * l,
            v = at.z + Math.cos(a) * l;
          let d = 1e9;
          for (const m of h.members) d = Math.min(d, Math.hypot(m.w.x - u, m.w.z - v));
          d -= this.ground.stone(u, v) > 0.25 ? 20 : 0;
          if (d > best.d && (d > wide * 0.8 || best.d < 0)) Object.assign(best, { d, u, v });
        }
        x = best.u;
        z = best.v;
      }
      this.queue.push(() => this.born(kind, { x, z, heading: turn }, { young, herd: h }));
    }
    return h;
  }
  populate(wave: number): void {
    const s = this.kindsOf(wave),
      { x, z, heading } = this.home;
    const list = wave === 0 ? s : [...s.filter((k) => !this.known.has(k)), ...s.filter((k) => this.known.has(k))];
    let many = 0;
    const at: Spotted[] = [],
      out: [Kind, HerdPlace][] = [];
    if (wave === 0)
      for (const [form, turn, far] of [
        ['grazer', 2.9, 21],
        ['strider', -0.52, 17],
        ['crab', 1.4, 32],
      ] as const) {
        const k = s.find((k) => k.form === form);
        if (k) {
          const there = { x: x + Math.sin(heading + turn) * far, z: z + Math.cos(heading + turn) * far };
          out.push([k, this.welcome?.[form] ?? there]);
        }
      }
    else
      for (const k of list) {
        if (many + k.many + k.young > 13 && this.known.has(k)) continue;
        many += k.many + k.young;
        let best: Spotted | null = null;
        const p = { x: 0, z: 0 };
        for (let i = 0; i < 60; i++) {
          this.ground.path(this.r.next(), p);
          const d = Math.hypot(p.x - x, p.z - z);
          let cost =
            Math.abs(d - (k.form === 'giant' ? 38 : 27)) * 0.1 +
            (d < 15 ? 9 : 0) +
            (Math.max(Math.abs(p.x), Math.abs(p.z)) > this.ground.half - 14 ? 5 : 0);
          for (const o of at) cost += Math.max(0, 17 - Math.hypot(o.x - p.x, o.z - p.z));
          if (!best || cost < best.cost) best = { cost, x: p.x, z: p.z };
        }
        at.push(best!);
        out.push([k, best!]);
      }
    for (const [k, p] of out) this.settle(k, p);
    void this.haunt();
    this.bared = this.finds.lay(wave) && wave > 0;
  }
  haunt(): Promise<void[]> {
    const { x, z } = this.home;
    return Promise.all(
      this.valley.kinds
        .filter((k) => k.veiled)
        .map((k) =>
          this.body(k).then(() => {
            if (this.gone || this.minds.some((m) => !m.departing && m.kind === k) || (this.net && !this.net.leads))
              return;
            const p = { x: 0, z: 0 };
            let best: Spotted | null = null;
            for (let i = 0; i < 40; i++) {
              this.ground.path(this.r.next(), p);
              const cost = Math.abs(Math.hypot(p.x - x, p.z - z) - 34) + (this.unseen(p.x, p.z, 3) ? 0 : 50);
              if (!best || cost < best.cost) best = { cost, x: p.x, z: p.z };
            }
            this.settle(k, best!);
          }),
        ),
    );
  }
  rush(): void {
    const { x, z } = this.sky as Point,
      half = this.r.range(-6, 6),
      at = (d: number) => ({ x: x * d, z: z * d }),
      forms: [Form, number][] =
        this.wave === 0
          ? [
              ['grazer', 11],
              ['strider', 6],
            ]
          : [
              ['runner', 12],
              ['grazer', 6],
              ['strider', 3],
            ],
      herds = forms.map(([f, n]): [Kind, Herd, number] => {
        const k = this.valley.species.find((s) => s.form === f)!,
          h = new Herd(k, this.ground, at(150), 5);
        this.herds.push(h);
        return [k, h, n];
      });
    const from = clamp(Math.max(...this.crowd.map((y) => y.x * x + y.z * z)) + 75, 168, 212);
    const line: [Kind, Herd, boolean][] = [];
    for (const [k, h, n] of herds) for (let i = 0; i < n + (k.young ? 3 : 0); i++) line.push([k, h, i >= n]);
    line.forEach(([k, h, young], i) => {
      const lane = half + ((i % 7) - 3) * 4.4 + this.r.range(-1.6, 1.6),
        back = from + Math.floor(i / 7) * 8 + this.r.range(-3, 3),
        px = x * back + z * lane,
        pz = z * back - x * lane;
      this.queue.push(() => {
        if (!this.sky || this.sky.stay) return;
        const m = this.born(k, { x: px, z: pz, heading: Math.atan2(-x, -z) }, { young, herd: h });
        if (m) {
          m.do = 'storm';
          m.heads = 60;
          m.own = this.r.range(0.92, 1.06);
          m.angle = this.r.range(0, 0.9);
          m.w.v = m.a.plan.trot;
          m.w.free = true;
        }
      });
    });
  }
  unseenAnimal(m: Animal): boolean {
    const { w, a } = m;
    if (this.unseen(w.x, w.z, a.size * 1.3)) return true;
    if (this.heat?.on || this.storm.phase !== 'here') return false;
    const p = this.camera.position;
    return (
      Math.hypot(p.x - w.x, p.z - w.z) > 120 + a.size * 2 &&
      this.storm.at(p.x, p.z) > 0.95 &&
      this.storm.at(w.x, w.z) > 0.95
    );
  }
  depart(m: Mind): void {
    m.departing = true;
    m.w.free = true;
    m.w.near = 0;
    m.w.want.gaze = null;
    m.w.want.turn = m.w.want.low = 0;
    m.w.want.speed = Math.max(m.a.plan.walk, m.w.v);
  }
  empty(changing = false): void {
    if (this.gone) this.wildlife?.dispose();
    for (let i = this.minds.length - 1; i >= 0; i--) {
      const m = this.minds[i];
      if (!changing || this.unseenAnimal(m)) this.lose(m);
      else this.depart(m);
    }
    if (!changing) for (const m of [...this.passers]) this.lose(m);
    this.herds = [];
    this.queue = [];
  }

  hear(a: Creature, e: StepEvent): void {
    const far = Math.hypot(e.x - this.player.pos.x, e.z - this.player.pos.z),
      m = a.plan.mass;
    if (m > 9000)
      this.player.shake = Math.max(
        this.player.shake,
        clamp(m / 90000, 0.3, 1.1) * e.force * clamp(1.15 - far / 34, 0, 1),
      );
    if (this.sounds && far < 90)
      this.sounds.steps.step({
        ...heard(a, e, this.camera, this.player.eye),
        quiet: this.inside > 0.5 ? 0.35 : 1,
        wet: this.ground.deep(e.x, e.z),
      });
  }
  cry(mind: Mind, what: Call): void {
    this.net?.cry(mind, what);
    if (!this.sounds) return;
    const a = mind.a,
      to = (this.tmp ??= new T.Vector3()).copy(a.focus).sub(this.player.eye),
      far = to.length(),
      s = Math.sin(this.player.yaw),
      c = Math.cos(this.player.yaw);
    this.sounds.voices.call({
      plan: a.plan,
      what,
      far: far * (this.inside > 0.5 ? 2.2 : 1),
      pan: (to.z * s - to.x * c) / Math.max(1, far),
      young: mind.young,
    });
  }
  struck(mind: { w: { yaw: number }; kind: Kind | null }): void {
    const p = this.player,
      w = mind.w,
      l = 5.5;
    p.push = { x: Math.sin(w.yaw) * l, z: Math.cos(w.yaw) * l };
    p.down = 1.5;
    p.shake = 1.3;
    p.vDip -= 2.2;
    this.say('It ran you down. Back off when one lowers its head.', 5, 'struck');
    if (mind.kind) this.scanner.shares.delete(mind.kind);
  }

  say(text: string, secs: number, once?: string): void {
    if (once) {
      if (this.told.has(once)) return;
      this.told.add(once);
    }
    this.hud?.tell(text, secs);
  }

  begin(place: Home | null = null): void {
    if (this.renderer) this.wildlife ??= startWildlife(this);
    this.state = 'play';
    this.time = 0;
    this.doorAt = this.home;
    if (place) this.player.place(place, 0);
    else {
      if (this.storm.phase !== 'here') {
        this.shut = false;
        this.pod.door(true);
        this.net?.door(true);
      }
      this.player.yaw = this.pod.stand.heading;
      this.turning = 1.6;
    }
    this.prepare(1)
      .then<unknown>(() => thrift.on || this.prepare(2))
      .then(() => this.world.prepareDay?.(1))
      .catch(() => {});
  }
  toggleDoor(): void {
    this.shut = !this.shut;
    this.pod.door(!this.shut);
    this.tool.click?.();
    this.net?.door(!this.shut);
  }
  doorFrom(open: boolean, o?: Other): void;
  doorFrom(open: boolean): void {
    this.ajar = 0;
    if (this.shut === !open || this.state === 'title') return;
    this.shut = !open;
    this.pod.door(open);
  }
  atDoor(): boolean {
    const p = this.player.pos,
      { x, z, heading } = this.home,
      dx = p.x - (x + Math.sin(heading) * 1.7),
      dz = p.z - (z + Math.cos(heading) * 1.7);
    return this.inside > 0.5 || Math.hypot(dx, dz) < 3.2;
  }

  advance(dt: number, want: Keys | null): void {
    if (!(dt > 1e-5)) return;
    const { player: p, pod, storm, scanner: s, tool, you } = this;
    this.time += dt;
    const play = this.state === 'play';
    if (this.fresh) {
      const m = this.fresh;
      this.fresh = null;
      this.keep(m);
    } else if (this.picked) {
      const f = this.picked;
      this.picked = null;
      this.show2(f);
    }
    if (this.queue.length && (this.birth = (this.birth ?? 0) - dt) <= 0) {
      this.queue.shift()!();
      this.birth = 0.12;
    }

    if (this.climb?.step(dt)) this.climb = null;
    if (want && play && !this.seat && !this.climb) {
      const slow = 1 / (this.heat?.zoom ?? 1);
      p.look(want.turnX * slow, want.turnY * slow);
      if (this.turning > 0) {
        this.turning -= dt;
        if (want.turnX || want.turnY || want.z) this.turning = 0;
        else {
          const k = 1 - Math.exp(-dt * 2.6),
            to = wrap(this.home.heading - p.yaw);
          p.yaw += to * k;
        }
      }
    }
    const still: Move = { x: 0, z: 0 },
      move: Move = play && !this.climb && this.black < 0.5 ? (want ?? still) : still;
    if (storm.phase === 'here' && this.exposed > 0.5) p.slow = 0.72;
    else p.slow = 1;
    const ride = this.seat && this.rides[this.seat.ride];
    this.moveRides(dt, play && !this.climb && this.black < 0.5 ? want : null);
    if (ride) this.sit(dt, ride, want, play && !this.climb);
    else {
      const was = p.walked;
      p.solids = this.bodies();
      p.update(dt, move);
      for (const m of this.rides) if (Math.hypot(m.pos.x - p.pos.x, m.pos.z - p.pos.z) < 9) m.keep(p.pos, 0.32);
      this.stats.steps += Math.max(0, p.walked - was);
    }
    this.inside = ride ? 0 : pod.inside(p.pos);
    const closed = 1 - pod.open;
    if (this.sounds)
      for (const e of p.steps)
        if (e.kind !== 'jump') {
          if (!pod.step?.(p.pos, e.force))
            this.sounds.steps.step({
              mass: 260,
              force: e.force,
              far: 1.4,
              pan: 0.1 * (e.side ?? 0),
              wet: this.ground.deep(p.pos.x, p.pos.z),
            });
        }
    for (const e of p.steps)
      if (e.kind === 'step' && this.inside < 0.1 && pod.walk((this.tmp2 ??= new T.Vector3()).copy(p.pos), 0) === null)
        this.world.step({
          x: e.x,
          y: this.solid.height(e.x, e.z),
          z: e.z,
          heading: e.heading,
          radius: 0.125,
          mass: 130,
          force: e.force * 0.7,
          toes: 0,
          toe: 0,
          side: e.side,
        });
    you.x = p.pos.x;
    you.y = p.eye.y;
    you.z = p.pos.z;
    you.vx = p.vel.x;
    you.vz = p.vel.z;
    you.speed = p.speed;
    you.crouch = p.crouch;
    you.hidden = (this.inside > 0.5 && closed > 0.4) || this.state === 'title' || (!!this.seat && this.seat.place > 0);
    you.yaw = p.yaw;
    you.heat = !!this.heat?.on;
    if (this.seat?.place === 0) this.nose(you, this.rides[this.seat.ride]);

    this.weather(dt);
    if (this.wildlife) {
      this.wildlife.update(dt, this.net?.room, storm.surge ?? null);
      this.tremor ??= new Tremor();
      const felt = this.opening?.flying ? null : this.wildlife.tremor;
      this.tremor.update(felt, this.camera, p, this.sounds?.steps, this.inside > 0.5 || !!ride);
    }
    if (this.leaving && this.seat && Math.abs(this.rides[this.seat.ride].speed) <= 0.4) this.getOut();
    if (play)
      for (const h of want?.hits ?? []) {
        if (this.climb) continue;
        if (h === 'KeyE' || h === 'Enter') {
          if (this.seat) this.getOut();
          else if (this.atDoor()) this.toggleDoor();
          else this.getIn();
        }
        if (h === 'KeyQ' && this.heat && !this.reading) this.lookWarm(!this.heat.on);
        if (h === 'KeyV' && this.seat && !this.reading) {
          this.chase = !this.chase;
          this.head.yaw = 0;
          this.head.pitch = this.chase ? 0 : -0.11;
          this.idle = 0;
        }
        if (h === 'KeyH' && this.seat && !this.reading) this.showKeys = this.showKeys > 0 ? 0 : 12;
        if (this.seat?.place === 0 && !this.reading) {
          if (h === 'KeyL') this.lamps = !this.lamps;
          this.gear = shift(this.gear ?? 0, h, this.rides[this.seat.ride].speed);
        }
        if (h === 'KeyX') this.point();
        if (h === 'Tab' || h === 'KeyG') this.reading = !this.reading;
        if (h === 'Escape' && this.reading) this.reading = false;
      }

    this.drones?.update(dt, this, want);
    if (this.heat?.on && want?.zoom) this.heat.zoom = clamp(this.heat.zoom * Math.exp(want.zoom), 1, 6);

    const lead = !this.net || this.net.leads;
    this.crowd.length = 1;
    if (this.net) for (const o of this.net.out) if (o.you) this.crowd.push(o.you);
    if (lead) {
      for (const h of this.herds) h.update(dt);
      if (this.state !== 'title' && !this.trouble) this.far.update(dt, this);
      for (const m of this.minds) if (!m.departing) m.update(dt, this.who(m), this.sky, this.minds);
      for (const w of this.passers) {
        w.w.want.speed = w.a.plan.walk;
        w.w.want.turn = clamp(wrap(w.heading - w.w.yaw) * 1.5, -1, 1);
      }
    } else {
      this.net!.follow(dt, (x, z, size) => this.unseen(x, z, size));
      for (const m of this.minds) m.voice(dt);
    }
    if (this.rides.length) this.part(dt);
    for (const m of this.minds) m.a.update(dt, this.world);
    for (const w of this.passers) w.a.update(dt, this.world);
    this.net?.update(dt);

    const dust = storm.at(p.pos.x, p.pos.z),
      done = s.update(dt, {
        eye: p.eye,
        dir: p.forward,
        minds: this.inSight(),
        want: play && move.scan && !this.reading && !this.unarmed,
        known: this.known,
        dust,
        mast: this.inside > 0.5,
        quick: (this.quick ??= (k) => this.finds.has(k)),
      });
    if (done) this.find(done);
    const press = move.scan && !this.pressing;
    this.pressing = !!move.scan;
    const out =
      play && !this.reading && !this.unarmed && this.inside < 0.5 && this.black < 0.5 && !this.seat && !this.climb;
    const taken = this.finds.update(dt, {
      eye: p.eye,
      dir: p.forward,
      on: out,
      quiet: s.on || storm.phase !== 'calm',
      take:
        out &&
        ((press && !s.target) ||
          ((want?.hits ?? []).some((h) => h === 'KeyE' || h === 'Enter') && !this.atDoor() && !this.boarded)),
    });
    this.boarded = false;
    if (taken) {
      this.picked = taken;
      tool.click?.();
    }
    if (out && this.finds.closest < 13 && storm.phase === 'calm' && this.time > 12 && !this.beside())
      this.say('The scanner ticks: something lies in the sand.', 6, 'ticks');
    if (s.on) tool.tick?.(s.share);
    if (this.inside > 0.8 && play) this.store();
    pod.update(dt, { eye: p.eye, storm: storm.at(this.home.x, this.home.z) });
    this.cover =
      (this.cover ?? 0) +
      ((ride && !this.chase && !this.climb ? 0.9 : 0) - (this.cover ?? 0)) * (1 - Math.exp(-dt * 5));
    storm.shelter = Math.max(this.inside * smooth(0.4, 0.98, closed), this.cover);
    if (ride && !this.chase && !this.climb) {
      const r = (this.cabin ??= { width: 1.9, depth: 2.7 } as StormRoom),
        l = 2.7;
      r.x = ride.pos.x + Math.sin(ride.yaw) * l;
      r.z = ride.pos.z + Math.cos(ride.yaw) * l;
      r.heading = ride.yaw;
      storm.room = r;
    } else if (this.cover < 0.05) storm.room = this.podRoom;
    this.board();
    this.show(dt, want);
  }

  inSight(): Animal[] {
    const l = (this.sight ??= []);
    l.length = 0;
    const warm = (this.heat?.amount ?? 0) > 0.5;
    for (const m of this.minds) if (warm || !m.kind.veiled) l.push(m);
    for (const m of this.passers) l.push(m);
    return l;
  }

  wall(e: Point3, f: Point3): boolean {
    const { x, z, heading } = this.home,
      base = this.home.y ?? this.solid.height(x, z),
      s = Math.sin(heading),
      c = Math.cos(heading),
      D = [1.45, 1.55],
      ex = e.x - x,
      ez = e.z - z,
      fx = f.x - x,
      fz = f.z - z,
      a = ex * s + ez * c,
      b = ex * c - ez * s,
      da = fx * s + fz * c - a,
      db = fx * c - fz * s - b,
      high = (q: number) => e.y + (f.y - e.y) * q - base;
    if (Math.abs(a) < D[0] && Math.abs(b) < D[1] && high(0) < HULL.roof) {
      const q = da > 0 ? (D[0] - a) / da : (-D[0] - a) / da,
        at = Math.abs(b + db * q),
        y = high(q);
      return !(da > 0
        ? this.pod.open > 0.5 && at < 0.62 && y < DOOR.high
        : at < 1.05 && y > PANE.low - 0.1 && y < PANE.high + 0.1);
    }
    let lo = 0,
      hi = 1;
    for (const [o, d, h] of [
      [a, da, D[0]],
      [b, db, D[1]],
    ]) {
      if (Math.abs(d) < 1e-6) {
        if (Math.abs(o) > h) return false;
        continue;
      }
      const p = (-h - o) / d,
        q = (h - o) / d;
      lo = Math.max(lo, Math.min(p, q));
      hi = Math.min(hi, Math.max(p, q));
    }
    return lo < hi && Math.min(high(lo), high(hi)) < HULL.roof;
  }

  moveRides(dt: number, want: Keys | null): void {
    const { net } = this;
    if (!this.seat || (want && (want.z || want.run))) this.leaving = false;
    this.rides.forEach((r, i) => {
      if (this.seat?.ride === i && this.seat.place === 0) {
        r.update(
          dt,
          want
            ? {
                drive: want.z,
                steer: -want.x,
                gear: this.gear,
                brake: !!want.brake || !!this.leaving,
                boost: !!want.run,
                lamps: this.lamps,
              }
            : { drive: 0, steer: 0, brake: true, lamps: this.lamps },
        );
        this.stats.drive += Math.abs(r.speed) * dt;
        return;
      }
      const o = net?.out.find((o) => o.drive?.ride === i && o.body!.seat?.place === 0);
      if (o) {
        net!.rest[i] = o.drive!.pack;
        r.follow(o.drive!.pack, dt);
      } else if (net && !net.leads && net.rest[i]) r.follow(net.rest[i], dt);
      else r.update(dt, this.opening?.wake(i) ?? null);
    });
  }
  sit(dt: number, ride: Ride, want: Keys | null, play: boolean): void {
    const { player: p, head, net } = this,
      at = ride.seat(this.seat!.place),
      slow = 1 / (this.heat?.zoom ?? 1);
    if (want && play) {
      head.yaw = clamp(head.yaw - want.turnX * slow, this.chase ? -9 : -2.6, this.chase ? 9 : 2.6);
      head.pitch = clamp(head.pitch - want.turnY * slow, -1.1, 1.1);
    }
    if (this.seat!.place === 0 && !(want?.turnX || want?.turnY)) {
      this.idle = (this.idle ?? 0) + dt;
      if (this.idle > 1.2 && Math.abs(ride.speed) > 1.5 && !this.heat?.on) {
        const k = 1 - Math.exp(-dt * 1.8);
        head.yaw += wrap(-head.yaw) * k;
        head.pitch += ((this.chase ? 0 : -0.11) - head.pitch) * k;
      }
    } else this.idle = 0;
    const v = ride.speed,
      s = Math.sin(ride.yaw),
      c = Math.cos(ride.yaw);
    p.pos.copy(ride.pos);
    p.vel.set(s * v, 0, c * v);
    p.speed = Math.abs(v);
    p.yaw = ride.yaw + head.yaw;
    p.pitch = head.pitch;
    p.eye.copy(at.eye);
    p.y = p.pos.y;
    p.steps.length = 0;
    p.air = false;
    p.moving = 0;
    p.crouch = p.low = 0;
    p.down = 0;
    p.push = null;
    p.edge = false;
    p.roll = p.nod = 0;
    p.shake = Math.max(0, p.shake - dt * 1.4);
    if (
      net &&
      this.seat!.place === 0 &&
      net.out.some((o) => o.order < net.order && o.body!.seat?.ride === this.seat!.ride && o.body!.seat.place === 0)
    ) {
      const free = this.freeSeat(this.seat!.ride);
      if (free < 0) {
        this.getOut(true);
        return;
      }
      this.seat = { ride: this.seat!.ride, place: free };
    }
  }
  nose(you: You, ride: Ride): void {
    const l = 3.6 * clamp(ride.speed, -1, 1);
    you.x += Math.sin(ride.yaw) * l;
    you.z += Math.cos(ride.yaw) * l;
  }
  part(dt: number): void {
    for (const r of this.rides)
      for (const m of this.minds) {
        const { w, a } = m;
        if (a.plan.giant || Math.hypot(w.x - r.pos.x, w.z - r.pos.z) > 8 + a.size) continue;
        let px = 0,
          pz = 0;
        for (const q of [0, 0.5, 1]) {
          const b = w.spine[Math.round(q * w.parts)].p;
          for (const c of r.solid) {
            const x = b.x - c.x,
              z = b.z - c.z,
              d = Math.hypot(x, z),
              deep = c.r + a.plan.width * 0.5 - d;
            if (deep > 0 && d > 1e-3 && deep > Math.hypot(px, pz)) {
              px = (x / d) * deep;
              pz = (z / d) * deep;
            }
          }
        }
        const deep = Math.hypot(px, pz);
        if (!deep) continue;
        const k = Math.min(1, ((Math.abs(r.speed) + 1.2) * dt) / deep);
        w.x += px * k;
        w.z += pz * k;
        if (Math.abs(r.speed) > 0.5) {
          m.fear = 1.6;
          m.knows = 1;
        }
      }
  }
  taken(i: number): number[] {
    return this.net?.out.filter((o) => o.body!.seat?.ride === i).map((o) => o.body!.seat!.place) ?? [];
  }
  freeSeat(i: number): number {
    const t = this.taken(i);
    return [0, 1, 2, 3].find((k) => !t.includes(k)) ?? -1;
  }
  beside(): SeatAt | null {
    if (this.seat || this.inside > 0.5) return null;
    for (let i = 0; i < this.rides.length; i++) {
      const n = this.rides[i].near(this.player.pos, this.taken(i));
      if (n) return { ride: i, place: n.seat };
    }
    return null;
  }
  getIn(): void {
    const b = this.beside();
    if (!b || this.finds.near || this.climb) return;
    const ride = this.rides[b.ride];
    this.side = ride.to ? Math.sign(ride.to(this.player.pos)[0]) || 1 : 1;
    if (ride.group && ride.to) this.climb = new Boarding(ride, this.side, true, this.camera);
    this.boarded = true;
    this.showKeys = 12;
    this.seat = b;
    this.gear = 0;
    this.head.yaw = 0;
    this.head.pitch = -0.11;
    this.chase = false;
    this.tool.click?.();
  }
  getOut(force = false): void {
    if (this.climb && !force) return;
    const r = this.rides[this.seat!.ride];
    if (!force && Math.abs(r.speed) > (this.seat!.place ? 1 : 0.4)) {
      if (this.seat!.place) this.say('Climb out when it is slower.', 3);
      else this.leaving = true;
      return;
    }
    this.leaving = false;
    const { out, side } = r.seat(this.seat!.place, this.side);
    this.climb = !force && r.group && side ? new Boarding(r, side, false, this.camera) : null;
    this.seat = null;
    r.leave?.();
    this.solid.free?.(out, 0.35);
    this.player.place({ x: out.x, z: out.z, heading: side ? r.yaw - (side * Math.PI) / 2 : this.player.yaw }, 0.08);
    this.boarded = true;
    this.self?.remove();
    this.self = null;
    this.gloves?.group.removeFromParent();
    this.tool.click?.();
  }
  rider(ride: Ride | null): void {
    const { player, climb } = this;
    const sleeve = this.tool.glove;
    if (climb?.ladder) {
      if (sleeve)
        (this.gloves ??= makeGloves(sleeve, climb.ride.light)).draw(climb.ride.group, climb.hands, this.look!, true);
      return;
    }
    if (!ride || (climb && !climb.atSeat)) {
      this.gloves?.group.removeFromParent();
      return;
    }
    const at = ride.seat(this.seat!.place),
      scan = this.scanner.raise > 0.05 || this.tool.group?.visible === true;
    if (this.people) {
      this.self ??= this.people.add({ name: '', look: this.look, cabin: ride.light });
      this.self.sit?.({ yaw: player.yaw, pitch: player.pitch, seat: at }, !this.chase, scan);
    }
    if (sleeve && !this.chase && at.hands)
      (this.gloves ??= makeGloves(sleeve, ride.light)).draw(ride.group, at.hands, this.look!, false, scan);
    else this.gloves?.group.removeFromParent();
  }
  lookWarm(on: boolean): void {
    if (!this.heat || this.heat.on === on) return;
    this.heat.on = on;
    this.tool.click?.();
    if (on)
      this.say(
        this.hud?.touch
          ? 'Warm things glow. Pinch to look further.'
          : 'Warm things glow. The wheel brings far things near.',
        6,
        'heat',
      );
  }
  point(): void {
    if (!this.net?.crowded) return;
    const { eye } = this.player,
      d = this.player.forward;
    let l = 2;
    const G = this.solid;
    for (; l < 200; l += l < 40 ? 0.5 : 2) if (G.height(eye.x + d.x * l, eye.z + d.z * l) > eye.y + d.y * l) break;
    const x = eye.x + d.x * l,
      z = eye.z + d.z * l;
    this.net.mark(x, G.height(x, z), z);
    this.net.marks = [...this.net.marks.filter((m) => m.o), { o: null, x, y: G.height(x, z), z, left: 6 }];
    this.tool.click?.();
  }

  bodies(): Circle[] {
    const list = (this.circles ??= []);
    let n = 0;
    const p = this.player.pos,
      put = (x: number, z: number, r: number) => {
        const o = (list[n] ??= {} as Circle);
        o.x = x;
        o.z = z;
        o.r = r;
        n++;
      };
    const add = (m: Animal) => {
      const a = m.a,
        w = a.walker;
      if (Math.hypot(w.x - p.x, w.z - p.z) > a.size * 2 + 3) return;
      if (a.plan.giant)
        for (const l of w.legs) {
          if (l.foot.y - this.solid.height(l.foot.x, l.foot.z) < 1.4) put(l.foot.x, l.foot.z, a.plan.height * 0.085);
        }
      else
        for (const q of [0, 0.5, 1]) {
          const b = w.spine[Math.round(q * w.parts)].p;
          put(b.x, b.z, a.plan.width * 0.5);
        }
    };
    for (const m of this.minds) add(m);
    for (const m of this.passers) add(m);
    list.length = n;
    return list;
  }

  weather(dt: number): void {
    const { storm, pod, player: p } = this,
      calm = storm.phase === 'calm',
      lead = !this.net || this.net.leads,
      crowded = !!this.net?.crowded;
    if (!lead) this.heed(this.net!.sky, this.net!.now() - this.net!.skyAt, dt);
    if (lead && (this.state === 'play' || (this.state === 'end' && crowded)) && calm && !this.trouble) {
      const left =
        this.minds.some((m) => !m.departing && !m.kind.veiled && !this.known.has(m.kind)) || this.queue.length;
      if (!left && !crowded && this.next > 20 && this.time > 70 && this.stored.size < 8) this.next = 20;
      this.next -= dt;
      if (this.next <= 0) {
        const a = (this.from = this.r.range(-0.35, 0.35) + 4.75);
        this.sky = { x: Math.sin(a), z: Math.cos(a) };
        this.trouble = true;
        this.since = 0;
        for (const m of this.minds) m.late = this.r.range(0.1, 0.95) * (m.place ? 1 : 0.2);
      }
    }
    if (this.trouble) {
      this.since += dt;
      if (this.since >= KNOW && !this.called) {
        this.called = true;
        storm.start({ from: this.from, warn: WARN, hold: HOLD, strength: 1 });
        this.storms++;
        this.swapped = false;
        this.passed = 0;
        this.rushIn = 9;
        const late = this.since - KNOW;
        if (late > 0.5) {
          this.hurry(late);
          this.rushIn -= late;
          this.passed = Math.max(0, late - WARN);
        }
        if (this.state === 'play') {
          this.tool.warn?.();
          this.say(
            this.storms > 1 ? 'Storm. Back to the pod.' : 'The herds know first. A storm is coming: get to the pod.',
            7,
          );
        }
        this.prepare(Math.min(2, this.storms)).catch(() => {});
      }
      if (this.called && this.rushIn > 0 && (lead || !this.net!.quiet) && (this.rushIn -= dt) <= 0 && lead) this.rush();
      if (this.called && storm.phase === 'calm') {
        this.sky = null;
        this.called = this.trouble = false;
        this.next = REST;
        this.overs = this.storms;
        if (this.bared && this.inside > 0.5) this.say('The wind has bared new things in the sand.', 6);
        this.prepare(Math.min(2, this.storms + 1))
          .then<unknown>(() => this.storms < 2 && this.world.prepareDay?.(2))
          .catch(() => {});
      }
    }
    if (!this.podRoom)
      storm.room = this.podRoom = {
        x: this.home.x,
        z: this.home.z,
        heading: this.home.heading,
        width: 3.5,
        depth: 3.5,
      };
    storm.update(dt, p.eye);
    const thick = storm.at(p.pos.x, p.pos.z),
      safe = this.seat ? 1 : this.inside * (1 - this.pod.open);
    this.exposed = thick * (1 - safe);
    if (this.state !== 'play') this.exposed = 0;
    if (lead)
      for (let i = this.minds.length - 1; i >= 0; i--) {
        const m = this.minds[i],
          w = m.w;
        const gone =
          this.sky &&
          !this.sky.stay &&
          w.free &&
          (w.x * this.sky.x + w.z * this.sky.z < -165 || (Math.hypot(w.x, w.z) > 75 && storm.at(w.x, w.z) > 0.9));
        if ((m.departing || gone) && this.unseenAnimal(m)) this.lose(m);
      }
    if (storm.phase === 'here') {
      this.passed += dt;
      if (thick > 0.85 && this.day !== Math.min(2, this.storms) && this.world.day?.(Math.min(2, this.storms)))
        this.day = Math.min(2, this.storms);
      if (lead && !this.swapped && (thick > 0.85 || (crowded && this.passed > 14)) && this.passed > 3) {
        const w = Math.min(2, this.storms),
          ready = this.valley.species
            .filter((s) => s.wave === w)
            .every(
              (s) => this.grown.get(this.keyOf(s))?.ready && (!s.young || this.grown.get(this.keyOf(s, true))?.ready),
            );
        if (ready) {
          this.swapped = true;
          this.wave = w;
          this.empty(true);
          this.populate(w);
          this.sky = { stay: true };
        }
      }
      this.dark = (this.dark ?? 0) - dt;
      const across = (q: Passer) =>
          Math.abs(
            (q.w.x - pod.stand.x) * Math.cos(pod.stand.heading) - (q.w.z - pod.stand.z) * Math.sin(pod.stand.heading),
          ),
        o = this.passers.find((q) => across(q) < 5.5);
      const giant = this.eased ? null : this.passers.find((q) => q.kind.form === 'giant' && across(q) < 11.5);
      if (giant) {
        this.eased = true;
        storm.ease?.(9);
        if (!this.known.has(giant.kind) && this.inside > 0.5)
          this.say('Something is out there. Scan it through the glass.', 6);
      }
      if (o && this.dark <= 0) {
        const { heading: h } = pod.stand,
          w = o.a.walker;
        this.dark = this.r.range(2.2, 3.4);
        storm.flash?.(1, w.x + Math.sin(h) * 20, w.z + Math.cos(h) * 20);
      }
      if (lead && this.passed > 9 && this.lastShape !== this.storms) {
        this.lastShape = this.storms;
        this.pass();
        this.eased = false;
      }
    } else if (storm.phase === 'passing' && this.sky?.stay && thick < 0.5) this.sky = null;
    if (lead)
      for (let i = this.passers.length - 1; i >= 0; i--) {
        const m = this.passers[i],
          w = m.w;
        if ((storm.phase === 'calm' || Math.hypot(w.x - this.home.x, w.z - this.home.z) > 44) && this.unseenAnimal(m))
          this.lose(m);
      }
    if (this.exposed > 0.3) {
      this.air = Math.max(0, this.air - (dt * this.exposed) / AIR);
      p.shake = Math.max(p.shake, 0.22 * this.exposed);
      const w = storm.wind;
      p.push = { x: w.x * dt * 0.1 * this.exposed, z: w.z * dt * 0.1 * this.exposed };
    } else this.air = Math.min(1, this.air + dt / 5);
    if (this.air <= 0 && !this.faint) {
      this.faint = 4.5;
      this.lost = [...this.found.keys()].filter((k) => !this.stored.has(k));
    }
    if (this.faint > 0) {
      const was = this.faint;
      this.faint -= dt;
      if (was > 2.6 && this.faint <= 2.6) {
        for (const k of this.lost) {
          this.found.delete(k);
          this.known.delete(k);
        }
        this.finds.lose();
        if (this.seat) this.getOut(true);
        this.shut = true;
        this.pod.door(false);
        this.net?.door(false);
        this.pod.slam?.();
        p.place(this.pod.stand, 0);
        this.air = 1;
        this.say(
          this.lost.length
            ? `The pod pulled you in. ${words(this.lost.length)} scan${this.lost.length > 1 ? 's' : ''} lost.`
            : 'The pod pulled you in just in time.',
          6,
        );
      }
      this.black += ((this.faint > 2 ? 1 : 0) - this.black) * (1 - Math.exp(-dt * (this.faint > 2 ? 3.2 : 1.6)));
      if (this.faint <= 0) {
        this.faint = 0;
      }
    } else this.black = Math.max(0, this.black - dt);
    if (
      storm.phase === 'here' &&
      this.inside > 0.8 &&
      !this.shut &&
      thick > 0.5 &&
      !this.net?.out.some(
        (o) =>
          o.at && !o.at.seat && pod.inside(o.at) < 0.5 && Math.hypot(o.at.x - this.home.x, o.at.z - this.home.z) < 11,
      )
    ) {
      this.shut = true;
      this.pod.door(false);
      this.net?.door(false);
    }
  }
  pass(): void {
    const list = this.storms === 1 ? ['giant'] : this.storms === 2 ? ['giant', 'strand'] : ['runner', 'giant'],
      { stand } = this.pod,
      s = Math.sin(stand.heading),
      c = Math.cos(stand.heading);
    list.forEach((form, i) => {
      const k = this.valley.species.find((x) => x.form === form)!,
        far = form === 'giant' ? 14.5 : 7,
        side = i % 2 ? -1 : 1,
        off = form === 'giant' ? 20 : 15,
        x = stand.x + s * far + c * off * side,
        z = stand.z + c * far - s * off * side,
        heading = Math.atan2(-c * side, s * side);
      const a = this.born(k, { x, z, heading });
      if (a) this.passers.push({ a, w: a.walker, id: a.id!, kind: k, do: 'pass', fear: 0, heading });
    });
  }

  arrive(kind: Kind, at: Place, goal: Arrival, done: (m: Animal | null) => void): void {
    const { young, passer, id } = goal,
      key = this.keyOf(kind, young),
      put = () => {
        if (this.gone || this.minds.some((m) => m.id === id) || this.passers.some((m) => m.id === id))
          return done(null);
        if (passer) {
          const a = this.born(kind, at, { id }),
            m: Passer | null = a && { a, w: a.walker, id, kind, do: 'pass', fear: 0, heading: at.heading };
          if (m) this.passers.push(m);
          return done(m);
        }
        let h = this.herds.find(
          (h) =>
            h.kind === kind &&
            (!h.members.length || h.members.some((m) => Math.hypot(m.w.x - at.x, m.w.z - at.z) < 60)),
        );
        if (!h) this.herds.push((h = new Herd(kind, this.ground, at, id)));
        done(this.born(kind, at, { young, herd: h, id }));
      };
    if (this.grown.get(key)?.ready) this.queue.push(put);
    else void this.body(kind, young).then(() => this.queue.push(put));
  }
  lose(m: Animal): void {
    if (this.scanner.lit === m.a) this.scanner.dark();
    if (this.scanner.target === m) this.scanner.target = null;
    for (const list of [this.minds, this.passers, m.herd?.members ?? []] as Animal[][]) {
      const i = list.indexOf(m);
      if (i >= 0) list.splice(i, 1);
    }
    m.herd?.members.forEach((a, i) => {
      a.place = i;
    });
    m.a.dispose();
  }
  inherit(sky: Sky | null): void {
    for (const h of this.herds) {
      h.members = h.members.filter((m) => !m.departing);
      h.adopt();
    }
    this.herds = this.herds.filter((h) => h.members.length);
    if (!sky) return;
    this.next = sky.next;
    this.wave = sky.wave;
    this.swapped = sky.called && this.storm.phase !== 'coming' && sky.wave === Math.min(2, sky.storms);
    if (this.swapped && this.storm.phase === 'here') this.sky = { stay: true };
    for (const m of this.minds) m.late = this.r.range(0.1, 0.95) * (m.place ? 1 : 0.2);
  }
  pose(): BodyState {
    const p = this.player,
      v = this.you;
    return {
      out: this.state !== 'title',
      air: p.air,
      scan: this.scanner.raise > 0.5,
      heat: !!this.heat?.on,
      shut: v.hidden,
      down: p.down > 0,
      seat: this.seat,
      x: p.pos.x,
      y: p.pos.y,
      z: p.pos.z,
      yaw: p.yaw,
      pitch: p.pitch,
      vx: v.vx,
      vz: v.vz,
      crouch: p.crouch,
    };
  }
  course(): Course {
    return {
      wave: this.wave,
      trouble: !!this.trouble,
      called: !!this.called,
      storms: this.storms,
      from: this.from ?? 0,
      since: this.since ?? 0,
      next: clamp(this.next, 0, 9999),
      day: this.day ?? 0,
      open: !this.shut,
    };
  }
  driver(i: number): boolean {
    return (
      (this.seat?.ride === i && this.seat.place === 0) ||
      !!this.net?.out.some((o) => o.body!.seat?.ride === i && o.body!.seat.place === 0)
    );
  }
  heed(sky: Course | null | undefined, age: number, dt: number): void {
    if (!sky) return;
    const since = sky.since + age;
    this.next = Math.max(0, sky.next - age);
    this.wave = sky.wave;
    if (sky.trouble && !this.trouble && !(sky.called && sky.storms <= this.overs)) {
      this.from = sky.from;
      this.sky = { x: Math.sin(sky.from), z: Math.cos(sky.from) };
      this.trouble = true;
      this.since = since;
      this.storms = sky.storms - (sky.called ? 1 : 0);
    } else if (sky.trouble && this.trouble && Math.abs(since - this.since) > 1.5) {
      const late = since - this.since;
      if (late > 0 && this.called) this.hurry(late);
      this.since = since;
    }
    if (!sky.trouble && !this.trouble) this.storms = this.overs = sky.storms;
    this.odd = !sky.trouble && this.trouble ? (this.odd ?? 0) + dt : 0;
    if (this.odd > 6) {
      this.storm.clear();
      this.odd = 0;
    }
    this.ajar = sky.open === this.shut ? (this.ajar ?? 0) + dt : 0;
    if (this.ajar > 1.5 && this.state !== 'title') this.doorFrom(sky.open);
    if (sky.day > (this.day ?? 0) && this.storm.phase === 'calm' && this.state === 'title' && this.asked !== sky.day) {
      this.asked = sky.day;
      Promise.resolve(this.world.prepareDay?.(sky.day))
        .then(() => {
          if (this.state === 'title' && this.world.day?.(sky.day)) this.day = sky.day;
        })
        .catch(() => {});
    }
  }
  hurry(secs: number): void {
    for (let t = secs; t > 0; t--) this.storm.update(Math.min(1, t), this.player.eye);
  }
  who(m: Mind): You {
    const c = this.crowd;
    if (c.length === 1) return (m.you = c[0]);
    let best = c[0],
      least = 1e9;
    for (const y of c) {
      if (y.hidden) continue;
      const d = Math.hypot(y.x - m.w.x, y.z - m.w.z) * (y.speed > 3.6 ? 0.6 : 1) * (y === m.you ? 0.8 : 1);
      if (d < least) {
        least = d;
        best = y;
      }
    }
    return (m.you = best);
  }
  nearest(w: Walker, goal?: Goal): Point3;
  nearest(w: Walker): Point3 {
    if (this.sky && !this.sky.stay) {
      const f = (w.afar ??= {} as Point3);
      f.x = w.x + this.sky.x * 200;
      f.y = w.head.base.y + 24;
      f.z = w.z + this.sky.z * 200;
      return f;
    }
    let best = this.you,
      least = 1e9;
    for (const y of this.crowd) {
      const d = Math.hypot(y.x - w.x, y.z - w.z);
      if (!y.hidden && d < least) {
        least = d;
        best = y;
      }
    }
    return best;
  }

  find(mind: Animal): void {
    this.known.add(mind.kind);
    this.fresh = mind;
  }
  keep(mind: Animal): void {
    this.world.weather?.still();
    const k = mind.kind,
      page = this.renderer
        ? plate(mind.a, {
            renderer: this.renderer,
            scene: this.scene,
            sun: this.world.sun.direction,
            draw: (c) => this.renderer!.render(this.scene, c),
          })
        : null;
    if (k.veiled) {
      this.sights.set(k, { page });
      this.tool.done?.();
      this.hud?.card(k, page ? this.copy(page) : new Image(), facts(k));
      this.say('Nobody has ever had one of these on a page.', 6, 'veiled');
      this.onSight?.(k);
      return;
    }
    this.found.set(k, { page, at: this.time });
    this.tool.done?.();
    this.hud?.card(k, page ? this.copy(page) : new Image(), facts(k));
    if (this.found.size === 1) this.say('Scans are safe once they are in the pod.', 6, 'store');
  }
  show2(f: Find): void {
    this.world.weather?.still();
    const known = this.known.has(f.kind),
      page = this.renderer
        ? this.finds.page(f, {
            renderer: this.renderer,
            scene: this.scene,
            sun: this.world.sun.direction,
            draw: (c) => this.renderer!.render(this.scene, c),
          })
        : null;
    f.page = page;
    this.hud?.card(
      {
        name: f.name,
        mood: known
          ? 'It belongs under the window in the pod.'
          : 'The scanner knows now what to look for, and reads this kind twice as fast.',
      },
      page ?? new Image(),
      known ? `From a ${f.kind.name}` : 'From a kind nobody has met yet',
    );
  }
  copy(page: HTMLCanvasElement): HTMLCanvasElement {
    const c = document.createElement('canvas');
    c.width = page.width;
    c.height = page.height;
    c.getContext('2d')!.drawImage(page, 0, 0);
    return c;
  }
  store(): void {
    const fresh = [...this.found.keys()].filter((k) => !this.stored.has(k)),
      things = this.finds.keep();
    if (things.length && !fresh.length)
      this.say(
        things.length > 1
          ? `${words(things.length)} things for the ledge under the window.`
          : `The ${things[0].name.toLowerCase()} goes under the window.`,
        5,
      );
    if (!fresh.length) return;
    for (const k of fresh) this.stored.add(k);
    this.tool.click?.();
    this.onStore?.(this.stored.size);
    if (this.stored.size < 8)
      this.say(
        `${words(fresh.length)} scan${fresh.length > 1 ? 's' : ''} stored. ${words(this.stored.size)} of eight.`,
        5,
      );
    if (this.stored.size === this.valley.species.length) {
      this.state = 'end';
      this.took = this.time;
    }
  }
  board(): void {
    if ((this.boardIn = (this.boardIn ?? 0) - 1) > 0) return;
    this.boardIn = 10;
    this.pod.board({
      species: this.valley.species.map((k) => ({
        name: k.name,
        legs: k.plan.legs,
        height: k.plan.height,
        found: this.stored.has(k),
        carried: this.found.has(k) && !this.stored.has(k),
        picture: this.stored.has(k) ? (this.found.get(k)?.page ?? null) : null,
      })),
      stored: this.stored.size,
      carried: this.found.size - this.stored.size,
      eta: this.storm.eta,
      from: this.from ?? 0,
      phase: this.storm.phase,
    });
  }

  show(dt: number, want: Keys | null): void {
    const { scanner: s, storm, tool, hud, player: p } = this,
      t = this.unarmed ? null : s.target,
      k = t?.kind,
      known = k && this.known.has(k),
      coming = storm.phase === 'coming',
      state: ToolView = {
        mode: 'idle',
        name: '',
        share: 0,
        far: s.far,
        legs: k?.plan.legs ?? 0,
        height: k?.plan.height ?? 0,
        count: this.found.size,
        note: `${this.found.size} of 8`,
        storm: storm.eta,
      };
    if (t) {
      state.mode = s.on ? 'scan' : known ? 'done' : 'search';
      state.name = known ? k!.name : 'Unknown';
      state.share = known ? 1 : s.share;
      state.note = known ? 'In your guide' : s.on ? 'Hold steady' : s.close ? 'Hold to scan' : 'Too far';
    }
    if (coming && !s.on && !(t && !known)) {
      state.mode = 'warn';
      state.note = 'Storm';
    }
    tool.stow?.(
      !!this.unarmed || !!this.climb || (!!this.seat && (this.chase || !(s.raise > 0.05))),
      this.climb?.ladder || (this.chase && !!this.seat) || !!this.opening?.flying,
    );
    tool.show(state);
    tool.update(dt, {
      room: hud?.padRoom?.(),
      speed: p.speed,
      crouch: p.crouch,
      turn: { x: (want?.turnX ?? 0) / Math.max(dt, 1e-3), y: (want?.turnY ?? 0) / Math.max(dt, 1e-3) },
      raise: clamp(s.raise, 0, 1.1),
      storm: this.exposed ?? 0,
    });
    if (!hud) return;
    const play = this.state === 'play' && !this.resting,
      hold = hud.touch ? 'Hold Scan' : 'Hold the left button to scan';
    hud.all.set(play && !this.reading && !this.climb && this.black < 0.5);
    hud.title.set(this.state === 'title' && this.ready && !this.dressing && !this.opening?.flying);
    hud.end.set(this.state === 'end' && this.time - this.took > 2.2);
    hud.guide.set(this.reading && play);
    hud.pads.set(play && hud.touch && !this.reading && !this.climb);
    if (this.seat && play && !this.climb && !this.reading) this.showKeys = Math.max(0, (this.showKeys ?? 0) - dt);
    hud.crawler?.(
      this.seat && !this.climb ? this.rides[this.seat.ride] : null,
      this.seat?.place,
      this.chase,
      this.gear,
      this.lamps,
      this.showKeys > 0,
    );
    if (this.reading) hud.book(this.valley.species, this.found, this.stored, facts, this.finds);
    if (t !== this.aimed) {
      this.aimed = t;
      this.aimedFor = 0;
    }
    this.aimedFor += dt;
    hud.aim(
      t && play && !this.reading && !(known && this.aimedFor > 2.6)
        ? {
            quiet: s.on,
            key: k!.form + (known ? '+' : ''),
            name: known ? k!.name : `Unknown, ${words(k!.plan.legs).toLowerCase()} legs`,
            line: known ? 'In your guide' : s.close ? hold : `${Math.round(s.far)} m, get closer`,
            share: known ? 0 : s.share,
            close: s.close && !known,
          }
        : play && !this.reading && !t && this.finds.near
          ? {
              key: 'near ' + this.finds.near.name,
              name: this.finds.near.name,
              line: hud.touch ? 'Tap Scan to take it' : `${hud.key('E')} take it`,
              share: 0,
              close: true,
            }
          : play && !this.reading && !t && this.finds.seen
            ? {
                key: 'seen',
                name: 'Something in the sand',
                line: `${Math.round(this.finds.seen.middle.distanceTo(p.eye))} m`,
                share: 0,
                close: false,
              }
            : null,
    );
    this.board2 = play && !this.finds.near && !this.atDoor() ? this.beside() : null;
    let hint = '';
    if (play) {
      const E = hud.key('E', 'Use');
      if (this.inside > 0.5)
        hint =
          coming || storm.phase === 'here'
            ? this.shut
              ? storm.phase === 'here'
                ? 'Wait until it has passed'
                : `${E} open the door`
              : `${E} close the door`
            : this.shut
              ? `${E} open the door`
              : '';
      else if (this.seat)
        hint = this.exposed > 0.3 || storm.phase === 'here' ? 'The cabin holds. Wait, or drive on slowly' : '';
      else if (this.atDoor() && this.shut) hint = `${E} open the door`;
      else if (this.exposed > 0.3)
        hint = this.rides.some((r) => Math.hypot(r.pos.x - p.pos.x, r.pos.z - p.pos.z) < 25)
          ? 'Get into the crawler, or to the pod'
          : 'Get to the pod';
      else if (this.board2) hint = this.board2.place ? `${E} ride along` : `${E} climb into the crawler`;
      if (!hint && this.seat) hint = this.leaving ? 'Stopping' : '';
      else if (!hint && this.time < 16 && this.storms === 0)
        hint = hud.touch
          ? 'Left thumb walks, right thumb looks'
          : `${hud.key('W')}${hud.key('A')}${hud.key('S')}${hud.key('D')} walk, ${hud.key('Shift')} run, ${hud.key(
              'C',
            )} crouch`;
      else if (!hint && t && !known && !s.close && this.time < 70 && t.fear > 0.3)
        hint = 'Go slowly, or crouch: they run from haste';
      if (p.edge) hint = 'The suit does not reach further than this';
    }
    const bring = this.found.size - this.stored.size + this.finds.carried;
    hud.hint.say(hint);
    hud.count.say(
      play && (this.found.size || bring)
        ? `<b>${this.found.size}</b> of 8${bring ? `, ${bring} to bring back` : ''}`
        : '',
      'n' + this.found.size + '/' + bring,
    );
    const far = Math.hypot(p.pos.x - this.home.x, p.pos.z - this.home.z),
      need =
        play &&
        !this.reading &&
        this.inside < 0.5 &&
        far > 7 &&
        (coming || storm.phase === 'here' || (bring && far > 14));
    if (need) {
      const v = (this.mark ??= new T.Vector3())
          .set(this.home.x, this.player.pos.y + 3.2, this.home.z)
          .applyMatrix4(this.camera.matrixWorldInverse),
        behind = v.z > 0;
      v.applyMatrix4(this.camera.projectionMatrix);
      let x = behind ? -v.x : v.x,
        y = behind ? -1 : v.y;
      if (behind) x = Math.sign(x || 1) * 2;
      const m = this.camera.aspect > 1 ? 0.9 : 0.7,
        over = Math.abs(x) > m;
      x = clamp(x, -m, m);
      y = over ? 0 : clamp(y, -0.6, 0.72);
      const eta = coming && isFinite(storm.eta) ? `, storm in ${Math.ceil(storm.eta)} s` : '';
      hud.marker(
        true,
        x * 0.5 + 0.5,
        0.5 - y * 0.5,
        `Pod ${Math.round(far)} m${eta}`,
        over ? (x > 0 ? -Math.PI / 2 : Math.PI / 2) : 0,
      );
    } else hud.marker(false);
    this.label(dt, play);
    hud.shade((1 - this.air) ** 1.3 * 0.92, Math.max(this.black, this.climb?.shutter ?? 0));
    hud.update(dt);
  }

  warmth(): Required<HeatView> {
    const o = (this.hot ??= { animals: [], people: [], warm: [], storm: 0, eye: null });
    o.animals.length = o.people.length = o.warm.length = 0;
    for (const m of this.minds) o.animals.push(m.a);
    for (const m of this.passers) o.animals.push(m.a);
    if (this.wildlife) o.animals.push(...this.wildlife.animals);
    if (this.net) for (const n of this.net.out) if (n.one?.group) o.people.push(n.one.group);
    if (this.self) o.people.push(this.self.group);
    for (const r of this.rides) o.warm.push(...r.warm);
    if (this.drones) o.warm.push(...this.drones.warm);
    o.storm = this.storm.at(this.player.pos.x, this.player.pos.z);
    o.eye = this.player.eye;
    return o;
  }
  unseen(x: number, z: number, size: number): boolean {
    if (!this.planes || this.black > 0.95) return true;
    const b = (this.spot ??= new T.Sphere());
    b.center.set(x, this.solid.height(x, z) + size * 0.4, z);
    b.radius = size * 1.1;
    return !this.planes.intersectsSphere(b);
  }

  label(dt: number, play: boolean): void {
    const { hud, net, camera } = this,
      list = (this.tagged ??= []),
      v = (this.at2 ??= new T.Vector3()),
      eye = this.player.eye;
    list.length = 0;
    const put = (
      id: string,
      name: string,
      x: number,
      y: number,
      z: number,
      far: number,
      more?: string,
      arrow?: boolean,
    ) => {
      v.set(x, y, z).applyMatrix4(camera.matrixWorldInverse);
      const ahead = v.z < -0.3;
      v.applyMatrix4(camera.projectionMatrix);
      list.push({
        id,
        name,
        line: more ?? (far > 12 ? `${Math.round(far)} m` : ''),
        x: v.x * 0.5 + 0.5,
        y: 0.5 - v.y * 0.5,
        arrow,
        on: play && !this.reading && ahead && Math.abs(v.x) < 0.97 && Math.abs(v.y) < 0.95,
        faint: arrow ? 1 : clamp(1.15 - far / 260, 0.55, 1),
      });
    };
    if (net) {
      for (const o of net.out) {
        if (!o.at) continue;
        const h = o.one?.head,
          y = h ? h.y + 0.22 : o.at.y + 2.1,
          far = Math.hypot(o.at.x - eye.x, o.at.z - eye.z);
        put(o.id, o.name, h?.x ?? o.at.x, y, h?.z ?? o.at.z, far, o.body!.awake ? undefined : 'away');
      }
      for (const m of net.marks)
        put(
          'mark ' + (m.o?.id ?? 'mine'),
          m.o?.name ?? 'You',
          m.x,
          m.y + 0.5,
          m.z,
          0,
          `${Math.round(Math.hypot(m.x - eye.x, m.z - eye.z))} m`,
          true,
        );
    }
    const free = play && !this.reading && !this.climb && !this.scanner.on && !this.unarmed;
    if (free && this.tremor?.cue) list.push(this.tremor.cue);
    hud!.names(list, dt);
  }

  draw(dt: number): void {
    if (this.opening?.paint(dt)) return;
    const { player: p, camera, world, heat } = this,
      ride = this.seat && this.rides[this.seat.ride],
      f = (this.focus ??= new T.Vector3()),
      reach = this.reach ?? 24,
      s = Math.sin(p.yaw),
      c = Math.cos(p.yaw),
      base = (this.lens ??= camera.fov);
    if (heat) {
      const fov = heat.fov(this.wide ?? base);
      if (Math.abs(fov - camera.fov) > 1e-3) {
        camera.fov = fov;
        camera.updateProjectionMatrix();
      }
    }
    this.storm.follow = !!ride && !!this.chase && !this.climb;
    if (ride && (!this.climb || this.climb.atSeat)) {
      ride.view(camera, dt, { seat: this.seat!.place, yaw: this.head.yaw, pitch: this.head.pitch, chase: this.chase });
      if (this.chase) p.eye.copy(camera.position);
      this.rider(ride);
    } else {
      p.aim(camera);
      this.climb?.pose(camera);
      this.rider(null);
    }
    this.opening?.view(camera, dt);
    this.finds.draw(dt, camera);
    f.set(p.pos.x + s * reach * 0.62, 0, p.pos.z + c * reach * 0.62);
    f.y = lerp(p.pos.y, this.solid.height(f.x, f.z), 0.5);
    const line = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(480, this.renderer!.domElement.height),
      look = (this.planes ??= new T.Frustum()),
      m = (this.mat ??= new T.Matrix4()),
      ball = (this.ball ??= new T.Sphere());
    look.setFromProjectionMatrix(m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    let met = false;
    const showAnimal = (o: Animal) => {
      const a = o.a;
      a.detail(p.eye, line, this.lean ?? 1);
      ball.center.copy(a.focus);
      ball.radius = a.size * 1.25;
      let seen = look.intersectsSphere(ball);
      if (!seen && !a.met && !met) seen = true;
      if (seen && !a.met) {
        a.met = met = true;
      }
      a.mesh.visible = seen;
      if (!seen) for (const e of a.eyes) e.visible = false;
      a.shade.visible = a.focus.distanceTo(f) < reach * 1.5 + a.size * 2;
    };
    for (const o of this.minds) showAnimal(o);
    for (const o of this.passers) showAnimal(o);
    world.update(dt, camera, f, reach, this.seat ? 6 : undefined);
    this.drones?.draw(dt, camera, this);
    if (heat) heat.render(dt, this.warmth());
    else this.renderer!.render(this.scene, camera);
  }
}
