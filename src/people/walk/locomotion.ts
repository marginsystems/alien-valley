import { Euler, Matrix4, Quaternion, Vector3 } from 'three';
import type { Point } from '../../world/types.ts';
import {
  clamp,
  follow,
  lerp,
  smooth,
  smoothest,
  softPlus,
  wrap01,
  wrapAngle,
  type Knot,
  type Spring,
} from './curves.ts';
import { FOOTING, LEG_SHAPE, closest, foothold, sidestep, type Along, type Spot } from './footing.ts';
import { GRAVITY, REFERENCE_LEG, flight, gaitAt, type Gait } from './gaits.ts';
import {
  ballistic,
  deepest,
  glide,
  rebound,
  sinks,
  touchdown,
  windup,
  type Dip,
  type Fall,
  type Moment,
  type Path,
} from './leap.ts';
import { LIMITS, RAD, limit } from './limits.ts';
import { BONES, type Pose } from './pose.ts';
import type { Limbs } from './rig.ts';
import type { Touch } from './sole.ts';

const TAU = Math.PI * 2;
const MAX_STEP = 1 / 120;
const X = new Vector3(1, 0, 0),
  Y = new Vector3(0, 1, 0),
  Z = new Vector3(0, 0, 1);
const FEEL = {
  tempo: 0.07,
  engage: 0.13,
  facing: 0.07,
  surge: 0.24,
  lead: 0.1,
  openIn: 42 * RAD,
  openOut: 58 * RAD,
  slip: 0.045,
  wait: 0.05,
  intent: 0.22,
  hips: 0.12,
  lean: 0.13,
  arms: 0.17,
  gaze: 0.13,
  leanGain: 0.55,
  maxLean: 15 * RAD,
  stay: 0.2,
  leave: 0.12,
  coast: 0.025,
  spare: 3,
  yield: 8,
  sag: 0.07,
  give: 0.04,
  reach: 0.03,
  brink: [0.04, 0.08],
  trust: 4,
  settle: [0.01, 0.06],
  foresight: 0.13,
  brace: 11,
  heel: 0.3,
  shift: 0.03,
  roll: 22,
  lower: 5.5,
  straightest: [10, 14],
  stepError: 0.085,
  stepYaw: 32 * RAD,
  plan: 0.025,
  aside: 0.008,
  shy: 0.05,
  cut: 0.08,
  replan: 0.5,
  ownSide: 0.3,
  apart: 0.018,
  lock: 4,
  cross: 16,
} as const;
const LEAP = {
  depth: [0.1, 0.5, 0.3],
  absorb: [0.05, 0.42, 0.26],
  one: 0.62,
  toes: 50,
  ball: 16,
  off: 17,
  on: 22,
  pushed: 27,
  force: 2.4,
  heel: 0.8,
  hop: 0.27,
  sink: [0.27, 0.19],
  over: 0.9,
  back: 0.42,
  bow: 2,
  coast: 0.028,
  land: 0.2,
  stride: 0.42,
  behind: 0.42,
  pace: 2.6,
  spin: 6,
  turn: 0.3,
  twist: 1,
  patience: 0.5,
  steady: 7,
  still: 1.5,
  risen: 0.05,
  shortest: 0.16,
  single: 0.4,
  fast: 2,
  moving: 0.5,
} as const;
const HANG = { flex: 14, knee: 78, ankle: 14 };
const TRAIL = { flex: -10, knee: 62, ankle: 20 };
const REST = {
  shoulder: 1.5,
  shoulderSwing: 0,
  elbow: 11,
  elbowSwing: 0,
  abduct: 6.5,
  inward: 9,
  lean: 0,
  chestYaw: 0,
};
type Upper = keyof typeof REST;
export const FOLLOW_THROUGH = Object.freeze({ chest: 0.025, shoulder: 0.045, elbow: 0.1, wrist: 0.16 });
const LANDING = 0.5;
const SOFT = 0.03;
const STEP = 1 / 120;
const AHEAD = { ankle: 3.5, knee: 4, hip: 4, lock: 5 };
const cos = (cycles: number) => Math.cos(TAU * cycles);

const e = new Euler(),
  m4 = new Matrix4(),
  ax = new Vector3(),
  ay = new Vector3(),
  az = new Vector3(),
  va = new Vector3() as Along,
  vb = new Vector3() as Along,
  qa = new Quaternion(),
  qb = new Quaternion();

const FLEX = 0,
  ABDUCT = 1,
  TWIST = 2,
  KNEE = 3,
  ANKLE = 4,
  ROLL = 5,
  FOOT_YAW = 6,
  TOE = 7,
  COUNT = 8;

type Angles = Float64Array;
interface Leg extends Spot {
  sign: number;
  offset: number;
  swinging: boolean;
  ankle: Vector3;
  pitch: number;
  contact: string;
  s: number;
  from: number;
  angles: Angles;
  history: Angles[];
  start: Angles;
  hang: Spring[];
  rate: Angles;
  path: Angles;
  bend: Angles;
  ends: Angles[];
  pitches: number[];
  pitch0: number;
  swept: number;
  push: number;
  pitchRate: number;
  target: Spot;
  planned: Spring[];
  fresh: boolean;
  hand: number;
  slip: Slip[];
  shift: Spring;
  pivot: Spring;
  bow: Spring;
  aside: Spring[];
  way: number;
  rel: number;
  near: number;
  px: number;
  pz: number;
  held: number;
  p: number;
  hung: boolean;
  since: number;
  high: number;
  dash: Point;
  late?: number;
}
interface Slip extends Spring {
  was: number;
  rate: number;
}
interface Root extends Spot {
  vx: number;
  vz: number;
  look: number;
}
interface Going extends Spot {
  vx: number;
  vz: number;
}
interface Pelvis {
  p: Vector3;
  q: Quaternion;
  yaw: number;
  drop: number;
  tilt: number;
  list: number;
}
interface Bent {
  thigh: Quaternion;
  knee: number;
}
interface Rolled {
  ankle: Vector3;
  foot: Quaternion;
  toe: number;
  contact: string;
}
interface Style {
  bounce: number;
  arms: number;
  lean: number;
  width: number;
  hips: number;
  cadence: number;
  elbow: number;
}
interface Jump {
  height?: number;
  feet?: 'any' | 'left' | 'right';
  times?: number;
}
interface Course extends Path {
  down?: number;
  speed?: number;
}
interface Asked {
  since: number;
  height: number;
  times: number;
  feet: Leg[];
}
interface Leap {
  feet: Leg[];
  one: boolean;
  times: number;
  height: number;
  away: number;
  side: number;
  depth: number;
  absorb: number;
  knee: number;
  toes: number;
  spent: boolean;
  off: Moment;
  low: number;
  stage: 'shift' | 'floor' | 'air';
  hop: number;
  strike: number;
  landed: boolean;
}
interface Bound {
  leg: Leg;
  other: Leg;
  height: number;
  flight: Fall;
  low: number;
  push: number;
  air: boolean;
  from: number;
  way: number;
  start: number;
  begin: number;
  quick: number;
}
interface Start {
  style?: Partial<Style>;
  x?: number;
  z?: number;
  yaw?: number;
}

function decodeLeg(a: Angles, yaw: number, thigh: Quaternion, shin: Quaternion, foot: Quaternion, toe: Quaternion) {
  thigh.setFromAxisAngle(Y, yaw).multiply(qa.setFromEuler(e.set(-a[FLEX], a[TWIST], a[ABDUCT], 'XZY')));
  shin.copy(thigh).multiply(qa.setFromAxisAngle(X, a[KNEE]));
  foot.copy(shin).multiply(qa.setFromEuler(e.set(a[ANKLE], a[FOOT_YAW], a[ROLL], 'XZY')));
  toe.copy(foot).multiply(qa.setFromAxisAngle(X, -a[TOE]));
}
function encodeLeg(a: Angles, yaw: number, thigh: Quaternion, knee: number, foot: Quaternion, toe: number) {
  qa.setFromAxisAngle(Y, -yaw).multiply(thigh);
  e.setFromQuaternion(qa, 'XZY');
  a[FLEX] = -e.x;
  a[ABDUCT] = e.z;
  a[TWIST] = e.y;
  a[KNEE] = knee;
  qb.copy(thigh).multiply(qa.setFromAxisAngle(X, knee)).invert().multiply(foot);
  e.setFromQuaternion(qb, 'XZY');
  a[ANKLE] = e.x;
  a[ROLL] = e.z;
  a[FOOT_YAW] = e.y;
  a[TOE] = toe;
}

export class Locomotion {
  declare body: Limbs;
  declare leg: number;
  declare scale: number;
  declare straight: number;
  declare reach: number;
  declare style: Style;
  declare gait: Gait;
  declare pose: Pose;
  declare legs: Leg[];
  declare phase: number;
  declare time: number;
  declare active: boolean;
  declare backwards: boolean;
  declare root: Root;
  declare vx: Spring;
  declare vz: Spring;
  declare turn: Spring;
  declare hips: Spring;
  declare sideways: Spring;
  declare engaged: Spring;
  declare drop: Spring;
  declare leanX: Spring;
  declare leanZ: Spring;
  declare look: Spring;
  declare facing: Spring;
  declare pelvisYaw: Spring;
  declare lag: number;
  declare upper: Record<Upper, Spring>;
  declare hurry: Spring;
  declare surge: Spring;
  declare ahead: Spring;
  declare brace: Spring;
  declare cutting: Spring;
  declare stretch: number;
  declare travel: number;
  declare lastYaw: number;
  declare asked: Asked | null;
  declare leap: Leap | null;
  declare bound: Bound | null;
  declare path: Course | null;
  declare clock: number;
  declare low: number;
  declare base: number;
  declare heights: number[];
  declare over: Spring;
  declare swing: Spring;
  declare fold: Spring;
  declare speed: number;
  declare leanPitch: number;
  declare leanSide: number;
  declare idleSway: number;
  declare lifting: Leg | null;
  constructor(body: Limbs, { style = {}, x = 0, z = 0, yaw = 0 }: Start = {}) {
    this.body = body;
    this.leg = body.thigh + body.calf + body.ankle;
    this.scale = this.leg / REFERENCE_LEG;
    this.straight = this.#span(2);
    this.reach = this.#span(FEEL.straightest[0]);
    this.style = { bounce: 1, arms: 1, lean: 0, width: 0, hips: 1, cadence: 1, elbow: 0, ...style };
    this.gait = {} as Gait;
    this.pose = {
      position: new Vector3(),
      world: Object.fromEntries(BONES.map((name) => [name, new Quaternion()])),
    };
    const side = (sign: number, offset: number): Leg => ({
      sign,
      offset,
      swinging: false,
      x: 0,
      z: 0,
      yaw: 0,
      ankle: new Vector3(),
      pitch: 0,
      contact: 'flat',
      s: 0,
      from: 0,
      angles: new Float64Array(COUNT),
      history: [new Float64Array(COUNT), new Float64Array(COUNT), new Float64Array(COUNT)],
      start: new Float64Array(COUNT),
      hang: Array.from({ length: COUNT }, () => ({ x: 0, v: 0 })),
      rate: new Float64Array(COUNT),
      path: new Float64Array(COUNT),
      bend: new Float64Array(COUNT),
      ends: [new Float64Array(COUNT), new Float64Array(COUNT)],
      pitches: [0, 0, 0],
      pitch0: 0,
      swept: 0,
      push: 0,
      pitchRate: 0,
      target: { x: 0, z: 0, yaw: 0 },
      planned: [
        { x: 0, v: 0 },
        { x: 0, v: 0 },
        { x: 0, v: 0 },
      ],
      fresh: false,
      hand: 0,
      slip: Array.from({ length: COUNT }, () => ({ x: 0, v: 0, was: 0, rate: 0 })),
      shift: { x: 0, v: 0 },
      pivot: { x: 0, v: 0 },
      bow: { x: 0, v: 0 },
      aside: [
        { x: 0, v: 0 },
        { x: 0, v: 0 },
      ],
      way: 0,
      rel: 0,
      near: 0.5,
      px: 0,
      pz: 0,
      held: 0,
      p: 0,
      hung: false,
      since: 0,
      high: 0,
      dash: { x: 0, z: 0 },
    });
    this.legs = [side(1, 0), side(-1, 0.5)];
    this.reset(x, z, yaw);
  }

