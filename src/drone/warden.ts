import { Spring, approach, clamp, flatDistance, lerp, smoothstep } from './math.ts';
import { highestAround } from './patrol.ts';
import type { PatrolPose } from './patrol.ts';
import { conspicuousness, lightOn } from './sight.ts';
import { BLIND_DUST, DETECTION, EYE, FLIGHT, MOTION } from './tuning.ts';
import { Turner } from './turning.ts';
import type { Flat, Ground, Point, Prey } from './types.ts';

export type WardenState = 'patrol' | 'stare' | 'lock' | 'search';
export type WardenEvent = 'noticed' | 'heard' | 'locked' | 'lost' | 'seized';

export interface Route {
  poseAt(clock: number): PatrolPose;
}

export interface Surroundings {
  prey: Prey;
  visibleShare: (eye: Point, prey: Prey) => number;
  dustAt?: (x: number, z: number) => number;
  wind?: Point;
  mercy?: number;
  cloak?: number;
  decidedElsewhere?: boolean;
}

interface Aim {
  x: number;
  y: number;
  z: number;
  pace: number;
  light: number;
  frameYaw: number | null;
  target: Point | null;
}

const CHEST_BELOW_HEAD = 0.45;
const REMOTE_LOCK_LIMIT = 25;

const chestOf = (prey: Prey): Point => ({ x: prey.x, y: prey.y - CHEST_BELOW_HEAD, z: prey.z });

export class Warden {
  declare readonly id: number;
  declare readonly patrol: Route;
  readonly position: Point = { x: 0, y: 0, z: 0 };
  readonly velocity: Point = { x: 0, y: 0, z: 0 };
  readonly lean: Flat = { x: 0, z: 0 };
  readonly drift: Point = { x: 0, y: 0, z: 0 };
  readonly look: Point = { x: 0, y: 0, z: 1 };
  readonly events: WardenEvent[] = [];
  declare readonly phase: number;
  state: WardenState = 'patrol';
  yaw = 0;
  spin = 0;
  bank = 0;
  nod = 0;
  eyeYaw = 0;
  eyePitch = -0.4;
  beam = 0;
  alarm = 0;
  flicker = 1;
  reach = EYE.reach;
  dust = 0;
  suspicion = 0;
  lightOnPrey = 0;
  irisTurn = 0;
  sheet = 0;
  age = 0;
  eager = false;
  declare private readonly ground: Ground;
  declare private plan: PatrolPose;
  private secondsInState = 0;
  private secondsHeld = 0;
  private secondsBlind = 0;
  private secondsBored = 0;
  private readonly eyeTurn = new Turner(MOTION.eye);
  private readonly bodyTurn = new Turner(MOTION.body);
  private readonly tilt = new Spring(-0.4);
  private readonly leanX = new Spring();
  private readonly leanZ = new Spring();
  private readonly roll = new Spring();
  private readonly pitch = new Spring();
  private readonly lift = new Spring();
  private spot: Point | null = null;
  private groundBelow: number | null = null;
  private readonly hoverPlace: Point = { x: 0, y: 0, z: 0 };

  constructor(options: { id: number; patrol: Route; ground: Ground; phase?: number }) {
    this.id = options.id;
    this.patrol = options.patrol;
    this.ground = options.ground;
    this.phase = options.phase ?? 0;
    this.plan = this.patrol.poseAt(0);
    this.returnToPatrol(0);
  }

  returnToPatrol(clock: number): void {
    this.plan = this.patrol.poseAt(clock);
    Object.assign(this.position, { x: this.plan.x, y: this.plan.y, z: this.plan.z });
    Object.assign(this.velocity, { x: 0, y: 0, z: 0 });
    this.yaw = this.plan.yaw;
    this.eyeYaw = this.plan.lookYaw;
    this.bodyTurn.jump(this.yaw);
    this.eyeTurn.jump(this.eyeYaw);
    this.state = 'patrol';
    this.secondsInState = 0;
    this.suspicion = 0;
    this.secondsHeld = 0;
    this.secondsBlind = 0;
    this.spot = null;
    this.alarm = 0;
    this.beam = 0;
  }

  investigate(place: Point, eager = false): void {
    if (this.state === 'lock') return;
    this.spot = { ...place };
    this.eager = eager;
    if (this.state === 'search') this.secondsInState = Math.min(this.secondsInState, 1);
    else this.enter('search');
  }

  lockElsewhere(): void {
    this.enter('lock');
  }

  releaseElsewhere(): void {
    this.eager = false;
    this.suspicion = 0;
    this.secondsHeld = 0;
    this.spot = null;
    this.enter('patrol');
  }

