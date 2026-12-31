// A pose as numbers: where the pelvis is, and how each of 22 joints is turned against the T pose of bones.js, all in the
// world. So nothing here depends on the axes of a bone, and poses from different sources can be mixed.
import {Matrix4, Quaternion as Q, Vector3 as V} from 'three'
import {BONES, SCALE} from './bones.js'

export const JOINTS = ['pelvis', 'spine_01', 'spine_02', 'spine_03', 'neck_01', 'Head', 'clavicle_l', 'upperarm_l', 'lowerarm_l', 'hand_l', 'clavicle_r', 'upperarm_r', 'lowerarm_r', 'hand_r', 'thigh_l', 'calf_l', 'foot_l', 'ball_l', 'thigh_r', 'calf_r', 'foot_r', 'ball_r']
export const J = Object.fromEntries(JOINTS.map((n, i) => [n, i]))
export const PARENT = JOINTS.map(n => J[BONES.find(b => b[0] === n)[1]] ?? -1)
// The rest pose in the world: `at` in metres, feet near y 0, facing +Z, left is +X.
const world = new Map(); for (const [name, up, p, q] of BONES) { const a = world.get(up), at = new V(...p), turn = new Q(...q).normalize(); if (a) { at.applyQuaternion(a.turn).add(a.at); turn.premultiply(a.turn) } world.set(name, {at, turn}) }
export const REST = JOINTS.map(n => world.get(n).at.clone().multiplyScalar(SCALE))
export const LINK = REST.map((p, i) => PARENT[i] < 0 ? p.clone() : p.clone().sub(REST[PARENT[i]]))
export const LONG = LINK.map(v => v.length())
export const TALL = REST[J.pelvis].y

export class Body {
  constructor() { this.p = REST[0].clone(); this.q = JOINTS.map(() => new Q()) }
  copy(b) { this.p.copy(b.p); for (let i = 0; i < 22; i++) this.q[i].copy(b.q[i]); return this }
  // Between two poses. `out` may be one of them.
  mix(a, b, t) { this.p.lerpVectors(a.p, b.p, t); for (let i = 0; i < 22; i++) this.q[i].slerpQuaternions(a.q[i], b.q[i], t); return this }
  // Where every joint is now, into an array of 22 vectors.
  place(P) { P[0].copy(this.p); for (let i = 1; i < 22; i++) P[i].copy(LINK[i]).applyQuaternion(this.q[PARENT[i]]).add(P[PARENT[i]]); return P }
  // Turns a joint and all that hangs on it.
  turn(i, q) { for (const k of BELOW[i]) this.q[k].premultiply(q); return this }
}
export const spots = () => JOINTS.map(() => new V())
export const BELOW = JOINTS.map((_, i) => JOINTS.map((_, k) => k).filter(k => { for (let j = k; j >= 0; j = PARENT[j]) if (j === i) return true; return false }))

// ---- limbs of two bones ----
const m = new Matrix4(), x = new V(), y = new V(), z = new V(), way = new V(), side = new V()
// The turn that brings `long` to +Y and `hinge` close to +X.
export function frame(long, hinge, out) { y.copy(long).normalize(); z.crossVectors(hinge, y).normalize(); x.crossVectors(y, z); return out.setFromRotationMatrix(m.makeBasis(x, y, z)) }
const X = new V(1, 0, 0), Y = new V(0, 1, 0)
// At rest: which way the bones point, and the axis the joint between them bends round.
const LIMBS = Object.fromEntries([['leg_l', 'thigh_l', X], ['leg_r', 'thigh_r', X], ['arm_l', 'upperarm_l', Y], ['arm_r', 'upperarm_r', Y]].map(([name, top, hinge]) => { const a = J[top]; return [name, {a, b: a + 1, c: a + 2, A: LONG[a + 1], B: LONG[a + 2], ra: frame(LINK[a + 1], hinge, new Q()).invert(), rb: frame(LINK[a + 2], hinge, new Q()).invert()}] }))
export const limb = name => LIMBS[name]
const knee = new V(), low = new V(), hinge = new V(), turn = new Q()
// Puts the end of a limb at `to`. `pole` is the way knee or elbow point. What cannot be reached is not reached: returns how
// much is missing. `k` mixes with the pose that is there. The end keeps its own turn.
export function reach(body, P, name, to, pole, k = 1, soft = .012) {
  const l = LIMBS[name], from = P[l.a], full = l.A + l.B; way.subVectors(to, from); let d = way.length(); const want = d, near = full * (1 - soft)
  if (d > near) d = near + (full - near) * (1 - Math.exp(-(d - near) / (full - near))) * .9; d = Math.max(d, Math.abs(l.A - l.B) + .02); way.normalize()
  side.copy(pole).addScaledVector(way, -side.dot(way)); if (side.lengthSq() < 1e-8) side.set(0, 0, 1).addScaledVector(way, -way.z); side.normalize()
  const u = (l.A * l.A - l.B * l.B + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l.A * l.A - u * u)); knee.copy(from).addScaledVector(way, u).addScaledVector(side, h); low.copy(from).addScaledVector(way, d)
  hinge.crossVectors(side, way).normalize(); if (name === 'arm_l') hinge.negate() // both elbows bend round the axis that is up in the T pose
  const one = way.subVectors(knee, from), a = frame(one, hinge, turn).multiply(l.ra); k >= 1 ? body.q[l.a].copy(a) : body.q[l.a].slerp(a, k)
  const b = frame(low.sub(knee), hinge, turn).multiply(l.rb); k >= 1 ? body.q[l.b].copy(b) : body.q[l.b].slerp(b, k)
  P[l.b].copy(LINK[l.b]).applyQuaternion(body.q[l.a]).add(P[l.a]); P[l.c].copy(LINK[l.c]).applyQuaternion(body.q[l.b]).add(P[l.b])
  for (const i of BELOW[l.c]) if (i !== l.c) P[i].copy(LINK[i]).applyQuaternion(body.q[PARENT[i]]).add(P[PARENT[i]])
  return Math.max(0, want - d)
}