  reset(x = 0, z = 0, yaw = 0): void {
    this.phase = 0;
    this.time = 0;
    this.active = false;
    this.backwards = false;
    this.root = { x, z, yaw, vx: 0, vz: 0, look: yaw };
    this.vx = { x: 0, v: 0 };
    this.vz = { x: 0, v: 0 };
    this.turn = { x: 0, v: 0 };
    this.hips = { x: 0, v: 0 };
    this.sideways = { x: 0, v: 0 };
    this.engaged = { x: 0, v: 0 };
    this.drop = { x: 0, v: 0 };
    this.leanX = { x: 0, v: 0 };
    this.leanZ = { x: 0, v: 0 };
    this.look = { x: 0, v: 0 };
    this.facing = { x: yaw, v: 0 };
    this.pelvisYaw = { x: yaw, v: 0 };
    this.lag = 0;
    this.upper = Object.fromEntries(Object.entries(REST).map(([key, x]) => [key, { x, v: 0 }])) as Record<
      Upper,
      Spring
    >;
    this.hurry = { x: 0, v: 0 };
    this.surge = { x: 0, v: 0 };
    this.ahead = { x: 1, v: 0 };
    this.brace = { x: 0, v: 0 };
    this.cutting = { x: 0, v: 0 };
    this.stretch = 0;
    this.travel = 0;
    this.lastYaw = yaw;
    this.asked = this.leap = this.bound = this.path = null;
    this.clock = this.low = this.base = 0;
    this.heights = [0, 0, 0];
    this.over = { x: 0, v: 0 };
    this.swing = { x: 0, v: 0 };
    this.fold = { x: 0, v: 0 };
    for (const leg of this.legs) {
      leg.swinging = false;
      leg.pivot.x = leg.pivot.v = leg.shift.x = leg.shift.v = leg.held = leg.pitch = 0;
      leg.pitches.fill(0);
      this.#neutral(leg, x, z, yaw, leg);
    }
    this.#step(MAX_STEP, this.root);
    for (const leg of this.legs) for (const h of leg.history) h.set(leg.angles);
  }