  update(dt: number, clock: number, around: Surroundings): void {
    this.events.length = 0;
    if (!(dt > 0)) return;
    this.age += dt;
    this.secondsInState += dt;
    this.secondsBored = Math.max(0, this.secondsBored - dt);
    this.plan = this.patrol.poseAt(clock);
    this.dust = clamp(around.dustAt?.(this.position.x, this.position.z) ?? 0, 0, 1);
    this.reach = EYE.reach * (1 - 0.72 * this.dust);
    this.senseLight(around);
    if (this.state !== 'lock') this.growSuspicious(dt, around);
    const aim = this.decide(dt, around);
    this.fly(dt, aim, around.wind);
    this.turnEye(dt, aim);
    this.turnBody(dt, aim);
    this.shine(dt, aim.light);
  }

  private enter(state: WardenState): void {
    if (this.state === state) return;
    this.state = state;
    this.secondsInState = 0;
    if (state === 'stare') {
      Object.assign(this.hoverPlace, this.position);
      this.startle(1.1, -2.6);
      this.events.push('noticed');
    } else if (state === 'lock') {
      this.startle(-0.8, 3.4);
      this.events.push('locked');
    } else if (state === 'search') {
      this.startle(0.7, -1.2);
    }
  }

  private startle(upward: number, noseDown: number): void {
    this.lift.velocity += upward;
    this.pitch.velocity += noseDown;
  }

  private get blindedByDust(): boolean {
    return this.dust > BLIND_DUST;
  }

  private senseLight({ prey, visibleShare }: Surroundings): void {
    this.lightOnPrey = 0;
    if (!prey.exposed || this.beam <= 0.1) return;
    const light = lightOn(this.position, this.look, chestOf(prey), this.reach);
    if (light > 0) this.lightOnPrey = light * smoothstep(0.1, 0.7, this.beam) * visibleShare(this.position, prey);
  }

  private growSuspicious(dt: number, around: Surroundings): void {
    if (around.decidedElsewhere) return;
    const { prey, mercy = 0, cloak = 0 } = around;
    const indifferent = mercy > 0 || this.blindedByDust || cloak > 0.5;
    const distance = Math.hypot(prey.x - this.position.x, prey.y - this.position.y, prey.z - this.position.z);
    const closeness = lerp(1.25, 0.65, smoothstep(5, 24, distance));
    const boredom = this.secondsBored > 0 && prey.speed < 0.25 ? 0.35 : 1;
    const growth = indifferent
      ? 0
      : this.lightOnPrey * conspicuousness(prey) * closeness * boredom * (1 - 0.6 * this.dust);
    this.suspicion = clamp(this.suspicion + (growth > 0 ? growth : -DETECTION.fade) * dt, 0, 1);
    if (this.suspicion >= 1) {
      this.secondsHeld = 0;
      this.secondsBlind = 0;
      this.secondsBored = 0;
      this.enter('lock');
    } else if (this.suspicion > DETECTION.noticeAt && this.state !== 'stare' && this.secondsBored === 0) {
      this.spot = chestOf(prey);
      this.enter('stare');
    } else if (!indifferent && this.hears(prey)) {
      const guess = { x: Math.sin(this.age * 7) * 1.6, z: Math.cos(this.age * 5) * 1.6 };
      this.investigate({ x: prey.x + guess.x, y: prey.y - 0.6, z: prey.z + guess.z });
      this.events.push('heard');
    }
  }

  private hears(prey: Prey): boolean {
    return (
      this.state === 'patrol' &&
      this.secondsBored === 0 &&
      prey.exposed &&
      prey.loudness > 0 &&
      flatDistance(prey, this.position) < prey.loudness
    );
  }

  private decide(dt: number, around: Surroundings): Aim {
    const aim = this.aimFor(dt, around);
    if (this.blindedByDust) aim.light = 0;
    return aim;
  }

  private aimFor(dt: number, around: Surroundings): Aim {
    if (this.state === 'stare') return this.stare();
    if (this.state === 'lock') return this.hunt(dt, around);
    if (this.state === 'search') return this.search(around);
    return this.patrolling();
  }

  private patrolling(): Aim {
    const { x, y, z, scan, yaw } = this.plan;
    const behind = Math.hypot(x - this.position.x, z - this.position.z);
    const catchUp = clamp(behind * 1.5 - 6, 0, 6);
    return { x, y, z, pace: FLIGHT.dartPace + catchUp, light: scan, frameYaw: yaw, target: null };
  }

  private stare(): Aim {
    if (this.secondsInState > DETECTION.stareSeconds) {
      this.secondsBored = 5;
      this.suspicion = Math.min(this.suspicion, DETECTION.noticeAt * 0.5);
      this.enter('patrol');
    }
    return { ...this.hoverPlace, pace: FLIGHT.pace, light: 1, frameYaw: null, target: this.spot };
  }

