import type { Quaternion, Vector3 } from 'three';

export interface Pose {
  position: Vector3;
  world: Record<string, Quaternion>;
}
export const BONES = Object.freeze([
  'hips',
  'spine',
  'chest',
  'neck',
  'head',
  ...['L', 'R'].flatMap((id) =>
    ['collar', 'upper', 'lower', 'hand', 'thigh', 'shin', 'foot', 'toe'].map((name) => name + id),
  ),
]);