  update(dt: number, next: Going & { look?: number }): Pose {
    if (!(dt > 0)) return this.pose;
    const from = { ...this.root },
      n = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-9)),
      now = {} as Root;
    const turn = wrapAngle(next.yaw - from.yaw),
      look = next.look ?? next.yaw,
      lookTurn = wrapAngle(look - from.look);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      now.x = lerp(from.x, next.x, t);
      now.z = lerp(from.z, next.z, t);
      now.vx = lerp(from.vx, next.vx, t);
      now.vz = lerp(from.vz, next.vz, t);
      now.yaw = from.yaw + turn * t;
      now.look = from.look + lookTurn * t;
      this.#step(dt / n, now);
    }
    this.root = { ...now };
    return this.pose;
  }

  jump({ height = 0.35, feet = 'any', times = 1 }: Jump = {}): void {
    if (!(times >= 1)) return;
    this.asked = {
      since: this.time,
      height: clamp(height, 0.02, 0.8),
      times,
      feet: feet === 'left' ? [this.legs[0]] : feet === 'right' ? [this.legs[1]] : this.legs,
    };
  }
  land(): void {
    this.asked = null;
    if (this.leap) this.leap.times = 1;
  }
  get airborne(): boolean {
    return this.legs.every((leg) => leg.swinging);
  }
  get grip(): number {
    if (this.leap && this.leap.stage !== 'air') return this.leap.landed ? 0.3 : this.leap.away ? 0.1 : 0.02;
    return this.leap || this.bound ? 0.1 : 1;
  }

  #span(degrees: number) {
    const { thigh, calf } = this.body;
    return Math.sqrt(thigh ** 2 + calf ** 2 + 2 * thigh * calf * Math.cos(degrees * RAD));
  }

  #neutral(leg: Leg, x: number, z: number, yaw: number, out: Spot) {
    const half = this.body.hip[0] * 1.08 + this.style.width / 2,
      back = this.body.hip[2] - 0.028 * this.scale,
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    out.x = x + c * leg.sign * half + s * back;
    out.z = z - s * leg.sign * half + c * back;
    out.yaw = yaw + leg.sign * 8 * RAD;
    return out;
  }

  #pelvis(phase: number, x: number, z: number, yaw: number, out: Pelvis, drop = this.drop.x, later = 0) {
    const g = this.gait,
      on = this.engaged.x,
      half = g.duty / 2,
      { hip } = this.body;
    const support = lerp(0.31, half, g.run);
    const wave = g.walkBounce * cos(2 * (phase - 0.31)) + (g.run > 0 ? g.run * flight(phase, g.duty, g.cadence) : 0);
    const y = this.path ? this.path.at(this.clock + later) : 0,
      set = this.leap || this.bound,
      deep = Math.max(0, this.base - y),
      low = (deep * deep) / (deep + 0.02),
      height =
        this.leg * lerp(0.996, g.hipHeight, set ? 0 : on) +
        (set ? 0 : this.style.bounce * on * wave) -
        (this.leap ? 0 : drop) +
        y;
    if (later === 0) this.low = low;
    out.yaw = yaw - on * this.style.hips * g.pelvisYaw * RAD * cos(phase - lerp(0, -0.05, g.run));
    out.list = on * this.style.hips * g.pelvisList * RAD * cos(phase - lerp(0.13, half, g.run));
    out.tilt =
      (on * g.pelvisTilt + 0.35 * (this.leanPitch / RAD)) * RAD +
      on * 1.2 * RAD * cos(2 * (phase - 0.05)) +
      0.5 * LEAP.bow * low;
    const sway = on * g.sway * cos(phase - support) + this.idleSway + this.over.x;
    const back = LEAP.back * low,
      lift = this.leg * 0.32,
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    out.q.setFromEuler(e.set(out.tilt, out.yaw, out.list, 'YXZ'));
    out.p.set(x + c * sway - s * back + lift * this.leanX.x, height, z - s * sway - c * back + lift * this.leanZ.x);
    out.p.y -= hip[1];
    out.drop = drop;
    return out;
  }

  #hipJoint(leg: Leg, pelvis: Pelvis, out: Vector3) {
    const { hip } = this.body;
    return out
      .set(leg.sign * hip[0], hip[1], hip[2])
      .applyQuaternion(pelvis.q)
      .add(pelvis.p);
  }

  #pitch(u: number) {
    const g = this.gait;
    const land = g.landPitch * (1 - smooth(u / g.flatAt)),
      t = clamp((u - g.riseAt) / (1 - g.riseAt), 0, 1.2);
    const roll = this.engaged.x * lerp(0.45, 1, smooth(this.travel / 0.9));
    return roll * (land - g.offPitch * Math.pow(t, g.rise)) * RAD;
  }

  #progress(leg: Leg, u: number, root: Point, heading: number, speed: number) {
    const g = this.gait,
      moving = smooth((speed - 0.2) / 0.8);
    if (moving === 0) return u;
    const travel = Math.max((speed * g.duty) / g.cadence, 0.25 * this.leg),
      { hip } = this.body,
      half = leg.sign * hip[0],
      x = root.x + Math.cos(heading) * half + Math.sin(heading) * hip[2] - leg.x,
      z = root.z - Math.sin(heading) * half + Math.cos(heading) * hip[2] - leg.z;
    const passed = clamp(g.reach + (x * this.vx.x + z * this.vz.x) / speed / travel, 0, 1.2);
    return lerp(u, passed, moving * smooth((Math.max(u, passed - 0.25) - 0.2) / 0.35));
  }

  #roll<T extends Rolled>(plant: Spot, pitch: number, out: T) {
    const { ankle, ball, rear, front } = this.body;
    let forward: number, up: number;
    out.toe = 0;
    if (pitch >= 0) {
      rear(pitch, spot);
      forward = spot.forward;
      up = spot.up;
      out.contact = pitch > 0.6 * RAD ? 'heel' : 'flat';
    } else {
      const p = -pitch,
        over = softPlus(p - 46 * RAD, 14 * RAD),
        rise = ankle - ball[0];
      front(-over, spot);
      forward = ball[1] + spot.forward - ball[1] * Math.cos(p) + rise * Math.sin(p);
      up = spot.up + ball[1] * Math.sin(p) + rise * Math.cos(p);
      out.toe = p - over;
      out.contact = over > 0.6 * RAD ? 'toe' : p > 0.6 * RAD ? 'ball' : 'flat';
    }
    const s = Math.sin(plant.yaw),
      c = Math.cos(plant.yaw);
    out.ankle.set(plant.x + s * forward, up, plant.z + c * forward);
    out.foot.setFromEuler(e.set(-pitch, plant.yaw, 0, 'YXZ'));
    return out;
  }

  #reachLeg(hip: Vector3, ankle: Vector3, facing: number, out: Bent, soft = 0, least = 0) {
    ay.subVectors(hip, ankle);
    az.set(Math.sin(facing), 0, Math.cos(facing));
    return this.#bend(hip, ankle, ax.crossVectors(ay, az), out, soft, least);
  }

  #bend(hip: Vector3, ankle: Vector3, axis: Vector3, out: Bent, soft = 0, least = 0) {
    const { thigh, calf } = this.body,
      full = (thigh + calf) * 0.99999;
    ay.subVectors(hip, ankle);
    let d = Math.max(ay.length(), Math.abs(thigh - calf) + 0.02);
    if (d > full - soft) d = soft > 0 ? full - soft * Math.exp((full - soft - d) / soft) : full;
    ay.normalize();
    ax.copy(axis).addScaledVector(ay, -axis.dot(ay)).normalize();
    az.crossVectors(ax, ay);
    let knee = Math.acos(clamp((d * d - thigh * thigh - calf * calf) / (2 * thigh * calf), -1, 1));
    if (least > 0) knee = least + softPlus(knee - least, FEEL.yield * RAD);
    const lead = Math.atan2(calf * Math.sin(knee), thigh + calf * Math.cos(knee));
    out.thigh.setFromRotationMatrix(m4.makeBasis(ax, ay, az)).multiply(qa.setFromAxisAngle(X, -lead));
    out.knee = knee;
    return out;
  }

  #stanceAngles(leg: Leg, plant: Spot, pitch: number, pelvis: Pelvis, angles: Angles) {
    const o = scratch;
    this.#roll(plant, pitch, o);
    this.#hipJoint(leg, pelvis, va);
    const facing = pelvis.yaw + 0.5 * wrapAngle(plant.yaw - pelvis.yaw);
    this.#reachLeg(va, o.ankle, facing, o);
    encodeLeg(angles, pelvis.yaw, o.thigh, o.knee, o.foot, o.toe);
    return o;
  }

  #within(leg: Leg, spot: Spot, pelvis: Pelvis) {
    const o = scratch;
    this.#roll(spot, this.#pitch(0), o);
    this.#hipJoint(leg, pelvis, va);
    const dx = o.ankle.x - va.x,
      dz = o.ankle.z - va.z,
      flat = Math.hypot(dx, dz),
      falling = !!(this.bound || this.leap),
      high = va.y + pelvis.drop - (falling ? 0 : FEEL.give * this.scale) - o.ankle.y,
      most = Math.sqrt(Math.max(0.01, (falling ? this.#span(LEAP.on) : this.reach) ** 2 - high ** 2)),
      back = softPlus(flat - most, 0.03 * this.scale) / Math.max(flat, 1e-6);
    spot.x -= dx * back;
    spot.z -= dz * back;
  }

  #shortfall(leg: Leg, plant: Spot, pitch: number, pelvis: Pelvis, reach = this.reach) {
    const o = scratch;
    this.#roll(plant, pitch, o);
    this.#hipJoint(leg, pelvis, va);
    const flat = (va.x - o.ankle.x) ** 2 + (va.z - o.ankle.z) ** 2,
      room = Math.sqrt(Math.max(0.01, reach ** 2 - flat));
    return va.y + pelvis.drop - (o.ankle.y + room);
  }

  #ahead(t: number, root: Point, heading: number, out: Going) {
    const T = FEEL.foresight,
      k = T * (1 - Math.exp(-t / T)),
      far = T * (t - k);
    out.x = root.x + this.vx.x * t + this.vx.v * far;
    out.z = root.z + this.vz.x * t + this.vz.v * far;
    out.vx = this.vx.x + this.vx.v * k;
    out.vz = this.vz.x + this.vz.v * k;
    const jump = this.leap || this.bound;
    out.yaw =
      heading +
      (jump ? this.pelvisYaw.v * FEEL.wait * (1 - Math.exp(-t / FEEL.wait)) : clamp(this.turn.x * k * 1.6, -1.1, 1.1));
    return out;
  }

  #aim(leg: Leg, seconds: number, root: Point, heading: number, out: Spot) {
    const g = this.gait,
      stance = g.duty / g.cadence,
      then = this.#ahead(seconds, root, heading, soon);
    const yaw = then.yaw + clamp(this.turn.x * FEEL.lead + this.lag, -1, 1);
    const on = this.engaged.x;
    const idle = this.#neutral(leg, 0, 0, yaw, spare);
    const moving = smooth(Math.hypot(this.vx.x, this.vz.x) / 0.9);
    const aside = Math.abs(this.vx.x * Math.cos(yaw) - this.vz.x * Math.sin(yaw)) / (2 * g.cadence);
    const half = Math.max(
      lerp(this.body.hip[0] * 1.08, g.width / 2, moving) + this.style.width / 2,
      moving * Math.min(0.24 * this.scale, 0.5 * (aside + FOOTING.beside * this.scale)),
    );
    const s = Math.sin(yaw),
      c = Math.cos(yaw),
      back = this.body.hip[2] - 0.028 * this.scale * (1 - moving);
    const slowing = this.vx.v * this.vx.x + this.vz.v * this.vz.x < 0,
      brake = (slowing ? 0.008 : 0.005) * this.scale;
    const bx = clamp(-this.vx.v * brake, -0.12, 0.12),
      bz = clamp(-this.vz.v * brake, -0.12, 0.12);
    out.x = then.x + c * leg.sign * half + s * back + then.vx * stance * g.reach + bx;
    out.z = then.z - s * leg.sign * half + c * back + then.vz * stance * g.reach + bz;
    out.yaw = lerp(idle.yaw, yaw + leg.sign * 5 * RAD + 0.3 * this.sideways.x, moving * on);
    const other = this.legs[leg === this.legs[0] ? 1 : 0],
      hip = leg.sign * this.body.hip[0];
    under.x = then.x + c * hip + then.vx * stance * g.reach;
    under.z = then.z - s * hip + then.vz * stance * g.reach;
    const before = other.swinging && other.s > leg.s ? other.target : other;
    return foothold(out, before, leg.sign, yaw, under, this.leg, this.scale);
  }

  #step(dt: number, root: Root) {
    const g = this.gait;
    this.time += dt;
    follow(this.vx, root.vx, dt, FEEL.tempo);
    follow(this.vz, root.vz, dt, FEEL.tempo);
    let goal = this.facing.x + wrapAngle(root.yaw - this.facing.x);
    if (this.leap || this.bound) {
      const hips =
        this.pelvisYaw.x - this.hips.x + TAU * Math.round((this.facing.x - this.pelvisYaw.x + this.hips.x) / TAU);
      goal = clamp(goal, hips - LEAP.twist, hips + LEAP.twist);
    }
    root = { ...root, yaw: follow(this.facing, goal, dt, FEEL.facing) };
    const spin = wrapAngle(root.yaw - this.lastYaw) / dt;
    this.lastYaw = root.yaw;
    follow(this.turn, clamp(spin, -14, 14), dt, 0.05);
    const speed = Math.hypot(this.vx.x, this.vz.x),
      moving = smooth((speed - 0.05) / 0.5);
    this.speed = speed;

    const travel = speed > 1e-4 ? wrapAngle(Math.atan2(this.vx.x, this.vz.x) - root.yaw) : 0;
    const share = lerp(0.42, 0.62, g.run ?? 0);
    const along = speed > 1e-4 ? (this.vx.v * this.vx.x + this.vz.v * this.vz.x) / speed ** 2 : 0,
      kept = Math.min(0, along) * smooth(speed / 0.6),
      nx = this.vx.x + FEEL.intent * (this.vx.v - kept * this.vx.x),
      nz = this.vz.x + FEEL.intent * (this.vz.v - kept * this.vz.x),
      pace = Math.hypot(nx, nz),
      soonest = pace > 0.05 ? wrapAngle(Math.atan2(nx, nz) - root.yaw) : travel,
      free = sidestep(Math.max(g.stride || 0.1, pace / (g.cadence || 1)), this.scale);
    const turned = (axis: number) =>
      smooth((Math.max(speed, pace) - 0.05) / 0.5) *
      Math.sign(axis) *
      Math.min(75 * RAD, Math.max(share * Math.abs(axis), Math.abs(axis) - free));
    const front = turned(soonest),
      rear = turned(wrapAngle(soonest - Math.PI));
    if (pace > 0.3) {
      const cost =
        Math.abs(rear - this.hips.x) - Math.abs(front - this.hips.x) + 1.1 * (Math.PI / 2 - Math.abs(soonest)) + 0.25;
      if (cost < -0.2) this.backwards = true;
      else if (cost > 0.2) this.backwards = false;
    }
    follow(this.hips, this.backwards ? rear : front, dt, FEEL.hips);
    const heading = this.#wait(root.yaw + this.hips.x, dt),
      offset = wrapAngle(travel + root.yaw - heading),
      off = wrapAngle(this.backwards ? offset - Math.PI : offset),
      bend = Math.min(Math.PI / 2, Math.max(0, Math.abs(off) - 25 * RAD) * (90 / 65)),
      forward = follow(this.ahead, lerp(1, (this.backwards ? -1 : 1) * Math.cos(bend), moving), dt, 0.07);
    follow(this.sideways, clamp(this.backwards ? wrapAngle(offset - Math.PI) : offset, -1, 1), dt, FEEL.hips);
    const surge = Math.hypot(this.vx.x + FEEL.surge * this.vx.v, this.vz.x + FEEL.surge * this.vz.v) - speed;
    follow(this.surge, Math.max(0, surge, this.bound ? LEAP.pace * Math.sqrt(this.scale) - speed : 0), dt, 0.05);
    gaitAt(speed + this.surge.x, this.leg, forward, g);
    const force = Math.hypot(this.vx.v, this.vz.v);
    follow(this.hurry, smooth(this.stretch / (0.09 * this.leg)), dt, 0.03);
    g.cadence *=
      this.style.cadence *
      (1 + 0.24 * Math.tanh(force / 8)) *
      (1 + 0.75 * this.hurry.x) *
      (1 + 1 * (1 - 0.6 * g.run) * smooth(Math.abs(this.turn.x) / 4 + Math.abs(this.lag) / 1.2));

    const push = FEEL.leanGain / GRAVITY;
    const lx = this.vx.v * push,
      lz = this.vz.v * push;
    const l = Math.hypot(lx, lz),
      cap = l > 1e-6 ? (FEEL.maxLean * Math.tanh(l / FEEL.maxLean)) / l : 1;
    follow(this.leanX, lx * cap, dt, FEEL.lean);
    follow(this.leanZ, lz * cap, dt, FEEL.lean);
    const s = Math.sin(root.yaw),
      c = Math.cos(root.yaw);
    this.leanPitch = s * this.leanX.x + c * this.leanZ.x;
    this.leanSide = c * this.leanX.x - s * this.leanZ.x;

    const braking = this.vx.v * this.vx.x + this.vz.v * this.vz.x < 0 ? smooth(force / 9) : 0;
    this.reach = this.#span(lerp(...FEEL.straightest, g.run) + FEEL.brace * follow(this.brace, braking, dt, 0.05));
    const cut = smooth(force / 4 + Math.abs(this.turn.x) / 4);
    follow(this.cutting, cut, dt, cut > this.cutting.x ? 0.03 : 0.2);
    this.travel = speed;
    if (this.path) {
      this.clock += dt;
      if (!this.leap && !this.bound && this.clock >= this.path.time) this.path = null;
    }
    if (this.asked && !this.leap && !this.bound) this.#ready(speed, root, heading);
    if (!this.leap) this.#schedule(dt, root, heading, speed);
    const on = follow(this.engaged, this.active ? 1 : 0, dt, FEEL.engage);
    const rest = 1 - on;
    this.idleSway = rest * 0.009 * this.scale * (Math.sin(this.time * 0.61) + 0.5 * Math.sin(this.time * 0.97 + 1));

    const pelvis = this.leap ? this.#fly(dt, root, heading) : this.#stride(dt, root, heading, speed);
    for (const leg of this.legs) {
      const old = leg.history.pop()!;
      old.set(leg.angles);
      leg.history.unshift(old);
      leg.pitches.pop();
      leg.pitches.unshift(leg.pitch);
    }
    this.#upper(root, heading, pelvis, dt);
    this.pose.position.copy(pelvis.p);
    this.pose.world.hips.copy(pelvis.q);
    this.heights.pop();
    this.heights.unshift(pelvis.p.y + this.body.hip[1] - this.leg * 0.996);
  }

  #stride(dt: number, root: Point, heading: number, speed: number) {
    const g = this.gait;
    follow(this.over, 0, dt, 0.14);
    for (const leg of this.legs) {
      const p = wrap01(this.phase + leg.offset);
      if (leg.swinging) {
        const s1 = this.bound ? this.#share(leg) : (p - leg.from) / (1 - leg.from);
        if (p < leg.p - 0.5 || (!this.bound && s1 >= 1)) {
          leg.swinging = false;
          Object.assign(leg, leg.target);
          leg.pivot.x = leg.pivot.v = leg.held = leg.shift.x = leg.shift.v = 0;
          if (leg === this.bound?.other && this.bound.air) this.#settle(root, heading);
        } else leg.s = Math.min(s1, 1);
      } else if (
        this.active &&
        this.lifting !== leg &&
        (p >= g.duty || (leg === this.bound?.other && this.#spent(leg, leg.history[1])))
      ) {
        this.#lift(leg, p, dt);
        if (leg === this.bound?.other) this.#reach(0);
      }
      leg.p = p;
    }
    this.lifting = null;

    let need = 0;
    this.stretch = 0;
    const now = this.#pelvis(this.phase, root.x, root.z, heading, pelvisNow);
    for (const leg of this.legs) {
      if (leg.swinging) {
        need = Math.max(need, this.#plan(leg, root, heading, dt));
      } else {
        this.#twist(leg, heading, dt);
        const clock = leg.p / g.duty,
          lag = leg === this.bound?.leg ? 0 : this.#progress(leg, clock, root, heading, speed) - clock,
          u = clock + follow(leg.shift, lag, dt, FEEL.shift);
        const roll = this.#pitch(u) - leg.pivot.x,
          most = FEEL.roll * dt;
        leg.pitch = clamp(roll, leg.pitches[0] - most, leg.pitches[0] + Math.min(most, FEEL.lower * dt));
        const short = this.#shortfall(leg, leg, leg.pitch, now),
          other = this.legs[leg === this.legs[0] ? 1 : 0];
        this.stretch = Math.max(this.stretch, short);
        const a = leg.angles,
          crossed = -leg.sign * (a[ABDUCT] + AHEAD.hip * (a[ABDUCT] - leg.history[1][ABDUCT])) > FEEL.cross * RAD,
          locks = a[KNEE] + AHEAD.lock * Math.min(0, a[KNEE] - leg.history[1][KNEE]) < FEEL.lock * RAD,
          strained =
            crossed ||
            (locks && !other.swinging) ||
            (a[FLEX] + pelvisNow.tilt) / RAD < LIMITS.hipFlexion[0] + 1.5 ||
            -(a[ANKLE] + AHEAD.ankle * (a[ANKLE] - leg.history[1][ANKLE])) / RAD < LIMITS.ankle[0] + 4;
        const late =
          leg.p > 0.55 * g.duty &&
          a[KNEE] + AHEAD.knee * (a[KNEE] - leg.history[1][KNEE]) < lerp(22, 10, g.forward) * RAD * g.run;
        const sag = this.#soon(leg, root, heading),
          far = late || short > lerp(0.05, 0.014, g.run) * this.leg || sag > FEEL.sag * this.leg || u > 1.12;
        if (
          this.active &&
          !this.bound &&
          leg.p > (other.swinging ? FEEL.stay : FEEL.leave) * g.duty &&
          (strained || (far && (g.run > 0.5 || !other.swinging)))
        ) {
          this.#lift(leg, leg.p, dt, smooth(short / (0.04 * this.leg)));
          need = Math.max(need, this.#plan(leg, root, heading, dt));
          continue;
        }
        need = Math.max(need, softPlus(short, FEEL.reach), sag);
      }
    }
    need = this.bound?.air ? 0 : Math.min(need, this.leg * 0.2);
    const before = this.drop.x;
    follow(this.drop, need, dt, FEEL.settle[need > before ? 0 : 1]);
    let must = 0;
    for (const leg of this.legs)
      if (!leg.swinging) must = Math.max(must, this.#shortfall(leg, leg, leg.pitch, now, this.straight));
    if (must > this.drop.x) {
      this.drop.x = Math.min(must, this.leg * 0.22);
      this.drop.v = (this.drop.x - before) / dt;
    }
    const pelvis = this.#pelvis(this.phase, root.x, root.z, heading, pelvisNow);

    for (const leg of this.legs) if (!leg.swinging) this.#plant(leg, pelvis, dt);
    for (const leg of this.legs) if (leg.swinging) this.#swing(leg, root, heading, pelvis, dt);
    return pelvis;
  }

  #ready(speed: number, root: Point, heading: number) {
    const { feet, times, since } = this.asked!,
      height = Math.min(
        this.asked!.height,
        feet.length < 2 && speed <= LEAP.moving ? LEAP.single * this.scale : Infinity,
      ),
      moving = speed > LEAP.moving * (feet.length < 2 ? 0.6 : 1),
      fresh = feet.find((leg) => !leg.swinging && leg.p < 0.12 * this.gait.duty);
    if (moving ? !fresh : feet.some((leg) => leg.swinging)) return;
    const gain = Math.hypot(this.vx.v, this.vz.v),
      sharp = Math.abs(this.turn.x) > 1.5 || Math.abs(this.lag) > 0.3 || gain > LEAP.steady;
    if (!moving && gain > LEAP.still) return;
    if (sharp && this.time - since < LEAP.patience) return;
    if (this.path) {
      if (this.clock < this.path!.down!) return;
      if ((moving || feet.length < 2) && this.heights[0] < -LEAP.risen * this.scale) return;
    }
    if (feet.length < 2 && !moving) {
      if (Math.hypot(feet[0].x - root.x, feet[0].z - root.z) > 0.24 * this.scale) return;
      if (speed > 0.5 * LEAP.moving && this.time - since < 2 * LEAP.patience) return;
    }
    const [y, y1, y2] = this.heights,
      now: Moment = [y, (y - y1) / STEP, clamp((y - 2 * y1 + y2) / STEP ** 2, -GRAVITY, 2 * GRAVITY)];
    const before = [this.clock, this.drop.x, this.drop.v];
    this.clock = 0;
    this.drop.x = this.drop.v = 0;
    const along = Math.max(0, this.vx.x * Math.sin(heading) + this.vz.x * Math.cos(heading)) / Math.max(speed, 0.1),
      fast = LEAP.fast * Math.sqrt(this.scale) * (0.5 + 0.5 * along);
    if (moving && (feet.length > 1 || speed > fast)) {
      if (this.#bound(fresh!, height, now, speed, root, heading, this.time - since < 2 * LEAP.patience))
        this.asked = null;
      else [this.clock, this.drop.x, this.drop.v] = before;
      return;
    }
    this.asked = null;
    const one = feet.length < 2,
      size = this.scale * (one ? LEAP.one : 1),
      crouch = ([least, more, most]: readonly [number, number, number]) => size * Math.min(most, least + more * height),
      speedUp = Math.sqrt(2 * GRAVITY * height),
      hop = Math.min(
        (LEAP.hop + 0.35 * height) * Math.sqrt(this.scale),
        sinks(LEAP.sink[one ? 1 : 0] * this.scale, speedUp),
      ),
      floor = Math.min(hop, (2 * LEAP.behind * this.leg) / Math.max(speed, 0.1)),
      away = moving ? Math.min((speed * floor) / 2, LEAP.behind * this.leg) : 0,
      low = this.#stand(LEAP.ball, LEAP.on, away);
    const shift = one && !moving && this.legs.every((leg) => !leg.swinging);
    this.leap = {
      feet,
      one,
      times,
      height,
      away,
      side: one ? feet[0].sign * LEAP.over * this.body.hip[0] * 1.08 : 0,
      depth: crouch(LEAP.depth),
      absorb: crouch(LEAP.absorb),
      knee: moving ? LEAP.pushed : LEAP.off,
      toes: LEAP.toes,
      spent: false,
      off: [0, speedUp, -GRAVITY],
      low,
      stage: shift ? 'shift' : 'floor',
      hop,
      strike: moving ? Math.max(0, fresh!.pitch) : 0,
      landed: false,
    };
    for (const leg of this.legs) leg.hung = false;
    this.active = false;
    this.base = 0;
    if (moving) this.path = this.#again(now, floor, root, heading);
    else this.path = shift ? { time: Infinity, at: () => y } : this.#crouch(now, root, heading);
  }

  #bound(leg: Leg, height: number, now: Moment, speed: number, root: Point, heading: number, choosy: boolean) {
    const g = this.gait;
    const { ankle } = this.#roll(leg, g.offPitch * -RAD, scratch),
      foot = { x: ankle.x, y: ankle.y, z: ankle.z },
      most = Math.min(LEAP.stride * Math.sqrt(this.scale) * (1 - 0.35 * g.back), (g.duty - leg.p) / g.cadence);
    let time = most,
      behind = 0;
    for (let i = 0; i < 6; i++) {
      const at = this.#ahead(time, root, heading, soon);
      this.#hipJoint(leg, this.#pelvis(this.phase + g.duty - leg.p, at.x, at.z, at.yaw, pelvisThen, 0, 1), va);
      behind = Math.hypot(va.x - foot.x, va.z - foot.z);
      if (behind <= LEAP.behind * this.leg || time <= 0.07) break;
      time = Math.max(0.07, time - (behind - 0.98 * LEAP.behind * this.leg) / speed);
    }
    const other = this.legs[leg === this.legs[0] ? 1 : 0];
    let top: number, off: Moment, path: Dip;
    for (; ; time *= 0.92) {
      top = foot.y + Math.sqrt(this.#span(LEAP.pushed) ** 2 - Math.min(behind, 0.6 * this.leg) ** 2) - this.leg * 0.996;
      off = [top, Math.min(Math.sqrt(2 * GRAVITY * height), LEAP.force * GRAVITY * time), -GRAVITY];
      path = rebound(now, off, time);
      if (time < LEAP.shortest || deepest(path) >= -LEAP.sink[1] * this.scale) break;
    }
    if (choosy && (behind > 1.05 * LEAP.behind * this.leg || off[1] < 0.6 * Math.sqrt(2 * GRAVITY * height)))
      return false;
    this.path = null;
    const low =
        this.#pelvis(wrap01(-other.offset), 0, 0, 0, pelvisThen, 0, 1).p.y + this.body.hip[1] - this.leg * 0.996,
      flight = ballistic(off, Math.min(low, top));
    this.bound = {
      leg,
      other,
      height,
      flight,
      low,
      push: time,
      air: false,
      from: 0,
      way: 0,
      start: 0,
      begin: 0,
      quick: 1,
    };
    if (other.swinging) this.#reach(other.s);
    this.base = now[0];
    this.path = path;
    this.active = true;
    other.fresh = true;
    if (other.swinging) other.hand = 2;
    return true;
  }
  #settle(root: Point, heading: number) {
    const { height, leg } = this.bound!,
      speed = this.path!.at(this.clock) - this.path!.at(this.clock - STEP),
      y = this.path!.at(this.clock);
    this.bound = this.path = null;
    this.base = 0;
    const at = (d: number) =>
        this.#pelvis(this.phase + d * this.gait.cadence, root.x, root.z, heading, pelvisThen, this.drop.x, 1).p.y +
        this.body.hip[1] -
        this.leg * 0.996,
      gap = y - at(0),
      faster = speed / STEP - (at(STEP) - at(0)) / STEP;
    const { push } = leg;
    this.#lift(leg, 0.5, STEP);
    leg.push = push;
    this.clock = 0;
    if (faster < -0.1) this.path = touchdown([gap, faster, -0.5 * GRAVITY], (0.03 + 0.2 * height) * this.scale, 0.3);
  }
  #reach(start: number) {
    const b = this.bound!;
    b.start = start;
    b.begin = this.clock;
    b.quick = ((b.push + b.flight.time - b.begin) * this.gait.cadence) / (1 - b.other.from) / (1 - start);
  }
  #tempo(dt: number) {
    const b = this.bound!,
      g = this.gait;
    if (!b.air) {
      const left = this.path!.time - this.clock;
      if (this.clock > 0.6 * this.path!.time && this.#spent(b.leg, b.leg.history[1])) {
        const y = this.path!.at(this.clock),
          share = b.other.swinging ? this.#share(b.other) : 0;
        b.flight = ballistic([y, (y - this.path!.at(this.clock - STEP)) / STEP], Math.min(b.low, y));
        b.push = this.clock;
        if (b.other.swinging) {
          this.#reach(share);
          b.other.hand = 2;
        }
        this.clock = 0;
      } else {
        if (left > 0) return (Math.max(0, Math.min(g.duty, 0.46) - b.leg.p) * dt) / (left + dt);
        this.clock -= this.path!.time;
      }
      this.path = b.flight;
      b.air = true;
      b.from = b.leg.p;
      this.#lift(b.leg, b.leg.p, dt);
      this.lifting = b.leg;
    }
    const { time } = b.flight;
    if (this.clock >= time) return 1 - b.other.p + 1e-6;
    const all = Math.max(0.02, 0.5 - b.from),
      way = glide(this.clock / time, (g.cadence * time) / all),
      step = Math.max(0, way - b.way) * all;
    b.way = Math.max(way, b.way);
    return step;
  }
  #share(leg: Leg) {
    const b = this.bound!;
    if (leg === b.leg) return 0;
    return (
      b.start +
      (1 - b.start) * glide((this.clock + (b.air ? b.push : 0) - b.begin) / (b.push + b.flight.time - b.begin), b.quick)
    );
  }
  #left(leg: Leg) {
    const g = this.gait,
      b = this.bound,
      normal = ((1 - leg.s) * (1 - leg.from)) / g.cadence;
    if (!b) return normal;
    const left = this.path!.time - this.clock,
      flight = b.air ? left : left + b.flight.time;
    return Math.max(0, flight) + (leg === b.leg ? 0.5 / g.cadence : 0);
  }
  #stand(heel: number, knee: number, away = 0) {
    this.#roll({ x: 0, z: 0, yaw: 0 }, -heel * RAD, scratch);
    return scratch.ankle.y + Math.sqrt(this.#span(knee) ** 2 - away ** 2) - this.leg * 0.996;
  }

  #spent({ angles }: Leg, before: Angles) {
    return 2 * angles[KNEE] - before[KNEE] < 7 * RAD || 2 * angles[ANKLE] - before[ANKLE] > 53 * RAD;
  }
  #leaving(time: number, root: Point, heading: number) {
    const { feet, side, knee, off } = this.leap!,
      at = this.#ahead(time, root, heading, soon),
      { path } = this,
      over = this.over.x;
    this.path = null;
    this.over.x = side;
    const then = this.#pelvis(this.phase, at.x, at.z, at.yaw, pelvisThen, 0, time);
    this.path = path;
    this.over.x = over;
    let away = 0,
      toes: number = LEAP.toes;
    for (const leg of feet) {
      const { ankle } = this.#roll(leg, -LEAP.toes * RAD, scratch);
      this.#hipJoint(leg, then, va);
      const x = ankle.x - va.x,
        z = ankle.z - va.z,
        front = x * Math.sin(leg.yaw) + z * Math.cos(leg.yaw);
      away = Math.max(away, Math.hypot(x, z));
      toes = Math.min(toes, LEAP.toes - (1.1 * softPlus(front - 0.02, 0.02)) / this.leg / RAD);
    }
    this.leap!.toes = Math.max(10, toes);
    off[0] = this.#stand(this.leap!.toes, knee, Math.min(away, 0.6 * this.leg));
    return away;
  }
  #crouch(from: Moment, root: Point, heading: number) {
    const L = this.leap!,
      full = L.off[1];
    this.#leaving(0.5, root, heading);
    for (let depth = L.depth, i = 0; ; depth *= 0.75, i++) {
      const push = () =>
        (L.off[1] = Math.min(
          full,
          Math.sqrt(2 * LEAP.force * GRAVITY * Math.max(0.04 * this.scale, depth + L.off[0])),
        ));
      push();
      const { time } = windup(from, depth, L.off);
      if (this.#leaving(time, root, heading) < 0.3 * this.leg || i > 5) {
        L.depth = depth;
        push();
        return windup(from, depth, L.off);
      }
    }
  }
  #again(from: Moment, time: number, root: Point, heading: number) {
    const L = this.leap!,
      most = LEAP.sink[L.one ? 1 : 0] * this.scale;
    for (; ; time *= 0.92) {
      const away = this.#leaving(time, root, heading),
        path = rebound(from, L.off, time);
      if (time < LEAP.shortest || (away <= LEAP.behind * this.leg && deepest(path) >= -1.05 * most)) return path;
    }
  }
  #fly(dt: number, root: Point, heading: number): Pelvis {
    const L = this.leap!;
    follow(this.over, L.side, dt, 0.09);
    if (L.stage === 'shift' && Math.abs(this.over.x - L.side) < 0.3 * Math.abs(L.side)) {
      L.stage = 'floor';
      this.path = this.#crouch([this.path!.at(0), 0, 0], root, heading);
      this.clock = 0;
    }
    if (L.stage === 'floor' && (this.clock >= this.path!.time || L.spent)) {
      L.stage = 'air';
      if (L.spent) {
        const y = this.path!.at(this.clock);
        this.path = ballistic([y, (y - this.path!.at(this.clock - STEP)) / STEP], Math.min(L.low, y));
        this.clock = 0;
      } else {
        this.clock -= this.path!.time;
        this.path = ballistic(L.off, L.low);
      }
      L.spent = false;
      for (const leg of L.feet) this.#leave(leg, dt);
    }
    if (L.stage === 'air' && this.clock >= this.path!.time) return this.#hit(dt, root, heading);
    const pelvis = this.#pelvis(this.phase, root.x, root.z, heading, pelvisNow),
      t = this.clock;
    for (const leg of this.legs) {
      if (!L.feet.includes(leg) && (L.stage !== 'shift' || leg.swinging)) {
        this.#hang(leg, pelvis, dt);
      } else if (L.stage === 'air') {
        const s = t / this.path!.time,
          left = this.path!.time - t;
        this.#spot(leg, left, root, heading);
        for (let k = 0; k < 2; k++) {
          const at = this.#ahead(left + k * STEP, root, heading, soon),
            then = this.#pelvis(this.phase, at.x, at.z, at.yaw, pelvisThen, 0, left + k * STEP);
          this.#stanceAngles(leg, leg.target, -LEAP.ball * RAD, then, leg.ends[k]);
        }
        this.#gather(leg, s, this.path!.time);
        leg.pitch = -LEAP.ball * RAD;
        this.#limitLeg(leg, pelvis, 1 - smooth(s / 0.25));
        this.#write(leg, pelvis);
        this.#clear(leg, pelvis, smooth(s / 0.2) * smooth((1 - s) / 0.2), 1 - smooth(s / 0.25));
      } else {
        this.#twist(leg, heading, dt);
        const y = this.path!.at(t),
          from = LEAP.heel * (L.one && L.stage === 'floor' ? this.path!.at(this.path!.down!) : -L.depth),
          up = L.stage === 'floor' && t > this.path!.down! ? smooth((y - from) / (L.off[0] - from)) : 0,
          land = L.landed ? LEAP.ball * (1 - smooth(t / 0.09)) : 0,
          struck = L.landed ? 0 : L.strike * (1 - smooth(t / 0.1));
        leg.pitch = clamp(
          struck - Math.max(land, L.toes * up) * RAD - leg.pivot.x,
          leg.pitches[0] - FEEL.roll * dt,
          leg.pitches[0] + FEEL.lower * dt,
        );
        if (leg.history[0][ANKLE] > 46 * RAD) leg.pitch = Math.max(leg.pitch, leg.pitches[0]);
        this.#plant(leg, pelvis, dt);
        if (
          L.stage === 'floor' &&
          t > 0.6 * this.path!.time &&
          (L.away > 0 || y - this.path!.at(t - STEP) > 0.6 * L.off[1] * STEP)
        )
          L.spent ||= this.#spent(leg, leg.history[0]);
      }
    }
    for (const leg of this.legs)
      if (!L.feet.includes(leg) && leg.swinging) {
        const window = smooth((this.time - leg.since) / 0.06);
        this.#apart(leg, pelvis, window, dt);
        this.#clear(leg, pelvis, window, 1 - window);
      }
    return pelvis;
  }

  #hit(dt: number, root: Point, heading: number) {
    const L = this.leap!,
      from: Moment = [L.low, this.path!.speed!, -GRAVITY];
    for (const leg of L.feet) {
      leg.swinging = false;
      Object.assign(leg, leg.target);
      leg.pivot.x = leg.pivot.v = leg.held = leg.shift.x = leg.shift.v = 0;
    }
    this.clock -= this.path!.time;
    L.landed = true;
    if (--L.times > 0 && this.speed < 1.4 * LEAP.fast * Math.sqrt(this.scale)) {
      L.stage = 'floor';
      this.path = this.#again(from, L.hop, root, heading);
      return this.#fly(0, root, heading);
    }
    this.leap = null;
    this.path = touchdown(from, L.absorb);
    if (L.one) {
      const free = this.legs[L.feet[0] === this.legs[0] ? 1 : 0],
        at = this.gait.duty + 0.02;
      this.active = true;
      this.phase = wrap01(at - free.offset);
      this.#lift(free, at, dt);
      this.#aloft(free);
    }
    return this.#stride(dt, root, heading, this.speed);
  }

  #spot(leg: Leg, seconds: number, root: Point, heading: number) {
    const at = this.#ahead(seconds, root, heading, soon),
      ahead = this.leap!.times > 1 ? this.leap!.hop / 2 : 0.1,
      short = Math.min(1, (LEAP.behind * this.leg) / Math.max(1e-3, ahead * Math.hypot(at.vx, at.vz)));
    this.#neutral(leg, at.x + at.vx * ahead * short, at.z + at.vz * ahead * short, at.yaw, leg.target);
    this.#within(leg, leg.target, this.#pelvis(this.phase, at.x, at.z, at.yaw, pelvisThen, 0, seconds));
  }

  #gather(leg: Leg, s: number, time: number) {
    const { height, one } = this.leap!,
      [p0, p1] = leg.ends,
      tuck = Math.min(80, 20 + (one ? 60 : 110) * height) * RAD;
    for (let i = 0; i < COUNT; i++) via[i].forEach((_, k) => put(i, k, 0.5 + 0.3 * k, 0, 0));
    put(KNEE, 0, 0.45, tuck, 1e5);
    put(KNEE, 1, 0.85, p0[KNEE] + 2 * RAD, 1e5);
    put(FLEX, 0, 0.5, tuck * 0.55, 1e5);
    put(ANKLE, 0, 0.5, 24 * RAD, 1e4);
    put(TOE, 0, 0.5, 5 * RAD, 1e4);
    for (let i = 0; i < COUNT; i++) {
      const run = leg.rate[i] * LEAP.coast;
      leg.angles[i] =
        smoothest(
          s,
          leg.start[i] + run,
          0,
          0,
          p0[i],
          clamp((LEAP.land * (p1[i] - p0[i])) / STEP, -13, 13) * time,
          via[i],
        ) -
        run * Math.exp((-s * time) / LEAP.coast);
    }
  }

  #trail(leg: Leg, pelvis: Pelvis, dt: number) {
    const { time } = this.path!,
      s = clamp(this.clock / time, 0, 1),
      a = leg.angles,
      end = leg.ends[0];
    end.fill(0);
    end[FLEX] = lerp(28, TRAIL.flex, smooth(0.5 + this.ahead.x)) * RAD;
    end[KNEE] = TRAIL.knee * RAD;
    end[ANKLE] = TRAIL.ankle * RAD;
    end[ABDUCT] = leg.sign * 3 * RAD;
    end[FOOT_YAW] = leg.sign * 4 * RAD;
    for (let i = 0; i < COUNT; i++) {
      const run = leg.rate[i] * LEAP.coast,
        on = i === FLEX ? 2.5 : i === KNEE ? 4 : 0;
      a[i] = smoothest(s, leg.start[i] + run, 0, 0, end[i], on * time) - run * Math.exp(-this.clock / LEAP.coast);
    }
    const back = 1 - smooth(s / 0.25);
    this.#limitLeg(leg, pelvis, back);
    this.#write(leg, pelvis);
    this.#apart(leg, pelvis, smooth(s / 0.14), dt);
    this.#clear(leg, pelvis, smooth(s / 0.2), back);
  }

  #hang(leg: Leg, pelvis: Pelvis, dt: number) {
    if (!leg.hung) {
      leg.hung = true;
      leg.since = this.time;
      this.#leave(leg, dt);
      for (let i = 0; i < COUNT; i++) {
        leg.hang[i].x = leg.start[i];
        leg.hang[i].v = clamp(leg.rate[i], -8, 8);
      }
    }
    const dip = this.low / this.scale,
      a = leg.angles;
    a.fill(0);
    a[FLEX] = (HANG.flex + 90 * dip) * RAD;
    a[KNEE] = (HANG.knee + 40 * dip) * RAD;
    a[ANKLE] = HANG.ankle * RAD;
    a[ABDUCT] = leg.sign * 4 * RAD;
    a[FOOT_YAW] = leg.sign * 5 * RAD;
    a[TOE] = 5 * RAD;
    for (let i = 0; i < COUNT; i++) a[i] = follow(leg.hang[i], a[i], dt, 0.075);
    leg.pitch = -40 * RAD;
    this.#limitLeg(leg, pelvis, 1 - smooth((this.time - leg.since) / 0.2));
    this.#write(leg, pelvis);
  }

  #wait(wanted: number, dt: number) {
    const now = this.pelvisYaw,
      { leap, bound } = this;
    if (leap?.stage === 'air' || bound?.air) {
      const left = this.path!.time - this.clock,
        most = LEAP.spin * FEEL.wait * smooth(left / 0.16);
      this.lag = 0;
      return follow(now, clamp(wanted, now.x - most, now.x + most), dt, FEEL.wait);
    }
    const room = leap || bound ? LEAP.turn : 1;
    let lo = -Infinity,
      hi = Infinity;
    for (const leg of this.legs) {
      if (leg.swinging) continue;
      const yaw = now.x + wrapAngle(leg.yaw - now.x);
      lo = Math.max(lo, yaw - room * (leg.sign > 0 ? FEEL.openOut : FEEL.openIn));
      hi = Math.min(hi, yaw + room * (leg.sign > 0 ? FEEL.openIn : FEEL.openOut));
    }
    const goal = lo > hi ? (lo + hi) / 2 : clamp(wanted, lo, hi);
    this.lag = wanted - goal;
    return follow(now, goal, dt, FEEL.wait);
  }

  #soon(leg: Leg, root: Point, heading: number) {
    const g = this.gait;
    let need = 0;
    for (const t of FEEL.brink) {
      const phase = leg.p + t * g.cadence;
      if (phase > g.duty) break;
      const at = this.#ahead(t, root, heading, soon),
        then = this.#pelvis(this.phase + t * g.cadence, at.x, at.z, at.yaw, pelvisThen, this.drop.x, t),
        u = this.#progress(leg, phase / g.duty, at, at.yaw, Math.hypot(at.vx, at.vz));
      need = Math.max(
        need,
        softPlus(this.#shortfall(leg, leg, this.#pitch(u), then), FEEL.reach) * (1 - t * FEEL.trust),
      );
    }
    return need;
  }

  #schedule(dt: number, root: Going, heading: number, speed: number) {
    const g = this.gait,
      wanted = Math.hypot(root.vx, root.vz) > 0.05 || speed > 0.12;
    let worst: Leg | null = null,
      error = 0;
    if (!wanted) {
      for (const leg of this.legs) {
        const n = this.#neutral(leg, root.x, root.z, heading, spare);
        const off =
          Math.hypot(leg.x - n.x, leg.z - n.z) / (FEEL.stepError * this.scale) +
          Math.abs(wrapAngle(leg.yaw - n.yaw)) / FEEL.stepYaw;
        if (off > error) {
          error = off;
          worst = leg;
        }
      }
    }
    if (this.active) {
      const airborne = this.legs.some((leg) => leg.swinging);
      if (!wanted && !airborne && !this.bound && error < 0.8) this.active = false;
    } else if (wanted || error > 1) {
      this.active = true;
      if (this.engaged.x < 0.06) {
        let first = worst;
        if (wanted) {
          const n = Math.hypot(root.vx, root.vz) || 1,
            dx = root.vx / n,
            dz = root.vz / n;
          const score = (leg: Leg) =>
            -((leg.x - root.x) * dx + (leg.z - root.z) * dz) +
            leg.sign * (dx * Math.cos(heading) - dz * Math.sin(heading)) * 0.45 +
            leg.sign * clamp(this.turn.x, -1, 1) * 0.05;
          first = score(this.legs[0]) > score(this.legs[1]) ? this.legs[0] : this.legs[1];
        }
        this.phase = wrap01(g.duty - first!.offset);
        this.#lift(first!, g.duty, dt);
        this.lifting = first;
      }
    }
    if (this.active) {
      let rate = g.cadence;
      if (!wanted) rate = Math.max(rate, 1.05) * (this.legs.some((leg) => leg.swinging) ? 1 : 1.9);
      this.phase = wrap01(this.phase + (this.bound ? this.#tempo(dt) : rate * dt));
    }
  }

  #plan(leg: Leg, root: Point, heading: number, dt: number) {
    const left = this.#left(leg);
    const to = this.#aim(leg, left, root, heading, wish),
      [x, z, yaw] = leg.planned,
      at = this.#ahead(left, root, heading, soon),
      then = this.#pelvis(this.phase + 1 - leg.p, at.x, at.z, at.yaw, pelvisThen, this.drop.x, left);
    this.#within(leg, to, then);
    if (leg.fresh) {
      x.x = to.x;
      z.x = to.z;
      yaw.x = to.yaw;
      x.v = z.v = yaw.v = 0;
      leg.fresh = false;
    }
    leg.target.x = follow(x, to.x, dt, FEEL.plan);
    leg.target.z = follow(z, to.z, dt, FEEL.plan);
    leg.target.yaw = follow(yaw, yaw.x + wrapAngle(to.yaw - yaw.x), dt, FEEL.plan);
    const w = smooth((leg.s - 0.5) / 0.45);
    return w <= 0 ? 0 : w * softPlus(this.#shortfall(leg, leg.target, this.#pitch(0), then), FEEL.reach);
  }

  #aloft(leg: Leg) {
    const { ankle } = leg,
      foot = this.pose.world['foot' + (leg.sign > 0 ? 'L' : 'R')];
    vb.copy(Z).applyQuaternion(foot);
    leg.yaw = Math.atan2(vb.x, vb.z);
    leg.rel = wrapAngle(leg.yaw - pelvisNow.yaw);
    leg.pitch0 = Math.asin(clamp(vb.y, -1, 1));
    leg.pitchRate = 0;
    const o = this.#roll({ x: 0, z: 0, yaw: leg.yaw }, leg.pitch0, scratch).ankle;
    leg.x = ankle.x - o.x;
    leg.z = ankle.z - o.z;
    leg.high = ankle.y - o.y;
    leg.dash.x = this.vx.x;
    leg.dash.z = this.vz.x;
  }
  #lift(leg: Leg, phase: number, dt: number, late = 0) {
    leg.late = late;
    leg.fresh = true;
    leg.from = Math.min(0.85, phase - this.gait.cadence * dt);
    leg.s = clamp((phase - leg.from) / (1 - leg.from), 0, 1);
    leg.p = phase;
    this.#leave(leg, dt);
  }
  #leave(leg: Leg, dt: number) {
    const [a, b, c] = leg.history;
    leg.swinging = true;
    leg.contact = 'air';
    const [p, q, r] = leg.pitches;
    leg.pitch0 = p;
    leg.push = smooth((-p / RAD - 12) / 24);
    leg.swept = 0;
    leg.high = leg.dash.x = leg.dash.z = leg.hand = 0;
    for (const slip of leg.slip) slip.x = slip.v = 0;
    leg.rel = wrapAngle(leg.yaw - pelvisNow.yaw);
    leg.way = 0;
    leg.bow.x = leg.bow.v = 0;
    for (const a of leg.aside) a.x = a.v = 0;
    leg.pitchRate = clamp((3 * p - 4 * q + r) / (2 * dt), -16, 16);
    for (let i = 0; i < COUNT; i++) {
      leg.start[i] = a[i];
      leg.rate[i] = clamp((3 * a[i] - 4 * b[i] + c[i]) / (2 * dt), i === FLEX ? -4 : -14, i === ANKLE ? 24 : 14);
      leg.bend[i] = clamp((a[i] - 2 * b[i] + c[i]) / (dt * dt), -200, 200);
    }
  }

  #twist(leg: Leg, heading: number, dt: number) {
    const range = 22 * RAD,
      off = wrapAngle(leg.yaw - heading),
      over = Math.sign(off) * softPlus(Math.abs(off) - range, 6 * RAD);
    follow(leg.pivot, Math.min(0.24, Math.abs(over) * 1.4), dt, 0.03);
    const free = smooth((leg.pitch < 0 ? -leg.pitch : leg.pivot.x) / 0.07);
    const turn = -over * free * Math.min(1, dt / 0.035);
    if (Math.abs(turn) > 1e-7) {
      const pad = this.body.ball[1] + 0.03 * this.scale,
        yaw = leg.yaw + turn;
      leg.x += pad * (Math.sin(leg.yaw) - Math.sin(yaw));
      leg.z += pad * (Math.cos(leg.yaw) - Math.cos(yaw));
      leg.yaw = yaw;
    }
  }

  #plant(leg: Leg, pelvis: Pelvis, dt: number) {
    let pitch = leg.pitch;
    this.#hipJoint(leg, pelvis, va);
    const ahead = (leg.x - va.x) * Math.sin(leg.yaw) + (leg.z - va.z) * Math.cos(leg.yaw);
    const heel = pitch > 0.5 * RAD || (ahead > 0.12 && pitch > -3 * RAD);
    for (let i = 0; i < 12; i++) {
      const o = this.#roll(leg, pitch, scratch);
      const gap = this.#hipJoint(leg, pelvis, va).distanceTo(o.ankle) - this.straight;
      if (gap <= 0 || Math.abs(pitch) > 1.25) break;
      const roll = clamp(gap / this.body.ball[1], 0.004, 0.2);
      pitch += heel ? roll : -roll;
    }
    let o = this.#stanceAngles(leg, leg, pitch, pelvis, leg.angles);
    if (leg.held > 0.05 * RAD) {
      pitch = Math.min(pitch, -leg.held);
      o = this.#stanceAngles(leg, leg, pitch, pelvis, leg.angles);
    }
    for (let i = 0; i < 4; i++) {
      const over = softPlus(-leg.angles[ANKLE] - (LIMITS.ankle[1] - 2) * RAD, 1.2 * RAD);
      if (over < 0.05 * RAD) break;
      pitch -= 0.7 * over;
      leg.held = Math.max(leg.held, -pitch);
      o = this.#stanceAngles(leg, leg, pitch, pelvis, leg.angles);
    }
    leg.held *= Math.exp(-dt / FEEL.heel);
    leg.pitch = pitch;
    leg.contact = o.contact;
    this.#write(leg, pelvis);
  }

  #blend(leg: Leg, dt: number) {
    const a = leg.angles,
      [now, before] = leg.history,
      end = smooth((1 - leg.s) / 0.2);
    for (let i = 0; i < COUNT; i++) {
      const slip = leg.slip[i];
      if (leg.hand === 2) {
        slip.rate = (now[i] - before[i]) / dt;
        slip.x = now[i] + slip.rate * dt - a[i];
        slip.v = 0;
      } else if (leg.hand === 1) {
        slip.v = slip.rate - (a[i] - slip.was) / dt;
      }
      slip.was = a[i];
      a[i] += (leg.hand === 2 ? slip.x : follow(slip, 0, dt, FEEL.slip)) * end;
    }
    if (leg.hand) leg.hand--;
  }
  #swing(leg: Leg, root: Point, heading: number, pelvis: Pelvis, dt: number) {
    const g = this.gait,
      s = leg.s,
      a = leg.angles,
      time = (1 - leg.from) / g.cadence;
    if (this.bound?.air && leg === this.bound.leg) return this.#trail(leg, pelvis, dt);
    this.#around(leg, this.legs[leg === this.legs[0] ? 1 : 0], dt);
    const on = this.engaged.x,
      moving = on * smooth((this.travel - 0.25) / 0.6),
      ahead = leg.push * g.forward * moving,
      behind = (1 - leg.late!) * g.back * moving,
      wide = smooth(Math.abs(leg.bow.x) / (0.1 * this.scale)),
      drive = (ahead + behind) * (1 - wide);
    this.#arrive(leg, root, heading);
    if (drive > 0) this.#recover(leg, time, ahead, behind);
    if (drive < 1) {
      this.#carry(leg, pelvis, time, leg.path);
      const free = 1 - smooth(s / 0.25),
        run = FEEL.coast * (1 - Math.exp((-s * time) / FEEL.coast));
      if (free > 0)
        for (let i = 0; i < COUNT; i++)
          leg.path[i] = lerp(leg.path[i], leg.start[i] + clamp(leg.rate[i], -8, 8) * run, free);
      for (let i = 0; i < COUNT; i++) a[i] = lerp(leg.path[i], a[i], drive);
    }
    this.#blend(leg, dt);
    this.#limitLeg(leg, pelvis, 1 - smooth(s / 0.25));
    this.#write(leg, pelvis);
    this.#apart(leg, pelvis, smooth(s / 0.14) * smooth((1 - s) / 0.14), dt);
    this.#clear(leg, pelvis, smooth(s / 0.2) * smooth((1 - s) / 0.24), 1 - smooth(s / 0.25));
  }

  #joints(leg: Leg, pelvis: Pelvis, out: Vector3[]) {
    const w = this.pose.world,
      id = leg.sign > 0 ? 'L' : 'R',
      { ball, ankle, thigh } = this.body;
    this.#hipJoint(leg, pelvis, out[0]);
    out[1]
      .set(0, -thigh, 0)
      .applyQuaternion(w['thigh' + id])
      .add(out[0]);
    out[0].lerp(out[1], 0.35);
    out[2].copy(leg.ankle);
    out[3]
      .set(0, 0.55 * (ball[0] - ankle), -0.04 * this.scale)
      .applyQuaternion(w['foot' + id])
      .add(leg.ankle);
    out[4]
      .set(0, 0, 0.045 * this.scale)
      .applyQuaternion(w['toe' + id])
      .add(va.set(0, ball[0] - ankle, ball[1]).applyQuaternion(w['foot' + id]))
      .add(leg.ankle);
    return out;
  }

  #apart(leg: Leg, pelvis: Pelvis, window: number, dt: number) {
    const other = this.legs[leg === this.legs[0] ? 1 : 0],
      k = this.scale * (this.body.girth ?? 1),
      a = this.#joints(leg, pelvis, mine),
      b = this.#joints(other, pelvis, theirs),
      curve = other.swinging ? 0 : Math.sign(leg.bow.x) * smooth(Math.abs(leg.bow.x) / (0.06 * this.scale)),
      own = leg.sign * (1 - Math.abs(curve));
    let c = own * Math.cos(pelvis.yaw) + curve * leg.px,
      s = -own * Math.sin(pelvis.yaw) + curve * leg.pz;
    const size = Math.hypot(c, s);
    c /= size || 1;
    s /= size || 1;
    const id = leg.sign > 0 ? 'L' : 'R',
      { foot } = scratch,
      base = held.copy(this.pose.world['thigh' + id]),
      length = this.#hipJoint(leg, pelvis, va).distanceTo(leg.ankle);
    foot.copy(this.pose.world['foot' + id]);
    const open = (x: number, z: number) => {
      const far = Math.hypot(x, z);
      if (far > 1e-6)
        scratch.thigh.copy(base).premultiply(qa.setFromAxisAngle(vb.set(-z / far, 0, x / far), far / length));
      else scratch.thigh.copy(base);
      encodeLeg(leg.angles, pelvis.yaw, scratch.thigh, leg.angles[KNEE], foot, leg.angles[TOE]);
      this.#write(leg, pelvis);
    };
    let moved = 0;
    for (let round = 0; round < 4; round++) {
      let push = -Infinity;
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < 3; j++) {
          const [, r0, r1] = LEG_SHAPE[i],
            [, q0, q1] = LEG_SHAPE[j];
          closest(
            a[i + ((i > 1) as unknown as number)],
            a[i + 1 + ((i > 1) as unknown as number)],
            b[j + ((j > 1) as unknown as number)],
            b[j + 1 + ((j > 1) as unknown as number)],
            va,
            vb,
          );
          const need = k * (lerp(r0, r1, va.along) + lerp(q0, q1, vb.along)) + FEEL.apart * this.scale;
          vb.subVectors(va, vb);
          const out = vb.x * c + vb.z * s,
            rest = Math.max(0, vb.lengthSq() - out * out);
          if (rest >= need * need) continue;
          const lever = i === 0 ? 0.35 + 0.25 * va.along : i === 1 ? 0.6 + 0.4 * va.along : 1;
          const by = (Math.sqrt(need * need - rest) - out) / lever;
          push = Math.max(push, by > 0 ? by * smooth((out / need + 1.3) / 0.5) : by);
        }
      const goal = Math.min(
        (softPlus(moved + push, FEEL.shy * this.scale) + FEEL.cut * this.scale * this.cutting.x) * window,
        0.2 * this.scale,
      );
      if (Math.abs(goal - moved) < 2e-4) break;
      moved = goal;
      open(c * moved, s * moved);
      this.#joints(leg, pelvis, mine);
    }
    const x = follow(leg.aside[0], c * moved, dt, FEEL.aside),
      z = follow(leg.aside[1], s * moved, dt, FEEL.aside);
    if (moved > 0 || Math.hypot(x, z) > 1e-5) {
      open(x, z);
      this.#limitLeg(leg, pelvis, 1 - smooth(leg.s / 0.25));
      this.#write(leg, pelvis);
    }
  }

  #arrive(leg: Leg, root: Point, heading: number) {
    const g = this.gait,
      left = this.#left(leg);
    let drop = 0;
    for (let k = -1; k < 2; k++) {
      const t = left + Math.max(0, k) * STEP,
        at = this.#ahead(t, root, heading, soon),
        then = this.#pelvis(
          this.phase + 1 - leg.p + Math.max(0, k) * STEP * g.cadence,
          at.x,
          at.z,
          at.yaw,
          pelvisThen,
          drop,
          t,
        );
      if (k < 0) drop = softPlus(this.#shortfall(leg, leg.target, this.#pitch(0), then), FEEL.reach);
      else this.#stanceAngles(leg, leg.target, this.#pitch((k * STEP * g.cadence) / g.duty), then, leg.ends[k]);
    }
  }

  #recover(leg: Leg, time: number, ahead: number, behind: number) {
    const g = this.gait,
      s = leg.s,
      on = this.engaged.x,
      h = STEP;
    const [p0, p1] = leg.ends,
      a = leg.angles,
      reverse = behind > 0,
      full = reverse ? behind : ahead,
      landing = reverse ? 0.8 : LANDING,
      mirror = (at: number) => (reverse ? 1 - at : at);
    const firm = 1e8,
      middle = (leg.start[FLEX] + p0[FLEX]) / 2;
    if (reverse) put(FLEX, 0, 0.45, lerp(p0[FLEX], leg.start[FLEX], 0.7), 1e7);
    else put(FLEX, 0, lerp(0.55, g.thighAt, ahead), lerp(middle, g.thighPeak * RAD, ahead), 1e7, 1e5 * g.run);
    put(KNEE, 0, mirror(g.kneeAt), lerp(32, g.kneePeak, on) * RAD, firm, 1e5);
    put(KNEE, 1, 0.93, Math.max(9 * RAD, p0[KNEE] - lerp(-3, 7, g.run) * RAD), reverse ? 0 : 2e6);
    const wide = 0.7 * Math.min(leg.sign * leg.start[ABDUCT], leg.sign * p0[ABDUCT]);
    put(ABDUCT, 0, 0.45, leg.sign * Math.max(lerp(1.5, 2.5, g.run) * RAD, wide), 1e6 * full);
    put(TWIST, 0, mirror(0.38), 0, 1e6 * full);
    const stop = clamp(0.04 / time, 0.03, 0.2),
      pointing = smooth(leg.rate[ANKLE] / 5);
    put(ANKLE, 0, stop, leg.start[ANKLE] + 0.5 * leg.rate[ANKLE] * stop * time, firm * pointing, 1e5 * pointing);
    put(ANKLE, 1, mirror(lerp(0.42, 0.45, g.run)), lerp(-6, -10, g.run) * RAD, firm);
    put(TOE, 0, 0.4, 7 * RAD, firm);
    for (let i = 0; i < COUNT; i++)
      a[i] = smoothest(
        s,
        leg.start[i],
        leg.rate[i] * time,
        leg.bend[i] * time * time,
        p0[i],
        clamp((landing * (p1[i] - p0[i])) / h, -13, 13) * time,
        via[i],
      );
  }

  #carry(leg: Leg, pelvis: Pelvis, time: number, out: Angles) {
    const g = this.gait,
      s = leg.s,
      { target } = leg,
      r = 1 - s,
      early = Math.max(g.run, leg.late!),
      u = smooth(s) + 6 * s * s * r * r * (early * r - s),
      h = 1 / 240;
    const run = s * r ** 3 * time;
    spare.x = lerp(leg.x, target.x, u) + leg.dash.x * run;
    spare.z = lerp(leg.z, target.z, u) + leg.dash.z * run;
    if (Math.abs(leg.bow.x) > 1e-4) {
      const { near } = leg,
        p = Math.log(0.5) / Math.log(Math.min(near, 1 - near)),
        hump = Math.sin(Math.PI * (near < 0.5 ? Math.pow(u, p) : 1 - Math.pow(1 - u, p))) ** 2;
      spare.x += leg.px * leg.bow.x * hump;
      spare.z += leg.pz * leg.bow.x * hump;
    }
    leg.swept += wrapAngle(target.yaw - leg.yaw - leg.swept);
    spare.yaw = leg.yaw + leg.swept * smooth(s / 0.8);
    leg.rel += wrapAngle(spare.yaw - pelvis.yaw - leg.rel);
    const within = Math.sign(leg.rel) * (Math.abs(leg.rel) - softPlus(Math.abs(leg.rel) - 50 * RAD, 12 * RAD));
    const turned = lerp(leg.rel, within, smooth(s / 0.3));
    spare.yaw = pelvis.yaw + turned;
    const land = this.#pitch(0),
      settle = (this.#pitch((h * g.cadence) / g.duty) - land) / h;
    hinge[0][1] = lerp(leg.pitch0, land, 0.3) - 10 * RAD;
    leg.pitch = smoothest(s, leg.pitch0, leg.pitchRate * time, 0, land, settle * time, hinge);
    const o = this.#roll(spare, leg.pitch, scratch);
    const far = Math.min(1, Math.hypot(target.x - leg.x, target.z - leg.z) / (0.6 * this.scale)),
      w = Math.pow(s, 0.85),
      rise = lerp(0.03 + 0.045 * far, 0.1, early) * this.scale;
    o.ankle.y += rise * (4 * w * (1 - w)) ** (3 - early) + leg.high * (1 - smooth(s / 0.8));
    const bent = o.toe;
    o.toe = lerp(bent, 7 * RAD, smooth(s / 0.4) * smooth((1 - s) / 0.4));
    if (bent > o.toe) o.ankle.y += 0.09 * this.scale * Math.sin(bent - o.toe);
    this.#hipJoint(leg, pelvis, va);
    const least = clamp(lerp(leg.start[KNEE], leg.ends[0][KNEE], smooth(s)) - FEEL.spare * RAD, 3 * RAD, 20 * RAD);
    this.#reachLeg(
      va,
      o.ankle,
      pelvis.yaw + 0.5 * turned,
      o,
      SOFT * this.leg * smooth(s / 0.25) * smooth((1 - s) / 0.25),
      least,
    );
    encodeLeg(out, pelvis.yaw, o.thigh, o.knee, o.foot, o.toe);
  }

  #around(leg: Leg, other: Leg, dt: number) {
    const { target } = leg,
      dx = target.x - leg.x,
      dz = target.z - leg.z,
      length = Math.hypot(dx, dz);
    let bow = 0;
    if (length > 0.02 && !other.swinging) {
      leg.px = dz / length;
      leg.pz = -dx / length;
      const mid = 0.035 * this.scale,
        ox = other.x + Math.sin(other.yaw) * mid - Math.sin(leg.yaw) * mid,
        oz = other.z + Math.cos(other.yaw) * mid - Math.cos(leg.yaw) * mid,
        along = ((ox - leg.x) * dx + (oz - leg.z) * dz) / (length * length),
        side = (leg.x - ox) * leg.px + (leg.z - oz) * leg.pz;
      if (leg.way === 0 || (leg.s < FEEL.replan && along > 0.35)) {
        const own = leg.sign * (leg.px * Math.cos(target.yaw) - leg.pz * Math.sin(target.yaw));
        leg.way = Math.sign(side + FEEL.ownSide * this.scale * own) || 1;
      }
      leg.near = clamp(along, 0.25, 0.75);
      bow =
        softPlus(FOOTING.beside * 1.15 * this.scale - leg.way * side, 0.02 * this.scale) *
        smooth((along + 0.1) / 0.3) *
        smooth((1.1 - along) / 0.3);
    }
    follow(leg.bow, leg.way * bow, dt, 0.03);
  }

  #clear(leg: Leg, pelvis: Pelvis, window: number, back: number) {
    const { ankle, ball, rear, front } = this.body,
      a = leg.angles,
      w = this.pose.world,
      id = leg.sign > 0 ? 'L' : 'R';
    vb.copy(Z).applyQuaternion(w['foot' + id]);
    const edge = () => Math.abs(vb.copy(X).applyQuaternion(w['foot' + id]).y) * this.body.wide,
      margin = 0.016 * this.scale * window,
      round = Math.max(1e-5, 0.025 * this.scale * window);
    const heel = () =>
      leg.ankle.y - rear(Math.asin(clamp(vb.copy(Z).applyQuaternion(w['foot' + id]).y, -1, 1)), spot).up - edge();
    const tip = () => {
      const joint = leg.ankle.y + vb.set(0, ball[0] - ankle, ball[1]).applyQuaternion(w['foot' + id]).y;
      return joint - front(Math.asin(clamp(vb.copy(Z).applyQuaternion(w['toe' + id]).y, -1, 1)), spot).up - edge();
    };
    const toes = softPlus(margin - tip(), round);
    if (toes > 0) {
      const up = -a[ANKLE],
        most = 16 * RAD;
      a[ANKLE] -= Math.max(0, most - up) * Math.tanh(toes / (ball[1] + 0.05 * this.scale) / Math.max(0.02, most - up));
      this.#write(leg, pelvis);
    }
    for (let i = 0; i < 8; i++) {
      let lift = softPlus(margin * (i ? 0.5 : 1) - Math.min(heel(), tip()), i ? 1e-4 : round);
      if (!(lift > 0)) return;
      this.#hipJoint(leg, pelvis, va);
      const fore = (leg.ankle.x - va.x) * Math.sin(pelvis.yaw) + (leg.ankle.z - va.z) * Math.cos(pelvis.yaw),
        share = smooth((fore / this.leg - 0.08) / 0.22);
      if (share > 0) {
        const raise = (share * lift) / fore;
        a[FLEX] += raise;
        a[ANKLE] += raise;
        lift *= 1 - share;
        this.#write(leg, pelvis);
        this.#hipJoint(leg, pelvis, va);
      }
      const o = scratch;
      o.ankle.copy(leg.ankle);
      o.ankle.y += lift;
      o.foot.copy(w['foot' + id]);
      vb.copy(X).applyQuaternion(w['thigh' + id]);
      this.#bend(va, o.ankle, vb, o);
      encodeLeg(a, pelvis.yaw, o.thigh, o.knee, o.foot, a[TOE]);
      this.#limitLeg(leg, pelvis, back);
      this.#write(leg, pelvis);
    }
  }

  #limitLeg(leg: Leg, pelvis: Pelvis, back: number) {
    const a = leg.angles;
    qa.setFromAxisAngle(Y, pelvis.yaw).multiply(qb.setFromEuler(e.set(-a[FLEX], a[TWIST], a[ABDUCT], 'XZY')));
    e.setFromQuaternion(qb.copy(pelvis.q).invert().multiply(qa), 'XZY');
    const flex = -e.x - a[FLEX],
      open = e.z - a[ABDUCT],
      twist = e.y - a[TWIST];
    const hold = (i: number, held: (x: number) => number) => {
      const start = leg.start[i];
      a[i] = held(a[i]) + (start - held(start)) * back;
    };
    hold(FLEX, (x) => limit('hipFlexion', (x + flex) / RAD) * RAD - flex);
    hold(ABDUCT, (x) => leg.sign * limit('hipAbduction', (leg.sign * (x + open)) / RAD) * RAD - open);
    hold(TWIST, (x) => limit('hipTwist', (x + twist) / RAD) * RAD - twist);
    hold(ANKLE, (x) => -limit('ankle', -x / RAD) * RAD);
    hold(TOE, (x) => limit('toeExtension', x / RAD) * RAD);
    a[KNEE] = clamp(a[KNEE], 1.5 * RAD, (LIMITS.kneeFlexion[1] - 2) * RAD);
  }

  #write(leg: Leg, pelvis: Pelvis) {
    const w = this.pose.world,
      id = leg.sign > 0 ? 'L' : 'R';
    decodeLeg(leg.angles, pelvis.yaw, w['thigh' + id], w['shin' + id], w['foot' + id], w['toe' + id]);
    this.#hipJoint(leg, pelvis, leg.ankle);
    leg.ankle
      .add(va.set(0, -this.body.thigh, 0).applyQuaternion(w['thigh' + id]))
      .add(va.set(0, -this.body.calf, 0).applyQuaternion(w['shin' + id]));
  }

  #upper(root: Root, heading: number, pelvis: Pelvis, dt: number) {
    const g = this.gait,
      w = this.pose.world,
      on = this.engaged.x,
      rest = 1 - on,
      u = {} as Record<Upper, number>,
      phase = this.phase,
      breath = Math.sin(this.time * 1.55),
      arms = this.style.arms;
    const mode = this.active ? 1 : 0;
    for (const key in REST)
      u[key as Upper] = follow(
        this.upper[key as Upper],
        lerp(REST[key as Upper], g[key as Upper], mode),
        dt,
        FEEL.arms,
      );
    const counter = u.chestYaw * RAD * cos(phase - FOLLOW_THROUGH.chest);
    const room = (LIMITS.spineYaw[1] - 3 - u.chestYaw - on * g.pelvisYaw) * RAD,
      ask = -0.78 * this.hips.x,
      twist = ask / (1 + (ask / (1.7 * room)) ** 4) ** 0.25;
    const chestYaw = heading + clamp(twist, -room, room) + counter;
    const pitch =
      (u.lean + this.style.lean) * RAD +
      LEAP.bow * this.low +
      this.leanPitch -
      rest * 0.6 * RAD * breath +
      on * 0.9 * RAD * cos(2 * (phase - 0.12));
    const roll = -this.leanSide - on * 0.28 * g.pelvisList * RAD * cos(phase - lerp(0.16, 0.2, g.run));
    w.chest.setFromEuler(e.set(pitch, chestYaw, roll, 'YXZ'));
    w.spine.slerpQuaternions(pelvis.q, w.chest, 0.5);

    follow(this.look, clamp(wrapAngle(root.look - root.yaw), -1, 1), dt, FEEL.gaze);
    const gaze =
      chestYaw +
      limit('neckYaw', wrapAngle(root.yaw + clamp(this.look.x, -52 * RAD, 52 * RAD) - chestYaw) / RAD, 12) * RAD;
    const rise = pelvis.p.y + this.body.hip[1] - this.leg * g.hipHeight;
    w.head.setFromEuler(
      e.set(
        on * clamp(rise * 0.35, -0.03, 0.03) + 0.12 * this.leanPitch + rest * 0.25 * RAD * breath,
        gaze,
        0.25 * roll,
        'YXZ',
      ),
    );
    w.neck.slerpQuaternions(w.chest, w.head, 0.45);

    const speed = this.path ? (this.path.at(this.clock + 0.01) - this.path.at(this.clock - 0.01)) / 0.02 : 0,
      own = this.bound ? 0.3 : 1,
      big = smooth(((this.leap?.height ?? 0.3) - 0.08) / 0.4),
      throwing = this.path
        ? own *
          clamp(
            this.leap?.stage === 'air'
              ? lerp(8, 70, big)
              : speed > 0 && this.leap
                ? lerp(14, 48, big) * speed
                : -260 * this.low * (this.leap || this.bound ? 1 : -0.7),
            -46,
            lerp(40, 125, big),
          )
        : 0,
      raise = follow(this.swing, this.path ? throwing : 0, dt, 0.075),
      folded = follow(this.fold, this.path && this.leap ? lerp(64, 26, big) : 0, dt, 0.1);
    for (const leg of this.legs) {
      const side = leg.sign,
        id = side > 0 ? 'L' : 'R';
      const at = phase + leg.offset - 0.5,
        shoulder = cos(at - FOLLOW_THROUGH.shoulder),
        elbow = cos(at - FOLLOW_THROUGH.elbow),
        wrist = cos(at - FOLLOW_THROUGH.wrist);
      const flex = limit(
        'shoulderFlexion',
        u.shoulder +
          arms * u.shoulderSwing * (shoulder + 0.06 * cos(2 * at)) +
          rest * 0.5 * breath -
          0.35 * (this.leanPitch / RAD) +
          raise,
      );
      const bend = limit('elbowFlexion', u.elbow + arms * u.elbowSwing * elbow + this.style.elbow + folded);
      const out = u.abduct + this.body.broad + 0.25 * folded;
      const inward = u.inward * (1 + 0.35 * on * shoulder);
      w['collar' + id]
        .copy(w.chest)
        .multiply(
          qa.setFromEuler(
            e.set(
              0,
              -side * on * lerp(1.5, 4.5, g.run) * RAD * shoulder,
              side * (rest * 0.5 * breath - on * g.run * 1.5) * RAD,
              'YXZ',
            ),
          ),
        );
      w['upper' + id]
        .setFromAxisAngle(Y, chestYaw)
        .multiply(
          qa.setFromEuler(e.set(-flex * RAD + 0.5 * pitch, -side * inward * RAD, side * out * RAD + 0.4 * roll, 'ZXY')),
        );
      w['lower' + id].copy(w['upper' + id]).multiply(qa.setFromAxisAngle(X, -bend * RAD));
      const loose = lerp(5, lerp(9, 5, g.run), on);
      w['hand' + id]
        .copy(w['lower' + id])
        .multiply(
          qa.setFromEuler(
            e.set(
              -limit('wristFlexion', loose - on * lerp(7, 9, g.run) * wrist) * RAD * 0.6,
              0,
              -side * limit('wristDeviation', 3 + on * 3 * wrist) * RAD,
              'XZY',
            ),
          ),
        );
    }
  }
}

