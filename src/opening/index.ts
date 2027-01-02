import * as T from 'three';
import { LAMPS } from '../pod/model.ts';
import type { RideWant } from '../ride/types.ts';
import { createCabin, type Cabin } from './cabin/index.ts';
import { CloudVeil } from './cloud.ts';
import { clamp, curve, smooth } from './curve.ts';
import { Drops } from './drops.ts';
import { createFall, type Fall } from './fall/index.ts';
import { Beacon, Flare } from './flare.ts';
import { LYING, worldOf } from './frame.ts';
import { Guide, bearing, type GuideCue, type Sight } from './guide.ts';
import { Head, standing } from './head.ts';
import type { GamePart, HudPart, MindPart, RidePart, Stage, Want, WorldPart } from './host.ts';
import { emptyMood, flyingLight, setBeat, valleyLight } from './light.ts';
import { FlightPath, STOP, type Pose } from './path.ts';
import { CRAWLER, SHIP } from './plan.ts';
import { OpeningScreen, forgetLanding, rememberLanding } from './screen.ts';
import { LINES, createSound, prepare, type LineId, type OpeningSound } from './sound/index.ts';
import {
  BLACK_OUT,
  CUES,
  DOWN,
  IMPACT,
  LINES as SPOKEN,
  RAMP,
  STAND,
  SWAP,
  UNLOCK,
  WAKE,
  beat,
  due,
  type Beat,
  type StoryCue,
} from './story.ts';
import { CabinWalk, either, restingAngle, type Walker } from './walk.ts';
import type { Wreck } from './wreck/index.ts';

export type { Wreck };

export { landedBefore, waitInOrbit } from './screen.ts';
export { LANDED, bareGround } from './clearing.ts';
export { createWreck as loadWreck, shapeGround, solids } from './wreck/index.ts';

export const WELCOME = { grazer: { x: 64.5, z: 9.5 } };

const HAND_OVER = RAMP + 0.5;
const BLEND = 1.1;
const SWING = T.MathUtils.degToRad(104);
const TURNED = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), Math.PI);
const NOWHERE = new T.PerspectiveCamera();
const NOTHING: Want = { x: 0, z: 0, turnX: 0, turnY: 0, hits: [] };
const HATCH = curve([
  [UNLOCK, 0],
  [UNLOCK + 0.3, 0.03],
  [RAMP, 0.035],
  [DOWN - 0.1, 1],
  [DOWN + 0.15, 0.985],
  [DOWN + 0.45, 1],
]);
const EYELIDS = curve([
  [IMPACT + 0.05, 0],
  [BLACK_OUT, 1],
  [WAKE, 1],
  [WAKE + 0.35, 0.55],
  [WAKE + 0.75, 0.9],
  [WAKE + 1.9, 0.12],
  [WAKE + 2.6, 0],
]);
const DRIP = curve([
  [WAKE + 1, 0],
  [WAKE + 2.5, 0.8],
]);
const SLACK = curve([
  [BLACK_OUT, 0],
  [BLACK_OUT + 0.3, 1],
  [WAKE + 0.9, 1],
  [WAKE + 3, 0],
]);
const RISE = curve([
  [STAND + 0.3, 0],
  [STAND + 2.3, 1],
]);

type Phase = 'title' | 'fall' | 'wake' | 'ground' | 'over';

interface Assets {
  renderer: T.WebGLRenderer;
  quality: number;
}

export interface Flight {
  cabin: Cabin | null;
  fall: Fall | null;
}

const loadCabin = ({ renderer, quality }: Assets): Promise<Cabin> =>
  createCabin({ renderer, quality, small: quality === 0 });

export async function loadFlight({ renderer, quality, landing }: Assets & { landing: boolean }): Promise<Flight> {
  if (!landing) return { cabin: null, fall: null };
  prepare();
  const [cabin, fall] = await Promise.all([loadCabin({ renderer, quality }), createFall({ renderer, quality })]);
  return { cabin, fall };
}

export interface OpeningOptions {
  renderer: T.WebGLRenderer;
  quality: number;
  scene: T.Scene;
  world: WorldPart;
  pod: Walker & { group: T.Object3D };
  rides: { list: RidePart[] } | null;
  hud: HudPart;
  touch: boolean;
  flight: Promise<Flight>;
  wreck: Promise<Wreck>;
  toPod(): void;
}