  private hunt(dt: number, around: Surroundings): Aim {
    const { prey, visibleShare, mercy = 0, cloak = 0, decidedElsewhere = false } = around;
    const cloaked = !prey.exposed || cloak > 0.5;
    const distance = Math.hypot(prey.x - this.position.x, prey.y - this.position.y, prey.z - this.position.z);
    const inReach = !cloaked && distance < this.reach * 1.1 && this.dust < 0.75;
    const visible = decidedElsewhere || (inReach && visibleShare(this.position, prey) > 0.1);
    if (visible) {
      this.secondsBlind = 0;
      this.spot = chestOf(prey);
      if (this.lightOnPrey > 0.1 && !decidedElsewhere) this.secondsHeld += dt * clamp(this.lightOnPrey * 1.6, 0.35, 1);
    } else {
      this.secondsBlind += dt;
      this.secondsHeld = Math.max(0, this.secondsHeld - dt * 0.4);
    }
    const patience = cloaked ? DETECTION.loseCloakedSeconds : DETECTION.loseSeconds;
    if (this.secondsHeld >= DETECTION.seizeSeconds) this.seize();
    else if (
      this.blindedByDust ||
      this.secondsBlind > patience ||
      (mercy > 0 && !decidedElsewhere) ||
      (decidedElsewhere && this.secondsInState > REMOTE_LOCK_LIMIT)
    ) {
      this.loseTrack();
    }
    return this.circle(this.spot ?? chestOf(prey), 8, FLIGHT.chasePace, this.spot);
  }

  private seize(): void {
    this.secondsHeld = 0;
    this.suspicion = 0;
    this.secondsBored = 8;
    this.enter('patrol');
    this.events.push('seized');
  }

  private loseTrack(): void {
    this.suspicion = 0.2;
    this.eager = true;
    this.enter('search');
    this.events.push('lost');
  }

  private search({ mercy = 0 }: Surroundings): Aim {
    const spot = this.spot ?? { ...this.position, y: this.ground.height(this.position.x, this.position.z) };
    const glance = Math.floor(this.secondsInState / 1.15);
    const angle = glance * 2.4 + this.secondsInState * 0.35 + this.phase;
    const radius = glance ? Math.min(6, 2.6 + glance * 0.6) : 0.8;
    const x = spot.x + Math.sin(angle) * radius;
    const z = spot.z + Math.cos(angle) * radius;
    const target = { x, y: this.ground.height(x, z) + 0.5, z };
    const patience = DETECTION.searchSeconds * (this.eager ? 1 : 0.6);
    if (this.secondsInState > patience || mercy > 0) {
      this.secondsBored = 3;
      this.enter('patrol');
    }
    const distance = flatDistance(this.position, spot);
    return this.circle(
      spot,
      this.eager ? 9 : clamp(distance, 11, 20),
      this.eager ? FLIGHT.chasePace : FLIGHT.pace,
      target,
    );
  }

  private circle(spot: Point, distance: number, pace: number, target: Point | null): Aim {
    const offX = this.position.x - spot.x;
    const offZ = this.position.z - spot.z;
    const length = Math.hypot(offX, offZ) || 1;
    const x = spot.x + (offX / length) * distance;
    const z = spot.z + (offZ / length) * distance;
    const y = Math.max(highestAround(this.ground, x, z, 1.6) + 3.7, spot.y + 2.9);
    return { x, y, z, pace, light: 1, frameYaw: null, target };
  }

  private get gust(): number {
    if (this.dust <= 0.02) return 0;
    return Math.sin(this.age * 1.9 + this.phase) * 0.6 + Math.sin(this.age * 4.3 + this.phase * 2) * 0.4;
  }

  private fly(dt: number, aim: Aim, wind?: Point): void {
    const { position, velocity, dust, gust, phase, age } = this;
    const pull = this.state === 'patrol' ? 3 : 2.6;
    let wishX = (aim.x - position.x) * pull;
    let wishZ = (aim.z - position.z) * pull;
    const wish = Math.hypot(wishX, wishZ);
    if (wish > aim.pace) {
      wishX *= aim.pace / wish;
      wishZ *= aim.pace / wish;
    }
    if (wind) {
      wishX += wind.x * 0.1 * dust * (1 + gust);
      wishZ += wind.z * 0.1 * dust * (1 + gust);
    }
    const thrustX = clamp((wishX - velocity.x) * 3.2, -10, 10);
    const thrustZ = clamp((wishZ - velocity.z) * 3.2, -10, 10);
    velocity.x += thrustX * dt;
    velocity.z += thrustZ * dt;
    position.x += velocity.x * dt;
    position.z += velocity.z * dt;
    this.hover(dt, aim.y);
    this.drift.x = 0.16 * Math.sin(age * 0.47 + phase);
    this.drift.z = 0.16 * Math.cos(age * 0.39 + phase * 1.3);
    this.lean.x = this.leanX.toward(clamp(thrustX * 0.05 + velocity.x * 0.035, -0.46, 0.46), 62, dt, 0.84);
    this.lean.z = this.leanZ.toward(clamp(thrustZ * 0.05 + velocity.z * 0.035, -0.46, 0.46), 62, dt, 0.84);
  }

