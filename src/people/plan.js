import {Quaternion as Q, Vector3 as V} from 'three'
import {Body, J, spots} from './body.js'
// Measures of the suit that shape, movement and tests share. Metres, in the T pose of body.js, left side.
// The outline of a boot's sole against its ankle: out to the side, height over the floor, ahead, share of the toes.
export const SOLE = [[-.045, .012, -.092, 0], [.045, .012, -.092, 0], [-.050, -.018, -.074, 0], [.050, -.018, -.074, 0], [-.052, -.022, -.045, 0], [.052, -.022, -.045, 0], [-.050, -.022, .02, 0], [.050, -.022, .02, 0], [-.055, -.022, .10, 0], [.055, -.022, .10, 0], [-.056, -.022, .155, .5], [.058, -.022, .155, .5], [-.052, -.020, .20, 1], [.050, -.020, .20, 1], [-.034, -.010, .232, 1], [.030, -.010, .232, 1], [0, .004, .246, 1]]

// The pose the suit is made in: arms hang a little away from the body, elbows and knees slightly bent, so that cloth has
// the shortest way to every other pose.
const X = new V(1, 0, 0), Y = new V(0, 1, 0), Z = new V(0, 0, 1), rad = Math.PI / 180
export function bindPose() {
  const b = new Body(), q = new Q()
  for (const [s, k] of [['l', 1], ['r', -1]]) {
    b.turn(J['upperarm_' + s], q.setFromAxisAngle(Z, -k * 54 * rad)); b.q[J['lowerarm_' + s]].multiply(q.setFromAxisAngle(Y, -k * 20 * rad)); b.q[J['hand_' + s]].multiply(q)
    b.q[J['thigh_' + s]].setFromAxisAngle(X, -6 * rad).premultiply(q.setFromAxisAngle(Z, k * 2 * rad)); b.q[J['calf_' + s]].setFromAxisAngle(X, 6 * rad).premultiply(q)
  }
  return b
}
export const BIND = bindPose(), AT = BIND.place(spots())
// The bones of the skin: the 22 joints, a bone at half the angle where a sleeve or a trouser leg bends, and the scanner.
export const HALF = [['hip_l', 'pelvis', 'thigh_l'], ['hip_r', 'pelvis', 'thigh_r'], ['knee_l', 'thigh_l', 'calf_l'], ['knee_r', 'thigh_r', 'calf_r'], ['shoulder_l', 'clavicle_l', 'upperarm_l'], ['shoulder_r', 'clavicle_r', 'upperarm_r'], ['elbow_l', 'upperarm_l', 'lowerarm_l'], ['elbow_r', 'upperarm_r', 'lowerarm_r'], ['ankle_l', 'calf_l', 'foot_l'], ['ankle_r', 'calf_r', 'foot_r'], ['neck', 'spine_03', 'Head']]
export const BONE = {...J, ...Object.fromEntries(HALF.map(([n], i) => [n, 22 + i])), tool: 22 + HALF.length}
export const COUNT = 23 + HALF.length
const home = BIND.q.map(q => q.clone().invert()), q1 = new Q(), q2 = new Q(), v = new V(), one = new V(1, 1, 1), none = new V(1e-5, 1e-5, 1e-5)
// What each bone does to the suit in a pose: `out` is a list of matrices.
export function drape(body, P, out, held = 1) {
  for (let i = 0; i < 22; i++) { q1.copy(body.q[i]).multiply(home[i]); v.copy(AT[i]).applyQuaternion(q1).negate().add(P[i]); out[i].compose(v, q1, one) }
  HALF.forEach(([, a, b], i) => { q1.copy(body.q[J[a]]).multiply(home[J[a]]); q2.copy(body.q[J[b]]).multiply(home[J[b]]); q1.slerp(q2, .5); v.copy(AT[J[b]]).applyQuaternion(q1).negate().add(P[J[b]]); out[22 + i].compose(v, q1, one) })
  out[COUNT - 1].copy(out[J.hand_r]); if (held < 1) { v.copy(P[J.hand_r]); out[COUNT - 1].compose(v, q1, none) }
  return out
}