export async function createOpening(options: OpeningOptions): Promise<Conductor> {
  const [{ cabin, fall }, wreck] = await Promise.all([options.flight, options.wreck]);
  return new Conductor(options, cabin, wreck, fall);
}

export class Conductor implements Stage {
  declare phase: Phase;
  declare onStory?: (what: string) => void;
  ready = false;
  time = 0;
  declare readonly walker: Walker;
  declare private readonly options: OpeningOptions;
  declare cabin: Cabin | null;
  declare private readonly wreck: Wreck;
  declare private fall: Fall | null;
  private readonly stage = new T.Scene();
  readonly ship = new T.Group();
  private readonly veil = new CloudVeil();
  declare private readonly flare: Flare;
  declare private readonly beacon: Beacon;
  private readonly drops = new Drops();
  readonly head = new Head();
  readonly guide = new Guide();
  private readonly mood = emptyMood();
  declare private readonly path: FlightPath;
  private readonly pose: Pose = { at: new T.Vector3(), turn: new T.Quaternion() };
  declare readonly screen: OpeningScreen;
  declare private readonly restAt: number;
  declare private readonly mast: T.Vector3;
  private readonly size = new T.Vector2();
  private readonly attitude = new T.Euler(0, 0, 0, 'YXZ');
  private readonly mixed = { at: new T.Vector3(), turn: new T.Quaternion() };
  private readonly way = new T.Vector3();
  private sound: OpeningSound = createSound(null, null);
  private game: GamePart | null = null;
  private now: Beat = beat(0);
  private hatch = 1;
  private idle = 0;
  private handed = 1;
  private outFor = 0;
  private unseen = 1;
  private blow: (() => void) | null = null;
  private settled = false;

  constructor(options: OpeningOptions, cabin: Cabin | null, wreck: Wreck, fall: Fall | null) {
    this.options = options;
    this.cabin = cabin;
    this.wreck = wreck;
    this.fall = fall;
    const { world, scene, pod, hud, touch } = options;
    const ground = (x: number, z: number): number => world.ground.height(x, z);
    this.restAt = restingAngle(ground);
    this.path = new FlightPath(ground);
    this.walker = either(new CabinWalk({ angle: () => this.restAt * this.hatch, ground }), pod);
    this.flare = new Flare(world.light);
    pod.group.updateWorldMatrix(true, false);
    this.mast = pod.group.localToWorld(new T.Vector3(LAMPS.mast.x, LAMPS.mast.y, LAMPS.mast.z));
    this.beacon = new Beacon(this.mast);
    this.ship.name = 'ship';
    this.ship.add(this.veil.mesh);
    if (cabin) this.ship.add(cabin.group);
    scene.add(this.flare.points, this.beacon.sprite);
    this.screen = new OpeningScreen(hud, touch, {
      skip: () => this.skip(),
      toPod: () => this.leave(),
      fly: () => {
        forgetLanding();
        location.reload();
      },
    });
    wreck.update(0, NOWHERE, { here: !fall, smoke: 0, sparks: 0, broken: !fall });
    this.phase = fall ? 'title' : 'over';
    this.screen.title(this.phase === 'title');
    if (this.phase === 'title') this.stage.add(this.ship, this.drops.group);
    else this.settle();
  }

  get flying(): boolean {
    return this.phase === 'fall' || this.phase === 'wake';
  }

  get landing(): boolean {
    return this.phase !== 'over';
  }

  enter(game: GamePart): void {
    this.game = game;
    game.opening = this;
    game.player.pod = this.walker;
    this.arm(!this.landing);
  }

  listen(context: AudioContext, out: AudioNode, blow: () => void): void {
    if (this.settled) {
      blow();
      return;
    }
    const before = this.sound.levels;
    const sound = (this.sound = createSound(context, out));
    const ready = sound.load(this.phase === 'over');
    if (this.phase === 'over') {
      sound.trim();
      sound.set('inside', before.inside, { over: 0.001 });
      sound.set('drip', before.drip);
      void ready.then(() => {
        if (before.hum > 0) sound.set('hum', before.hum);
        if (before.fire > 0) sound.set('fire', before.fire);
      });
    } else if (this.phase === 'ground' && before.fire > 0) {
      void ready.then(() => {
        if (this.phase !== 'title') sound.set('fire', before.fire);
      });
    }
    if (this.flying) this.blow = blow;
    else blow();
  }

