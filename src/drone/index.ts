import * as T from 'three';
import { HULL } from '../pod/plan.ts';
import { Beams } from './beam.ts';
import { loadBodyModel } from './body-model.ts';
import type { BodyModel } from './body-model.ts';
import { BodyPaint } from './body-paint.ts';
import { Cloak } from './cloak.ts';
import { Cover } from './cover.ts';
import { Drone } from './drone.ts';
import type { DroneParts, WarmBody } from './drone.ts';
import { GlassHand } from './glass-hand.ts';
import { Helmet } from './helmet.ts';
import type { Watcher } from './helmet.ts';
import { flatDistance, smoothstep } from './math.ts';
import { patrolsOf } from './patrol.ts';
import { seeded } from '../animal/random.ts';
import { valleyClock } from '../animal/wildlife.ts';
import { DETECTION } from './tuning.ts';
import type { Home, Point, Prey } from './types.ts';
import type { RemotePlayer, Ride, Visit, World } from './visit.ts';
import { WardenVoices } from './voices.ts';
import { Warden } from './warden.ts';
import type { Surroundings, WardenEvent } from './warden.ts';

const MOST = 6;
const OBSTACLE_HEIGHT = 6;
const STAMPEDE_WITHIN = 26;
const STAMPEDE_PAUSE = 24;
const WATCHER_WITHIN = 70;
const CLOAK_HINT_WITHIN = 34;

export interface DroneOptions {
  renderer: T.WebGLRenderer;
  scene: T.Scene;
  world: World;
  quality?: number;
  at?: string;
}

interface Wants {
  hits?: readonly string[];
}

export class Drones {
  readonly list: Drone[] = [];
  readonly warm: WarmBody[] = [];
  readonly cloak = new Cloak();
  declare readonly model: BodyModel;
  declare private readonly world: World;
  declare private readonly quality: number;
  declare private readonly folder: string;
  declare private readonly parts: DroneParts;
  declare private readonly beams: Beams;
  declare private readonly cover: Cover;
  private readonly clock = valleyClock();
  private readonly spare: Drone[] = [];
  private readonly activeWardens: Warden[] = [];
  private readonly watchers: Watcher[] = [];
  private readonly viewer = new T.Vector3();
  private readonly hunters = new Map<Warden, RemotePlayer>();
  private home: Home | null = null;
  private homeHeight = 0;
  private helmet: Helmet | null = null;
  private hand: GlassHand | null = null;
  private voices: WardenVoices | null = null;
  private placed = false;
  private mercy = 0;
  private stampedePause = 0;

  constructor(options: DroneOptions, model: BodyModel) {
    const { renderer, scene, world, quality = 1, at = './drone/' } = options;
    this.world = world;
    this.quality = quality;
    this.folder = at;
    this.model = model;
    this.parts = {
      scene,
      model,
      paint: new BodyPaint(world.light, Math.min(8, renderer.capabilities.getMaxAnisotropy())),
      unseen: new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
      motor: new T.SphereGeometry(0.17, 10, 8),
      nozzle: new T.SphereGeometry(0.07, 8, 6),
    };
    this.cover = new Cover(world.ground);
    this.beams = new Beams({ scene, quality, count: MOST, heightAt: (x, z) => this.topOf(x, z) });
  }

  settle(visit: Visit): void {
    this.clear();
    const { ground } = this.world;
    const { number } = visit.valley;
    this.home = visit.home;
    this.homeHeight = ground.height(visit.home.x, visit.home.z);
    patrolsOf(ground, number, [visit.home], !this.quality).forEach((patrol, id) => {
      const phase = seeded(number * 91 + id).range(0, 9);
      const warden = new Warden({ id, patrol, ground, phase });
      const drone = this.spare.pop() ?? new Drone(this.parts, warden, id * 0.137 + 0.05);
      drone.enter(warden);
      this.list.push(drone);
      this.activeWardens.push(warden);
      this.warm.push(...drone.warmBodies);
    });
    this.placed = false;
    this.mercy = 0;
    this.cloak.reset();
    if (visit.tool?.group) this.hand ??= new GlassHand(visit.tool.group);
    this.helmet ??= Helmet.attach();
  }

  clear(): void {
    for (const drone of this.list) drone.leave();
    this.spare.push(...this.list);
    this.list.length = 0;
    this.activeWardens.length = 0;
    this.warm.length = 0;
    this.hunters.clear();
    this.beams.forget();
  }