const held = new Quaternion();
const mine = Array.from({ length: 5 }, () => new Vector3()),
  theirs = Array.from({ length: 5 }, () => new Vector3());
const pelvisNow = { p: new Vector3(), q: new Quaternion(), yaw: 0, drop: 0, tilt: 0 } as Pelvis,
  pelvisThen = { p: new Vector3(), q: new Quaternion(), yaw: 0, drop: 0 } as Pelvis,
  scratch: Rolled & Bent = {
    ankle: new Vector3(),
    foot: new Quaternion(),
    thigh: new Quaternion(),
    knee: 0,
    toe: 0,
    contact: '',
  },
  hinge: Knot[] = [[0.3, 0, 2e4, 0]],
  spare: Spot = { x: 0, z: 0, yaw: 0 },
  soon: Going = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 },
  under: Point = { x: 0, z: 0 },
  wish: Spot = { x: 0, z: 0, yaw: 0 },
  spot: Touch = { forward: 0, up: 0 };
const via = Array.from({ length: COUNT }, (): Knot[] => []);
for (const joint of [FLEX, KNEE, KNEE, ABDUCT, TWIST, ANKLE, ANKLE, TOE]) via[joint].push([0.5, 0, 0, 0]);
function put(joint: number, k: number, at: number, value: number, weight: number, level = 0) {
  const v = via[joint][k];
  v[0] = at;
  v[1] = value;
  v[2] = weight;
  v[3] = level;
}