  private arm(on: boolean): void {
    if (this.game) this.game.unarmed = !on;
    document.body.classList.toggle('unarmed', !on);
  }

  finish(): void {
    if (this.phase === 'over') return;
    this.settle();
    this.screen.title(false);
    this.arm(true);
  }

  async rehearse(breath: () => Promise<unknown>): Promise<void> {
    const { renderer, scene } = this.options;
    const camera = this.camera();
    this.ready = true;
    if (this.phase === 'title') {
      this.fall?.warm();
      await renderer.compileAsync(this.stage, camera);
      for (const time of [0, 13, 25.2]) {
        this.now = beat(time);
        this.paint(1 / 60);
        await breath();
      }
      this.moveIn();
      await renderer.compileAsync(scene, camera);
      for (const time of [26.4, 36, 44]) {
        this.time = time;
        this.now = beat(time);
        this.hatch = HATCH(time);
        this.carry(this.path.pose(time, this.pose));
        this.aim(camera, 1 / 60);
        this.show(camera, 1 / 60);
        renderer.render(scene, camera);
        await breath();
      }
      this.time = this.hatch = 0;
      this.now = beat(0);
      this.hide();
    } else {
      await renderer.compileAsync(scene, camera);
      void this.bringCabin();
    }
  }

  async bringCabin(): Promise<void> {
    if (this.cabin) return;
    const cabin = await loadCabin(this.options);
    await this.options.renderer.compileAsync(cabin.group, this.camera(), this.options.scene);
    this.cabin = cabin;
    this.unseen = 1;
    this.ship.add(cabin.group);
  }

  start(): boolean {
    if (this.phase !== 'title') return false;
    this.phase = 'fall';
    this.screen.leaveOrbit();
    this.time = 0;
    this.hatch = 0;
    this.head.letLead();
    return true;
  }

  wake(ride: number): RideWant | null {
    const calling = this.guide.goal === 'crawler' && ride === this.nearestRide();
    return calling ? { lamps: true, drive: 0, steer: 0, brake: true } : null;
  }

  update(dt: number, want: Want): Want {
    this.screen.update(dt, this.phase === 'fall' && this.time > 2 && this.time < IMPACT);
    if (this.phase === 'title') {
      this.idle += dt;
      return NOTHING;
    }
    if (this.flying) return this.fly(dt, want);
    this.sound.update(dt, this.ear());
    if (this.phase === 'ground') this.lead(dt);
    return want;
  }

  paint(dt: number): boolean {
    const { fall, mood, options } = this;
    if (!this.ready || !fall || !(this.phase === 'title' || (this.phase === 'fall' && this.time < SWAP))) return false;
    const { renderer, world } = options;
    const camera = this.camera();
    const sun = world.light.sunDirection.value;
    const { now } = this;
    const calm = this.phase === 'title';
    const drift = calm ? 0.05 * Math.exp(-this.idle / 60) : 1;
    this.pose.at.set(0, 0, 0);
    this.pose.turn.setFromEuler(this.attitude.set(now.pitch, now.heading, now.roll));
    this.carry(this.pose);
    this.aim(camera, dt);
    fall.update(dt * drift, { ...now, sun });
    setBeat(mood, now, calm ? this.idle : this.time, this.pose.turn);
    this.turnBeacon();
    flyingLight(mood, fall.light(), sun, this.pose.turn);
    this.drops.update(dt, mood.sun, mood.sky, sun);
    this.furnish(dt, camera);
    fall.render(camera);
    const before = renderer.autoClear;
    renderer.autoClear = false;
    renderer.clearDepth();
    renderer.render(this.stage, camera);
    renderer.autoClear = before;
    return true;
  }

  view(camera: T.PerspectiveCamera, dt: number): void {
    if (this.phase === 'title') return;
    if (this.flying) {
      this.moveIn();
      this.carry(this.path.pose(this.time, this.pose));
      this.aim(camera, dt);
    } else if (this.handed < 1) this.handOver(camera, dt);
    this.show(camera, dt);
  }

