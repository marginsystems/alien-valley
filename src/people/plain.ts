// The public walk and run of marginsystems/threejs-game-rendering (MIT, in walk/).
import { Quaternion as Q, Vector3 as V } from 'three';
import type { Point } from '../world/types.ts';
import { Locomotion } from './walk/locomotion.ts';
import type { Pose } from './walk/pose.ts';
import { describe } from './walk/rig.ts';
import { J, JOINTS, LINK, LONG, REST, limb, reach, spots, type Body } from './body.ts';
import type { Engine, Floor, StridePlace, StrideWant } from './types.ts';

const NAMES: Record<string, string> = {
    pelvis: 'hips',
    spine_01: 'spine',
    spine_03: 'chest',
    neck_01: 'neck',
    Head: 'head',
  },
  SIDES: Record<string, string> = {
    clavicle: 'collar',
    upperarm: 'upper',
    lowerarm: 'lower',
    hand: 'hand',
    thigh: 'thigh',
    calf: 'shin',
    foot: 'foot',
    ball: 'toe',
  };
for (const [s, id] of [
  ['l', 'L'],
  ['r', 'R'],
])
  for (const k in SIDES) NAMES[`${k}_${s}`] = SIDES[k] + id;
const down = new V(0, -1, 0),
  up = new V(0, 1, 0),
  foot = LINK[J.ball_l],
  ankle = REST[J.foot_l].y + 0.022,
  k = Math.hypot(foot.x, foot.z) / 0.149;
const FIX = JOINTS.map((n, i) => {
  const q = new Q(),
    next = ({ upperarm: 1, lowerarm: 1, hand: 0, thigh: 1, calf: 1 } as Record<string, number | undefined>)[
      n.slice(0, -2)
    ];
  if (next !== undefined) q.setFromUnitVectors(LINK[i + next].clone().normalize(), down);
  else if (/^(foot|ball)/.test(n))
    q.setFromAxisAngle(up, -Math.atan2(LINK[J['ball' + n.slice(-2)]].x, LINK[J['ball' + n.slice(-2)]].z));
  return q;
});
const BODY = describe({
  thigh: LONG[J.calf_l],
  calf: LONG[J.foot_l],
  ankle,
  hip: LINK[J.thigh_l].toArray(),
  ball: [Math.max(0.012, REST[J.ball_l].y + 0.022), Math.hypot(foot.x, foot.z)],
  broad: 3,
  wide: 0.055,
  girth: 1.12,
  rear: [
    [-0.092, 0.034],
    [-0.074, 0.004],
    [-0.045, 0],
    [0.02, 0],
    [0.14, 0],
  ],
  front: [
    [-0.01, 0],
    [0, 0],
    [0.05, 0],
    [0.085, 0.012],
    [0.098, 0.026],
  ].map(([z, y]) => [z * k, y - REST[J.ball_l].y - 0.022]),
});
export const plain: Engine = { name: 'made', tick: 1 / 60, join: (ground) => new Stride(ground) };
const v = new V(),
  lerp = (a: number, b: number, t: number) => a + (b - a) * t,
  smooth = (a: number, b: number, x: number) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
