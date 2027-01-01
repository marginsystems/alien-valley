import { Quaternion as Q, Vector3 as V, type Matrix4 } from 'three';
import { Body, J, spots } from './body.ts';
export const SOLE: [side: number, up: number, ahead: number, toe: number][] = [
  [-0.045, 0.012, -0.092, 0],
  [0.045, 0.012, -0.092, 0],
  [-0.05, -0.018, -0.074, 0],
  [0.05, -0.018, -0.074, 0],
  [-0.052, -0.022, -0.045, 0],
  [0.052, -0.022, -0.045, 0],
  [-0.05, -0.022, 0.02, 0],
  [0.05, -0.022, 0.02, 0],
  [-0.055, -0.022, 0.1, 0],
  [0.055, -0.022, 0.1, 0],
  [-0.056, -0.022, 0.155, 0.5],
  [0.058, -0.022, 0.155, 0.5],
  [-0.052, -0.02, 0.2, 1],
  [0.05, -0.02, 0.2, 1],
  [-0.034, -0.01, 0.232, 1],
  [0.03, -0.01, 0.232, 1],
  [0, 0.004, 0.246, 1],
];

const X = new V(1, 0, 0),
  Y = new V(0, 1, 0),
  Z = new V(0, 0, 1),
  rad = Math.PI / 180;
export function bindPose(): Body {
  const b = new Body(),
    q = new Q();
  for (const [s, k] of [
    ['l', 1],
    ['r', -1],
  ] as const) {
    b.turn(J['upperarm_' + s], q.setFromAxisAngle(Z, -k * 54 * rad));
    b.q[J['lowerarm_' + s]].multiply(q.setFromAxisAngle(Y, -k * 20 * rad));
    b.q[J['hand_' + s]].multiply(q);
    b.q[J['thigh_' + s]].setFromAxisAngle(X, -6 * rad).premultiply(q.setFromAxisAngle(Z, k * 2 * rad));
    b.q[J['calf_' + s]].setFromAxisAngle(X, 6 * rad).premultiply(q);
  }
  return b;
}
export const BIND = bindPose(),
  AT = BIND.place(spots());
export const HALF: [name: string, from: string, to: string][] = [
  ['hip_l', 'pelvis', 'thigh_l'],
  ['hip_r', 'pelvis', 'thigh_r'],
  ['knee_l', 'thigh_l', 'calf_l'],
  ['knee_r', 'thigh_r', 'calf_r'],
  ['shoulder_l', 'clavicle_l', 'upperarm_l'],
  ['shoulder_r', 'clavicle_r', 'upperarm_r'],
  ['elbow_l', 'upperarm_l', 'lowerarm_l'],
  ['elbow_r', 'upperarm_r', 'lowerarm_r'],
  ['ankle_l', 'calf_l', 'foot_l'],
  ['ankle_r', 'calf_r', 'foot_r'],
  ['neck', 'spine_03', 'Head'],
];
export const BONE: Record<string, number> = {
  ...J,
  ...Object.fromEntries(HALF.map(([n], i) => [n, 22 + i])),
  tool: 22 + HALF.length,
};
export const COUNT = 23 + HALF.length;
const home = BIND.q.map((q) => q.clone().invert()),
  q1 = new Q(),
  q2 = new Q(),
  v = new V(),
  one = new V(1, 1, 1),
  none = new V(1e-5, 1e-5, 1e-5);
export function drape(body: Body, P: V[], out: Matrix4[], held = 1): Matrix4[] {
  for (let i = 0; i < 22; i++) {
    q1.copy(body.q[i]).multiply(home[i]);
    v.copy(AT[i]).applyQuaternion(q1).negate().add(P[i]);
    out[i].compose(v, q1, one);
  }
  HALF.forEach(([, a, b], i) => {
    q1.copy(body.q[J[a]]).multiply(home[J[a]]);
    q2.copy(body.q[J[b]]).multiply(home[J[b]]);
    q1.slerp(q2, 0.5);
    v.copy(AT[J[b]]).applyQuaternion(q1).negate().add(P[J[b]]);
    out[22 + i].compose(v, q1, one);
  });
  out[COUNT - 1].copy(out[J.hand_r]);
  if (held < 1) {
    v.copy(P[J.hand_r]);
    out[COUNT - 1].compose(v, q1, none);
  }
  return out;
}