  private show(camera: T.PerspectiveCamera, dt: number): void {
    const { time, mood, options, now } = this;
    const { light } = options.world;
    const down = time >= STOP;
    const thick = time < BLACK_OUT ? now.cloud : 0;
    this.veil.update(dt, thick);
    setBeat(mood, now, time, this.pose.turn);
    this.turnBeacon();
    const dust = clamp(1 - (time - WAKE) / 60, 0.25, 1);
    valleyLight(mood, light, { cloud: thick, open: this.hatch, dust: down ? dust : 0, turn: this.pose.turn });
    mood.open = (this.hatch * this.restAt) / SWING;
    mood.screen.hatch = this.hatch < 0.01 ? 'shut' : this.hatch > 0.98 ? 'open' : 'moving';
    this.pointScreen();
    const near = camera.position.distanceTo(this.ship.position);
    if (this.cabin) this.cabin.group.visible = near < 80;
    this.unseen += dt;
    if (near < 26 || (near < 80 && this.unseen > 0.15)) this.furnish(dt, camera);
    const state = {
      here: down,
      smoke: down ? 1 : 0,
      sparks: down ? clamp(1.2 - (time - IMPACT) / 50, 0.15, 1) : 0,
      broken: down,
    };
    this.wreck.update(dt, camera, state);
    const tall = this.tall(camera);
    this.flare.update(dt, tall);
    this.beacon.update(dt, tall, camera.position.distanceTo(this.mast));
  }

  skip(): void {
    if (this.phase !== 'fall' || this.time < 1.5 || this.time > IMPACT) return;
    this.sound.quiet(0.25);
    this.screen.hush();
    this.time = BLACK_OUT;
    this.now = beat(this.time);
    this.game!.black = 1;
  }

  dispose(): void {
    for (const part of [this.cabin, this.wreck, this.fall, this.veil, this.flare, this.beacon, this.drops, this.sound])
      part?.dispose();
  }

  private camera(): T.PerspectiveCamera {
    return this.game!.camera;
  }

  private tall(camera: T.PerspectiveCamera): number {
    const { y } = this.options.renderer.getDrawingBufferSize(this.size);
    return y / (2 * Math.tan((camera.fov * Math.PI) / 360));
  }

  private leave(): void {
    if (this.phase !== 'title') return;
    this.finish();
    this.options.toPod();
  }

  private settle(): void {
    this.phase = 'over';
    this.settled = true;
    this.hatch = 1;
    this.time = 999;
    this.now = beat(this.time);
    this.handed = 1;
    this.sound.dispose();
    this.endFall();
    this.moveIn();
    this.pose.at.set(SHIP.x, SHIP.y, SHIP.z);
    this.pose.turn.copy(LYING);
    this.carry(this.pose);
  }

  private turnBeacon(): void {
    const { phase } = this.sound;
    if (phase >= 0) this.mood.alarmTurn = phase * 2 * Math.PI;
  }

  private pointScreen(): void {
    const { screen } = this.mood;
    const { home, player } = this.game!;
    const turn = bearing(SHIP, SHIP.heading, home);
    screen.podWay = turn;
    screen.podFar = this.flying ? Infinity : Math.hypot(home.x - player.pos.x, home.z - player.pos.z);
  }

  private moveIn(): void {
    if (this.ship.parent === this.options.scene) return;
    this.options.scene.add(this.ship);
    this.ship.add(this.wreck.group);
  }

  private hide(): void {
    this.ship.remove(this.wreck.group);
    this.stage.add(this.ship);
    this.wreck.update(0, NOWHERE, { here: false, smoke: 0, sparks: 0, broken: false });
  }

  private carry(pose: Pose): void {
    this.ship.position.copy(pose.at);
    this.ship.quaternion.copy(pose.turn);
    this.ship.updateMatrixWorld(true);
  }

  private furnish(dt: number, camera: T.PerspectiveCamera): void {
    if (!this.cabin) return;
    this.unseen = 0;
    const { y } = this.options.renderer.getDrawingBufferSize(this.size);
    const knocks = this.cabin.update(dt, camera, y, this.mood);
    if (knocks.pen > 0.25) this.sound.cue('pen', { level: clamp(knocks.pen, 0, 1) });
    if (knocks.panel > 0.35) this.sound.cue('panel', { level: clamp(knocks.panel * 0.5, 0, 1) });
  }