  update(dt: number, visit: Visit, wants: Wants | null | undefined): void {
    const clock = this.clock(dt, visit.net?.room);
    if (!this.placed) for (const { warden } of this.list) warden.returnToPatrol(clock);
    this.placed = true;
    this.mercy = Math.max(0, this.mercy - dt);
    this.stampedePause = Math.max(0, this.stampedePause - dt);
    const ride = visit.seat ? (visit.rides[visit.seat.ride] ?? null) : null;
    const prey = this.preyOf(visit, ride);
    this.useCloak(dt, visit, ride, wants);
    this.cover.gather(visit, ride);
    this.think(dt, clock, visit, prey);
    this.watchStampedes(visit);
    this.explain(visit, prey);
    for (const drone of this.list) drone.show(dt, this.viewer);
    this.showHelmet(dt, visit, prey, ride);
    const behindWall = visit.opening?.flying ? 1 : Math.max(visit.inside, ride && !visit.chase ? 0.6 : 0);
    this.voices?.update(this.wardens, visit.player.eye, behindWall);
  }

  draw(dt: number, camera: T.Camera, visit: Pick<Visit, 'inside' | 'storm'>): void {
    this.viewer.setFromMatrixPosition(camera.matrixWorld);
    if (!this.list.length) return;
    this.beams.update(dt, this.list, this.viewer, {
      insidePod: visit.inside > 0.5,
      haze: this.world.light.hazeDensity?.value ?? 0,
      wind: visit.storm.wind,
    });
  }

  told(message: unknown, player: RemotePlayer, visit: Visit): void {
    if (!Array.isArray(message)) return;
    const [id, found] = message as unknown[];
    const warden = this.wardens.find((candidate) => candidate.id === id);
    if (!warden) return;
    if (found === 1) {
      if (warden.state === 'lock' && !this.hunters.has(warden)) return;
      this.hunters.set(warden, player);
      warden.lockElsewhere();
      this.voices?.call('alert', { from: warden, loudness: 1.2 });
      if (player.you) this.frighten(visit, player.you);
    } else if (this.hunters.get(warden) === player) {
      this.hunters.delete(warden);
      warden.releaseElsewhere();
      this.voices?.call('lost', { from: warden, loudness: 0.7 });
    }
  }

  sound(context: AudioContext, destination: AudioNode): void {
    this.voices?.dispose();
    this.voices = new WardenVoices(context, destination, this.folder);
  }

  async rehearse(camera: T.Camera, draw: () => void, breathe: () => Promise<unknown>): Promise<void> {
    const drone = this.list[0];
    if (!drone) return;
    camera.position.copy(drone.group.position).add(new T.Vector3(2.6, 0.3, 2.2));
    camera.lookAt(drone.group.position);
    camera.updateMatrixWorld();
    const { near, mid, far } = this.model;
    const bodies = this.list.map(({ body }) => body);
    [near, mid, far].forEach((geometry, i) => {
      const body = bodies[i];
      if (body) Object.assign(body, { geometry, frustumCulled: false });
    });
    this.hand?.set(0.5);
    draw();
    this.hand?.set(0);
    await breathe();
    this.beams.warm(this.list, draw);
    this.beams.forget();
    for (const body of bodies) body.frustumCulled = true;
    await breathe();
  }

  dispose(): void {
    this.clear();
    for (const drone of this.spare) drone.dispose();
    this.beams.dispose();
    this.voices?.dispose();
    this.hand?.dispose();
    this.helmet?.dispose();
    this.model.dispose();
    this.parts.unseen.dispose();
    this.parts.motor.dispose();
    this.parts.nozzle.dispose();
  }

  get wardens(): Warden[] {
    return this.activeWardens;
  }

  private topOf(x: number, z: number): number {
    const { ground } = this.world;
    let top = ground.height(x, z) + (ground.deep?.(x, z) ?? 0);
    if (ground.room(x, z) < 0) top = Math.max(top, ground.base(x, z) + OBSTACLE_HEIGHT);
    return this.isUnderPodRoof(x, z) ? Math.max(top, this.homeHeight + HULL.roof) : top;
  }

  private isUnderPodRoof(x: number, z: number): boolean {
    if (!this.home) return false;
    const dx = x - this.home.x;
    const dz = z - this.home.z;
    const sin = Math.sin(this.home.heading);
    const cos = Math.cos(this.home.heading);
    return Math.abs(dx * sin + dz * cos) < HULL.deep && Math.abs(dx * cos - dz * sin) < HULL.half;
  }