interface Foot {
  h: number | null;
  v: number;
  up: V;
}
class Stride {
  declare ground: Floor;
  declare flat: number | null;
  declare walk: Locomotion;
  declare spots: V[];
  declare floor: number | null;
  declare off: Point;
  declare deep: number;
  declare vDeep: number;
  declare vFloor: number;
  declare feet: Foot[];
  declare contacts: boolean[];
  declare at: { x: number; z: number; yaw: number; vx: number; vz: number };
  declare tilt: Q;
  declare n: V;
  declare to: V;
  declare pole: V;
  declare spin: number;
  declare dip: number;
  declare pose: Pose;
  declare dt: number;
  declare fresh: boolean;
  declare sink?: number;
  constructor(ground: Floor) {
    this.ground = ground;
    this.flat = null;
    this.walk = new Locomotion(BODY);
    this.spots = spots();
    this.floor = null;
    this.off = { x: 0, z: 0 };
    this.deep = 0;
    this.vDeep = 0;
    this.vFloor = 0;
    this.feet = [0, 1].map((): Foot => ({ h: null, v: 0, up: new V(0, 1, 0) }));
    this.contacts = [true, true];
    this.at = { x: 0, z: 0, yaw: 0, vx: 0, vz: 0 };
    this.tilt = new Q();
    this.n = new V();
    this.to = new V();
    this.pole = new V();
    this.spin = 0;
  }
  get yaw() {
    return this.at.yaw;
  }
  height(x: number, z: number) {
    return this.flat ?? this.ground.height(x, z);
  }
  place({ x, z, yaw, vx = 0, vz = 0 }: StridePlace) {
    this.walk = new Locomotion(BODY, { x, z, yaw });
    this.at = { x, z, yaw, vx: 0, vz: 0 };
    this.floor = null;
    this.feet.forEach((f) => {
      f.h = null;
    });
    this.spin = 0;
    this.step({ x, z, vx, vz, face: yaw, dip: 0 });
  }
  step(want: StrideWant, tempo = 1) {
    const a = this.at,
      dt = 1 / 60 / tempo,
      turn = Math.atan2(Math.sin(want.face - a.yaw), Math.cos(want.face - a.yaw));
    this.spin += (Math.max(-7, Math.min(7, turn * 9)) - this.spin) * (1 - Math.exp(-dt * 18));
    a.yaw += this.spin * dt;
    a.x = want.x;
    a.z = want.z;
    a.vx = want.vx;
    a.vz = want.vz;
    this.dip = want.dip;
    this.pose = this.walk.update(dt, a);
    this.dt = dt;
    this.contacts = this.walk.legs.map((l) => !l.swinging);
    this.fresh = true;
    this.vDeep += (190 * (want.dip - this.deep) - 26 * this.vDeep) * dt;
    this.deep += this.vDeep * dt;
  }
  read(body: Body) {
    const { pose, spots: P, dt } = this;
    body.p.copy(pose.position);
    JOINTS.forEach((n, i) => {
      const key = NAMES[n];
      key ? body.q[i].copy(pose.world[key]).multiply(FIX[i]) : 0;
    });
    body.q[J.spine_02].slerpQuaternions(body.q[J.spine_01], body.q[J.spine_03], 0.5);
    const a = this.at;
    let mean = 0;
    for (const [x, z] of [
      [0, 0],
      [0.2, 0.1],
      [-0.2, 0.1],
      [0.1, -0.2],
      [-0.1, -0.2],
    ])
      mean += this.height(a.x + x, a.z + z) / 5;
    body.place(P);
    const last = this.floor === null;
    if (last) {
      this.floor = mean;
      this.vFloor = 0;
    } else if (this.fresh) {
      const w = 15;
      this.vFloor += (w * w * (mean - this.floor!) - 2 * w * this.vFloor) * dt;
      this.floor! += this.vFloor * dt;
    }
    const tips = ['l', 'r'].map((s) =>
        v
          .copy(LINK[J.ball_l])
          .setY(0)
          .multiplyScalar(0.75)
          .applyQuaternion(body.q[J['ball_' + s]])
          .add(P[J['ball_' + s]])
          .clone(),
      ),
      goals = ['l', 'r'].map((s, i) => {
        const f = this.feet[i],
          c = J['foot_' + s],
          b = J['ball_' + s],
          x = (P[c].x + P[b].x) / 2,
          z = (P[c].z + P[b].z) / 2,
          high = Math.min(P[c].y - ankle, P[b].y - BODY.ball[0]),
          stands = !this.walk.legs[i].swinging,
          lead = stands ? 0 : 0.05,
          X = x + a.vx * lead,
          Z = z + a.vz * lead;
        let h = this.height(X, Z);
        for (const t of [-0.5, 0.35])
          h = Math.max(h, this.height(X + (P[b].x - P[c].x) * (t + 0.5), Z + (P[b].z - P[c].z) * (t + 0.5)) - 0.035);
        const e = 0.1,
          n = this.n
            .set(this.height(x - e, z) - this.height(x + e, z), 2 * e, this.height(x, z - e) - this.height(x, z + e))
            .normalize();
        if (f.h === null) {
          f.h = h;
          f.v = 0;
          f.up.copy(n);
        } else if (this.fresh) {
          const w = stands ? 45 : 24;
          f.v += (w * w * (h - f.h) - 2 * w * f.v) * dt;
          f.h += f.v * dt;
          if (!stands && high < 0.1 && f.h < h) f.h += (h - f.h) * 0.25;
          f.up.lerp(n, 1 - Math.exp(-dt * (stands ? 30 : 10))).normalize();
        }
        this.tilt.setFromUnitVectors(up, f.up).slerp(new Q(), smooth(0.02, 0.16, high));
        let lift = 0;
        if (!stands) {
          const free = lerp(-0.03, 0.012, smooth(0, 0.05, high));
          for (const [p, low] of [
            [P[c], P[c].y - ankle],
            [P[b], P[b].y - BODY.ball[0]],
            [tips[i], tips[i].y - BODY.ball[0]],
          ] as [V, number][])
            lift = Math.max(lift, this.height(p.x, p.z) + free - f.h - low);
        }
        return { to: new V(P[c].x, P[c].y + f.h + Math.min(lift, 0.16), P[c].z), tilt: this.tilt.clone() };
      });
    this.fresh = false;
    let drop = this.deep;
    for (const [i, s] of ['l', 'r'].entries()) {
      const l = limb('leg_' + s),
        hip = P[l.a],
        g = goals[i].to,
        flat = Math.hypot(g.x - hip.x, g.z - hip.z),
        most = Math.sqrt(Math.max(0.01, ((l.A + l.B) * 0.992) ** 2 - flat * flat));
      drop = Math.max(drop, Math.min(this.deep + 0.3, hip.y + this.floor! - g.y - most));
    }
    this.sink =
      this.sink === undefined || last ? drop : this.sink + (drop - this.sink) * (drop > this.sink ? 0.5 : 0.15);
    body.p.y += this.floor! - Math.max(this.sink, this.deep);
    body.p.x -= Math.sin(a.yaw) * this.deep * 0.3;
    body.p.z -= Math.cos(a.yaw) * this.deep * 0.3;
    body.place(P);
    for (const [i, s] of ['l', 'r'].entries()) {
      const l = limb('leg_' + s),
        g = goals[i].to;
      if (!this.contacts[i]) g.y = Math.min(g.y, P[l.a].y - 0.4);
      body.q[l.c].premultiply(goals[i].tilt);
      body.q[l.c + 1].premultiply(goals[i].tilt);
      this.pole.set(0, 0, 1).applyQuaternion(body.q[l.a]);
      reach(body, P, 'leg_' + s, goals[i].to, this.pole, 1, 0.004);
    }
    return body;
  }
}