  private aim(camera: T.PerspectiveCamera, dt: number): void {
    const { head, now, time, pose } = this;
    const title = this.phase === 'title';
    if (title)
      head.glance(dt, -0.2 + 0.05 * Math.sin(this.idle * 0.13), -0.06 + 0.025 * Math.sin(this.idle * 0.17), 1.2);
    else if (time < BLACK_OUT) head.glance(dt, 0, -0.07, 0.55);
    else if (time > STAND - 0.4) head.glance(dt, standing.yaw, -0.06, 1.9);
    head.update(dt, {
      time: title ? this.idle : time,
      shake: title ? 0 : now.shake,
      drag: title ? 0 : now.drag,
      slack: title ? 0 : SLACK(time),
      rise: title ? 0 : RISE(time),
    });
    camera.position.copy(head.place).applyQuaternion(pose.turn).add(pose.at);
    camera.quaternion.copy(pose.turn).multiply(head.turn).multiply(TURNED);
    camera.updateMatrixWorld();
  }

  private handOver(camera: T.PerspectiveCamera, dt: number): void {
    this.handed = Math.min(1, this.handed + dt / BLEND);
    const k = smooth(0, 1, this.handed);
    const { at, turn } = this.mixed;
    at.copy(camera.position);
    turn.copy(camera.quaternion);
    this.aim(camera, dt);
    camera.position.lerp(at, k);
    camera.quaternion.slerp(turn, k);
    camera.updateMatrixWorld();
  }

  private fly(dt: number, want: Want): Want {
    const before = this.time;
    this.time += dt;
    const { time } = this;
    this.now = beat(time);
    if (time < BLACK_OUT || time > WAKE + 1.6) this.head.move(want.turnX, want.turnY);
    if (want.hits.includes('Enter')) this.skip();
    if (this.time !== time) return NOTHING;
    for (const { name } of due(CUES, before, time)) this.act(name);
    for (const { name } of due(SPOKEN, before, time)) this.speak(name);
    this.hatch = HATCH(time);
    this.game!.black = EYELIDS(time) + dt;
    if (this.phase === 'fall' && time > BLACK_OUT + 0.25) this.layDown();
    this.mixSound(dt);
    if (time > HAND_OVER) this.release();
    return NOTHING;
  }

  private layDown(): void {
    this.phase = 'wake';
    const at = worldOf(standing.x, 0, standing.z, new T.Vector3());
    this.game!.begin({ x: at.x, y: at.y, z: at.z, heading: 0 });
    this.endFall();
  }

  private endFall(): void {
    this.fall?.dispose();
    this.fall = null;
    this.drops.dispose();
  }

  private release(): void {
    const { player } = this.game!;
    this.way.set(0, 0, 1).applyQuaternion(this.head.turn).applyQuaternion(this.pose.turn);
    player.yaw = Math.atan2(this.way.x, this.way.z);
    player.pitch = Math.asin(clamp(this.way.y, -1, 1));
    this.phase = 'ground';
    this.handed = 0;
  }

  private act(cue: StoryCue): void {
    this.onStory?.(`event ${cue}`);
    const { head, cabin, sound } = this;
    if (cue === 'pod away' || cue === 'crawler away') {
      const pod = cue === 'pod away';
      this.drops.release(pod ? 'pod' : 'crawler');
      head.knock(0.3);
      sound.cue('release', pod ? { pan: 0.25 } : { pan: -0.25, rate: 0.93 });
      return;
    }
    if (cue === 'bang') head.knock(1.1);
    if (cue === 'touch') head.knock(0.9);
    if (cue === 'impact') head.knock(1.8);
    if (cue === 'panel') cabin?.release();
    if (cue === 'ramp') this.letWindIn();
    if (cue === 'spark' || cue === 'bang') cabin?.spark(cue === 'bang' ? 70 : 34);
    sound.cue(cue);
  }

  private letWindIn(): void {
    this.blow?.();
    this.blow = null;
  }

  private speak(line: LineId): void {
    this.onStory?.(`says ${line}`);
    const { text, secs } = LINES[line];
    void this.sound.say(line);
    this.screen.say(text, secs);
  }

  private mixSound(dt: number): void {
    const { sound, now } = this;
    for (const name of ['hum', 'engine', 'wind', 'alarm', 'music'] as const) sound.set(name, now[name]);
    sound.set('shake', clamp(now.shake, 0, 1));
    sound.set('fire', this.time > BLACK_OUT ? 0.6 : 0);
    sound.set('drip', DRIP(this.time));
    sound.set('inside', this.time > RAMP ? 1 - 0.5 * this.hatch : 1);
    sound.update(dt, this.ear());
  }

