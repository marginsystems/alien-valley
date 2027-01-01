import { Bone, Group, Quaternion, Vector3 } from 'three';
import { BONES, type Pose } from './pose.ts';
import { rocker, type Outline, type Rocker } from './sole.ts';

type Triple = [x: number, y: number, z: number];
export interface Limbs {
  thigh: number;
  calf: number;
  ankle: number;
  hip: Readonly<Triple>;
  ball: readonly [up: number, ahead: number];
  broad: number;
  girth: number;
  wide: number;
  rear: Rocker;
  front: Rocker;
}
export interface Measures {
  thigh: number;
  calf: number;
  ankle: number;
  hip: Triple;
  ball: [up: number, ahead: number];
  rear?: Outline;
  front?: Outline;
  wide?: number;
  broad?: number;
  girth?: number;
}

export const PARENTS: Readonly<Record<string, string | null>> = Object.freeze({
  hips: null,
  spine: 'hips',
  chest: 'spine',
  neck: 'chest',
  head: 'neck',
  ...Object.fromEntries(
    ['L', 'R'].flatMap((id) => [
      ['collar' + id, 'chest'],
      ['upper' + id, 'collar' + id],
      ['lower' + id, 'upper' + id],
      ['hand' + id, 'lower' + id],
      ['thigh' + id, 'hips'],
      ['shin' + id, 'thigh' + id],
      ['foot' + id, 'shin' + id],
      ['toe' + id, 'foot' + id],
    ]),
  ),
});

const REAR: Outline = [
  [-0.064, 0.033],
  [-0.056, 0.026],
  [-0.021, 0.006],
  [0, 0],
  [0.06, 0.004],
  [0.14, 0.002],
];
const FRONT: Outline = [
  [-0.009, -0.021],
  [0.005, -0.022],
  [0.041, -0.022],
  [0.075, -0.015],
  [0.088, 0.002],
  [0.089, 0.006],
];

export function describe({
  thigh,
  calf,
  ankle,
  hip,
  ball,
  rear = REAR,
  front = FRONT,
  wide = 0.05,
  broad = 0,
  girth = 1,
}: Measures): Limbs {
  return Object.freeze({
    thigh,
    calf,
    ankle,
    hip: Object.freeze<Triple>([...hip]),
    ball: Object.freeze<Measures['ball']>([...ball]),
    broad,
    girth,
    wide,
    rear: rocker(rear.map(([z, y]) => [z, y - ankle])),
    front: rocker(front),
  });
}

export interface Rig {
  root: Group;
  bones: Record<string, Bone>;
  body: Limbs;
  apply(pose: Pose): void;
}
export function createRig({ legs = 1, build = 1, shoulder = 0.203, name = 'actor' } = {}): Rig {
  const thigh = 0.44 * legs,
    calf = 0.435 * legs,
    ankle = 0.085,
    ball: Measures['ball'] = [0.022, 0.149],
    half = 0.0915 * build;
  const at: Record<string, Triple> = {
    hips: [0, thigh + calf + ankle, 0],
    spine: [0, 0.108, 0],
    chest: [0, 0.182, 0],
    neck: [0, 0.237, 0.007],
    head: [0, 0.092, 0.021],
  };
  for (const [id, s] of [
    ['L', 1],
    ['R', -1],
  ] as const) {
    at['collar' + id] = [s * 0.03 * build, 0.162, -0.008];
    at['upper' + id] = [s * (shoulder - 0.03) * build, 0.006, 0];
    at['lower' + id] = [0, -0.303, 0];
    at['hand' + id] = [0, -0.257, 0];
    at['thigh' + id] = [s * half, 0, 0];
    at['shin' + id] = [0, -thigh, 0];
    at['foot' + id] = [0, -calf, 0];
    at['toe' + id] = [0, ball[0] - ankle, ball[1]];
  }
  const root = new Group(),
    bones: Record<string, Bone> = {};
  root.name = name;
  for (const key of BONES) {
    const bone = new Bone();
    bone.name = key;
    bone.position.set(...at[key]);
    (PARENTS[key] ? bones[PARENTS[key]] : root).add(bone);
    bones[key] = bone;
  }
  const body = describe({
    thigh,
    calf,
    ankle,
    hip: [half, 0, 0],
    ball,
    broad: 14 * Math.max(0, build - 1) + 130 * (0.203 - shoulder),
    girth: Math.max(1, build),
  });
  return { root, bones, body, apply: (pose: Pose) => applyPose(bones, pose) };
}

const inverse = new Quaternion();
export function applyPose(bones: Record<string, Bone>, pose: Pose): void {
  bones.hips.position.copy(pose.position);
  for (const key of BONES) {
    const parent = PARENTS[key];
    if (parent) bones[key].quaternion.copy(inverse.copy(pose.world[parent]).invert()).multiply(pose.world[key]);
    else bones[key].quaternion.copy(pose.world[key]);
  }
}
export const footPoint = (bone: Bone, z: number, y: number, out = new Vector3()): Vector3 =>
  out.set(0, y, z).applyMatrix4(bone.matrixWorld);