  private hover(dt: number, height: number): void {
    const { position, velocity, dust, gust, phase, age, ground } = this;
    const below = highestAround(ground, position.x, position.z, 1.2);
    this.groundBelow = approach(this.groundBelow ?? below, below, 4, dt);
    const bob = FLIGHT.bob * (Math.sin(age * 1.13 + phase) + 0.45 * Math.sin(age * 2.31 + phase * 1.7));
    const floor = this.groundBelow + FLIGHT.leastHeight - dust * 0.5;
    const wanted = Math.max(height - dust * 1.3, floor) + bob + dust * 0.35 * gust;
    velocity.y += clamp((wanted - position.y) * 9 - velocity.y * 5.2, -14, 14) * dt;
    position.y += velocity.y * dt;
    const lowest = ground.height(position.x, position.z) + 1.3;
    if (position.y < lowest) {
      position.y = lowest;
      velocity.y = Math.max(0, velocity.y);
    }
  }

  private turnEye(dt: number, aim: Aim): void {
    let { yaw, pitch } = this.eyeGoal(aim.target);
    yaw += this.dust * 0.22 * this.gust;
    pitch += this.dust * 0.1 * Math.sin(this.age * 5.7 + this.phase);
    pitch = clamp(pitch, EYE.lowest, EYE.highest);
    const stiffness = this.state === 'lock' ? 38 : this.state === 'patrol' ? 18 : 26;
    this.eyeYaw = this.eyeTurn.update(yaw, dt, stiffness);
    this.eyePitch = clamp(this.tilt.toward(pitch, 46, dt, 1.1), EYE.lowest - 0.1, EYE.highest + 0.1);
    this.look.x = Math.sin(this.eyeYaw) * Math.cos(this.eyePitch);
    this.look.y = Math.sin(this.eyePitch);
    this.look.z = Math.cos(this.eyeYaw) * Math.cos(this.eyePitch);
  }

  private eyeGoal(target: Point | null): { yaw: number; pitch: number } {
    const { position, plan, ground } = this;
    if (target) {
      const dx = target.x - position.x;
      const dz = target.z - position.z;
      return { yaw: Math.atan2(dx, dz), pitch: Math.atan2(target.y - position.y, Math.max(0.6, Math.hypot(dx, dz))) };
    }
    const x = position.x + Math.sin(plan.lookYaw) * plan.lookDistance;
    const z = position.z + Math.cos(plan.lookYaw) * plan.lookDistance;
    return { yaw: plan.lookYaw, pitch: Math.atan2(ground.height(x, z) + 0.3 - position.y, plan.lookDistance) };
  }

  private turnBody(dt: number, aim: Aim): void {
    const { bodyTurn, lift } = this;
    this.yaw = bodyTurn.update(aim.frameYaw ?? this.eyeGoal(aim.target).yaw, dt, 12);
    this.spin = bodyTurn.velocity;
    const winding = bodyTurn.phase === 'wind';
    if (bodyTurn.released) this.startle(1, -1.4);
    this.drift.y = lift.toward(winding ? -0.1 : 0, 70, dt, 0.64);
    this.bank = this.roll.toward(clamp(-this.spin * MOTION.bank, -MOTION.deepestBank, MOTION.deepestBank), 90, dt, 0.8);
    this.nod = this.pitch.toward(winding ? 0.12 : 0, 80, dt, 0.7);
  }

  private shine(dt: number, light: number): void {
    this.flicker = 1 - this.stutter() * smoothstep(0.05, 0.4, this.dust);
    this.beam = approach(this.beam, light, light > this.beam ? 3.2 : 4.5, dt);
    this.alarm = approach(this.alarm, this.alarmLevel(), 6, dt);
    this.irisTurn += dt * (this.state === 'lock' ? 9 : 1.2 + 4.5 * this.beam);
  }

  private stutter(): number {
    if (this.dust <= 0.08) return 0;
    const wave =
      0.5 +
      0.5 * Math.sin(this.age * 23 + 3 * Math.sin(this.age * 7.3 + this.phase)) * Math.sin(this.age * 3.1 + this.phase);
    return smoothstep(0.25 + 0.5 * this.dust, 0.15 + 0.35 * this.dust, wave);
  }

  private alarmLevel(): number {
    if (this.state === 'lock') return 1;
    if (this.state === 'search' && this.eager) return 0.45;
    return this.state === 'stare' ? 0.22 : 0;
  }
}