  private ear(): { x: number; y: number; z: number; heading: number } {
    const { x, y, z } = this.camera().position;
    this.way.set(0, 0, -1).applyQuaternion(this.camera().quaternion);
    return { x, y, z, heading: Math.atan2(this.way.x, this.way.z) };
  }

  private nearestRide(): number {
    const { player } = this.game!;
    const away = (ride: RidePart): number => Math.hypot(ride.pos.x - player.pos.x, ride.pos.z - player.pos.z);
    const list = this.options.rides?.list ?? [];
    return list.reduce((best, ride, i) => (best < 0 || away(ride) < away(list[best]) ? i : best), -1);
  }

  private sight(): Sight {
    const { player, seat, minds, found, home } = this.game!;
    const { x, y, z } = player.pos;
    const inShip = this.walker.inside(player.pos) - this.options.pod.inside(player.pos);
    const ride = this.options.rides?.list[this.nearestRide()];
    const gap = (mind: MindPart): number => Math.hypot(mind.w.x - x, mind.w.z - z);
    return {
      x,
      z,
      yaw: player.yaw,
      inShip: y > -50 ? clamp(inShip, 0, 1) : 0,
      inPod: this.options.pod.inside(player.pos),
      riding: !!seat,
      studied: found.size > 0,
      animal: minds.reduce((least, mind) => Math.min(least, gap(mind)), Infinity),
      pod: home,
      crawler: ride ? { x: ride.pos.x, z: ride.pos.z } : CRAWLER,
      ship: SHIP,
    };
  }

  private lead(dt: number): void {
    const game = this.game!;
    this.time += dt;
    this.now = beat(Math.min(this.time, 60));
    this.hatch = HATCH(this.time);
    for (const { name } of due(SPOKEN, this.time - dt, this.time)) this.speak(name);
    for (const { name } of due(CUES, this.time - dt, this.time)) this.act(name);
    const sight = this.sight();
    const goal = this.guide.goal;
    const { lines, cues } = this.guide.update(dt, sight);
    for (const line of lines) this.speak(line);
    for (const cue of cues) this.signal(cue);
    if (goal === 'step out' && this.guide.goal === 'pod') this.screen.showCard(4.6);
    if (goal !== 'settle' && this.guide.goal === 'settle') rememberLanding();
    this.herdOn(dt, sight);
    const close = Math.hypot(sight.x - game.home.x, sight.z - game.home.z) < 12;
    if (this.guide.goal === 'pod' && close && game.shut) game.toggleDoor();
    if (this.guide.armed && game.unarmed) this.arm(true);
    game.next = Math.max(game.next, 150);
    this.sound.set('inside', Math.max(sight.inShip, sight.inPod));
    this.sound.set('music', this.guide.goal === 'step out' ? this.now.music : this.guide.goal === 'done' ? 0 : 0.7);
    this.sound.set('hum', 0.1);
    this.sound.set('drip', 0.8 * sight.inShip);
    if (this.guide.goal === 'done') {
      this.phase = 'over';
      this.sound.trim();
    }
  }

  private herdOn(dt: number, sight: Sight): void {
    const herd = this.game!.herds.find(({ kind }) => kind.form === 'grazer');
    if (!herd) return;
    if (this.guide.goal === 'step out') {
      herd.stay = Math.max(herd.stay, 12);
      return;
    }
    if (this.guide.goal !== 'pod') return;
    this.outFor += dt;
    if (this.outFor < 7 || this.outFor - dt >= 7) return;
    const turn = bearing(sight, 0, sight.pod);
    herd.x = WELCOME.grazer.x + Math.sin(turn) * 30;
    herd.z = WELCOME.grazer.z + Math.cos(turn) * 30;
    herd.stay = 40;
  }

  private signal(cue: GuideCue): void {
    this.onStory?.(`cue ${cue}`);
    const at: [number, number, number] = [this.mast.x, this.mast.y, this.mast.z];
    if (cue === 'flare') this.flare.launch(this.mast);
    if (cue === 'beacon') this.beacon.pulse();
    if (cue === 'chirp') {
      const ride = this.options.rides?.list[this.nearestRide()];
      if (ride) this.sound.cue(cue, { at: [ride.pos.x, ride.pos.y + 1.5, ride.pos.z] });
      return;
    }
    this.sound.cue(cue, cue === 'flare' || cue === 'beacon' ? { at } : {});
  }
}
