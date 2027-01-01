import { Matrix4, Quaternion as Q, Vector3 as V } from 'three';
import { BONES, SCALE } from './bones.ts';

export const JOINTS = [
  'pelvis',
  'spine_01',
  'spine_02',
  'spine_03',
  'neck_01',
  'Head',
  'clavicle_l',
  'upperarm_l',
  'lowerarm_l',
  'hand_l',
  'clavicle_r',
  'upperarm_r',
  'lowerarm_r',
  'hand_r',
  'thigh_l',
  'calf_l',
  'foot_l',
  'ball_l',
  'thigh_r',
  'calf_r',
  'foot_r',
  'ball_r',
];
export const J: Record<string, number> = Object.fromEntries(JOINTS.map((n, i) => [n, i]));
export const PARENT = JOINTS.map((n) => J[BONES.find((b) => b[0] === n)![1]!] ?? -1);
const world = new Map<string | null, { at: V; turn: Q }>();
for (const [name, up, p, q] of BONES) {
  const a = world.get(up),
    at = new V(...p),
    turn = new Q(...q).normalize();
  if (a) {
    at.applyQuaternion(a.turn).add(a.at);
    turn.premultiply(a.turn);
  }
  world.set(name, { at, turn });
}
export const REST = JOINTS.map((n) => world.get(n)!.at.clone().multiplyScalar(SCALE));
export const LINK = REST.map((p, i) => (PARENT[i] < 0 ? p.clone() : p.clone().sub(REST[PARENT[i]])));
export const LONG = LINK.map((v) => v.length());
export const TALL = REST[J.pelvis].y;

export class Body {
  declare p: V;
  declare q: Q[];
  constructor() {
    this.p = REST[0].clone();
    this.q = JOINTS.map(() => new Q());
  }
  copy(b: Body): this {
    this.p.copy(b.p);
    for (let i = 0; i < 22; i++) this.q[i].copy(b.q[i]);
    return this;
  }
  mix(a: Body, b: Body, t: number): this {
    this.p.lerpVectors(a.p, b.p, t);
    for (let i = 0; i < 22; i++) this.q[i].slerpQuaternions(a.q[i], b.q[i], t);
    return this;
  }
  place(P: V[]): V[] {
    P[0].copy(this.p);
    for (let i = 1; i < 22; i++) P[i].copy(LINK[i]).applyQuaternion(this.q[PARENT[i]]).add(P[PARENT[i]]);
    return P;
  }
  turn(i: number, q: Q): this {
    for (const k of BELOW[i]) this.q[k].premultiply(q);
    return this;
  }
}
export const spots = (): V[] => JOINTS.map(() => new V());
export const BELOW = JOINTS.map((_, i) =>
  JOINTS.map((_, k) => k).filter((k) => {
    for (let j = k; j >= 0; j = PARENT[j]) if (j === i) return true;
    return false;
  }),
);

const m = new Matrix4(),
  x = new V(),
  y = new V(),
  z = new V(),
  way = new V(),
  side = new V();
export function frame(long: V, hinge: V, out: Q): Q {
  y.copy(long).normalize();
  z.crossVectors(hinge, y).normalize();
  x.crossVectors(y, z);
  return out.setFromRotationMatrix(m.makeBasis(x, y, z));
}
const X = new V(1, 0, 0),
  Y = new V(0, 1, 0);
export interface Limb {
  a: number;
  b: number;
  c: number;
  A: number;
  B: number;
  ra: Q;
  rb: Q;
}
const LIMBS: Record<string, Limb> = Object.fromEntries(
  (
    [
      ['leg_l', 'thigh_l', X],
      ['leg_r', 'thigh_r', X],
      ['arm_l', 'upperarm_l', Y],
      ['arm_r', 'upperarm_r', Y],
    ] as const
  ).map(([name, top, hinge]) => {
    const a = J[top];
    return [
      name,
      {
        a,
        b: a + 1,
        c: a + 2,
        A: LONG[a + 1],
        B: LONG[a + 2],
        ra: frame(LINK[a + 1], hinge, new Q()).invert(),
        rb: frame(LINK[a + 2], hinge, new Q()).invert(),
      },
    ];
  }),
);
export const limb = (name: string): Limb => LIMBS[name];
const knee = new V(),
  low = new V(),
  hinge = new V(),
  turn = new Q();
export function reach(body: Body, P: V[], name: string, to: V, pole: V, k = 1, soft = 0.012): number {
  const l = LIMBS[name],
    from = P[l.a],
    full = l.A + l.B;
  way.subVectors(to, from);
  let d = way.length();
  const want = d,
    near = full * (1 - soft);
  if (d > near) d = near + (full - near) * (1 - Math.exp(-(d - near) / (full - near))) * 0.9;
  d = Math.max(d, Math.abs(l.A - l.B) + 0.02);
  way.normalize();
  side.copy(pole).addScaledVector(way, -side.dot(way));
  if (side.lengthSq() < 1e-8) side.set(0, 0, 1).addScaledVector(way, -way.z);
  side.normalize();
  const u = (l.A * l.A - l.B * l.B + d * d) / (2 * d),
    h = Math.sqrt(Math.max(0, l.A * l.A - u * u));
  knee.copy(from).addScaledVector(way, u).addScaledVector(side, h);
  low.copy(from).addScaledVector(way, d);
  hinge.crossVectors(side, way).normalize();
  if (name === 'arm_l') hinge.negate();
  const one = way.subVectors(knee, from),
    a = frame(one, hinge, turn).multiply(l.ra);
  k >= 1 ? body.q[l.a].copy(a) : body.q[l.a].slerp(a, k);
  const b = frame(low.sub(knee), hinge, turn).multiply(l.rb);
  k >= 1 ? body.q[l.b].copy(b) : body.q[l.b].slerp(b, k);
  P[l.b].copy(LINK[l.b]).applyQuaternion(body.q[l.a]).add(P[l.a]);
  P[l.c].copy(LINK[l.c]).applyQuaternion(body.q[l.b]).add(P[l.b]);
  for (const i of BELOW[l.c]) if (i !== l.c) P[i].copy(LINK[i]).applyQuaternion(body.q[PARENT[i]]).add(P[PARENT[i]]);
  return Math.max(0, want - d);
}