  private preyOf(visit: Visit, ride: Ride | null): Prey {
    const { player } = visit;
    const speed = ride ? Math.abs(ride.speed) : player.speed;
    const parkedInTheDark = !!ride && speed < 0.4 && !visit.lamps;
    const outside = visit.state === 'play' && visit.inside < 0.5 && visit.black < 0.3 && !visit.faint && !visit.climb;
    const spared = !!visit.opening?.landing;
    const quiet = player.crouch > 0.5;
    const place: Point = ride ? { x: ride.pos.x, y: ride.pos.y + 1.7, z: ride.pos.z } : player.eye;
    return {
      x: place.x,
      y: place.y,
      z: place.z,
      speed,
      crouch: ride ? 0 : player.crouch,
      exposed: outside && !parkedInTheDark && !spared,
      machine: !!ride,
      loudness: spared
        ? 0
        : ride
          ? DETECTION.hearsMachine * smoothstep(1, 9, speed)
          : quiet
            ? 0
            : DETECTION.hearsRunner * smoothstep(3.1, 4.4, speed),
    };
  }

  private useCloak(dt: number, visit: Visit, ride: Ride | null, wants: Wants | null | undefined): void {
    const offered = visit.state === 'play' && !visit.reading && !visit.opening?.landing;
    const pressed = offered && !!wants?.hits?.includes('KeyR');
    if (pressed && ride) visit.say('The suit hides you, not the machine.', 4);
    else if (pressed && visit.inside < 0.5) this.pressCloak(visit);
    if (ride) this.cloak.drop();
    if (this.cloak.update(dt).ranOut) this.voices?.call('cloakOff', { loudness: 0.7 });
    this.hand?.set(this.cloak.amount);
  }

  private pressCloak(visit: Visit): void {
    const result = this.cloak.press();
    if (result === 'raised') {
      this.voices?.call('cloakOn', { loudness: 0.8 });
      visit.say('Cloaked. The wardens cannot see you, the animals still can.', 5, 'cloak');
    } else {
      this.voices?.call('cloakOff', result === 'dropped' ? { loudness: 0.7 } : { loudness: 0.25, rate: 0.6 });
    }
  }

  private think(dt: number, clock: number, visit: Visit, prey: Prey): void {
    const around: Surroundings = {
      prey,
      visibleShare: (eye, target) => this.cover.visibleShare(visit, eye, target),
      dustAt: (x, z) => visit.storm.at(x, z),
      wind: visit.storm.wind,
      mercy: this.mercy,
      cloak: this.cloak.hiding,
    };
    for (const warden of this.wardens) {
      const hunted = this.hunters.get(warden);
      if (hunted) this.followRemoteHunt(dt, clock, warden, hunted, around);
      else {
        warden.update(dt, clock, around);
        for (const event of warden.events) this.react(event, warden, visit, prey);
      }
    }
  }

  private followRemoteHunt(
    dt: number,
    clock: number,
    warden: Warden,
    hunted: RemotePlayer,
    around: Surroundings,
  ): void {
    if (!hunted.you || warden.state !== 'lock') {
      this.hunters.delete(warden);
      warden.releaseElsewhere();
      return;
    }
    const { x, y, z, speed } = hunted.you;
    const prey = { x, y, z, speed, crouch: 0, exposed: true, machine: false, loudness: 0 };
    warden.update(dt, clock, { ...around, prey, cloak: 0, decidedElsewhere: true });
  }

  private react(event: WardenEvent, warden: Warden, visit: Visit, prey: Prey): void {
    if (event === 'noticed') {
      this.voices?.call('notice', { from: warden, loudness: 0.8 });
      visit.say('It noticed something. Stand still, or get behind a rock.', 5, 'stare');
    } else if (event === 'heard') {
      this.voices?.call('notice', { from: warden, loudness: 0.55, rate: 0.86 });
    } else if (event === 'locked') {
      this.raiseAlarm(warden, visit, prey);
    } else if (event === 'lost') {
      this.voices?.call('lost', { from: warden, loudness: 0.9 });
      visit.say('It lost you.', 3);
      visit.net?.warden?.(warden.id, false);
    } else {
      this.seizeScan(warden, visit);
    }
  }

  private raiseAlarm(warden: Warden, visit: Visit, prey: Prey): void {
    const key = visit.hud?.key('R', 'Cloak') ?? 'R';
    this.voices?.call('alert', { from: warden, loudness: 1.5 });
    visit.player.shake = Math.max(visit.player.shake, 0.5);
    visit.say(`The warden has you. Get out of its sight, or press ${key} to cloak.`, 5);
    visit.net?.warden?.(warden.id, true);
    this.frighten(visit, prey);
    const [helper] = this.wardens
      .filter((other) => other !== warden && other.state !== 'lock')
      .map((other) => ({ other, distance: flatDistance(other.position, prey) }))
      .filter(({ distance }) => distance < DETECTION.callsWithin)
      .sort((a, b) => a.distance - b.distance);
    helper?.other.investigate({ x: prey.x, y: prey.y - 1, z: prey.z }, true);
  }

  private seizeScan(warden: Warden, visit: Visit): void {
    this.mercy = DETECTION.mercySeconds;
    visit.player.shake = 1;
    this.voices?.call('seize', { loudness: 0.9 });
    visit.net?.warden?.(warden.id, false);
    const [latest] = [...visit.found]
      .filter(([species]) => !visit.stored.has(species))
      .sort(([, one], [, other]) => (other.at ?? 0) - (one.at ?? 0));
    if (!latest) {
      visit.say('The warden searched you and found nothing.', 5);
      return;
    }
    const [newest] = latest;
    visit.found.delete(newest);
    visit.known.delete(newest);
    visit.scanner.shares.delete(newest);
    visit.say(`The warden took your scan of the ${newest.name}. Scans stored in the pod are safe.`, 7);
  }

  private frighten(visit: Visit, place: { x: number; z: number }): void {
    if (visit.net && !visit.net.leads) return;
    for (const animal of visit.minds) {
      if (animal.a.plan.giant || flatDistance(animal.w, place) > DETECTION.frightensWithin) continue;
      animal.fear = Math.max(animal.fear, 1.1);
      animal.knows = Math.max(animal.knows, 0.8);
    }
  }

  private watchStampedes(visit: Visit): void {
    if (this.stampedePause > 0 || this.mercy > 0) return;
    for (const warden of this.wardens) {
      if (warden.state !== 'patrol' || warden.dust > 0.5) continue;
      const runner = visit.minds.find(
        (animal) => animal.do === 'flee' && flatDistance(animal.w, warden.position) < STAMPEDE_WITHIN,
      );
      if (!runner) continue;
      const { x, z } = runner.w;
      warden.investigate({ x, y: this.world.ground.height(x, z), z });
      this.voices?.call('notice', { from: warden, loudness: 0.6, rate: 0.9 });
      this.stampedePause = STAMPEDE_PAUSE;
      return;
    }
  }

  private explain(visit: Visit, prey: Prey): void {
    if (!prey.exposed || visit.time < 6) return;
    for (const { position, beam, dust } of this.wardens) {
      const distance = flatDistance(position, prey);
      const bearing = Math.atan2(position.x - prey.x, position.z - prey.z);
      const inView = Math.cos(bearing - visit.player.yaw) > 0.5;
      if (dust > 0.35 && distance < 40) {
        visit.say('The dust blinds the wardens. Their light does not reach far now.', 6, 'blind');
      } else if (inView && beam > 0.3 && distance < 42) {
        visit.say('A warden guards this place. Stay out of its light, or stand still in it.', 7, 'warden');
      }
    }
  }

  private showHelmet(dt: number, visit: Visit, prey: Prey, ride: Ride | null): void {
    const watchers = this.watchers;
    watchers.length = 0;
    let light = 0;
    let alarm = 0;
    let nearest = Infinity;
    const sin = Math.sin(visit.player.yaw);
    const cos = Math.cos(visit.player.yaw);
    for (const warden of this.activeWardens) {
      if (this.hunters.has(warden)) continue;
      if (warden.lightOnPrey > light) light = warden.lightOnPrey;
      if (warden.lightOnPrey > 0.02 && warden.alarm > alarm) alarm = warden.alarm;
      const distance = flatDistance(warden.position, prey);
      if (distance < nearest) nearest = distance;
      if (!prey.exposed) continue;
      const { state, suspicion, eager, position } = warden;
      const alert = state === 'stare' || state === 'lock' || (state === 'search' && eager);
      if (distance > WATCHER_WITHIN || (suspicion < 0.04 && !alert)) continue;
      const dx = position.x - prey.x;
      const dz = position.z - prey.z;
      const bearing = Math.atan2(dz * sin - dx * cos, dx * sin + dz * cos);
      watchers.push({ key: warden, bearing, suspicion, locked: state === 'lock' });
    }
    watchers.sort((a, b) => Number(b.locked) - Number(a.locked) || b.suspicion - a.suspicion);
    const { amount, charge, raised } = this.cloak;
    const relevant = raised || charge < 1 || watchers.length > 0 || nearest < CLOAK_HINT_WITHIN;
    this.helmet?.update(dt, {
      watchers,
      light,
      alarm,
      cloak: { amount, charge, raised },
      showCloak: visit.state === 'play' && !ride && relevant && !visit.opening?.landing,
    });
  }
}

export async function createDrones(options: DroneOptions): Promise<Drones> {
  return new Drones(options, await loadBodyModel(options.at ?? './drone/', options.quality ?? 1));
}
