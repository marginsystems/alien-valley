import { toWorld } from '../../../src/opening/wreck/frames.ts';
import type { Shot } from './page.ts';

const ship = (eye: number[], target: number[], more: Partial<Shot> = {}): Shot => ({
  eye: toWorld(eye[0], eye[1], eye[2]),
  target: toWorld(target[0], target[1], target[2]),
  ...more,
});

const SPARK = Number(process.env.SPARK ?? 20);

export const VIEWS: Record<string, Shot> = {
  ramp: ship([5.2, 1.0, 2.6], [0.6, 0.9, -1.2], { seconds: 20 }),
  left: ship([8.4, 1.2, -2.2], [0, 0.9, -1.9], { seconds: 20 }),
  burnt: ship([4.3, 1.0, -7.6], [0.6, 0.8, -3.6], { seconds: 20 }),
  back: ship([-2.6, 1.3, -12.4], [0, 0.7, -3], { seconds: 20 }),
  right: ship([-8.2, 1.5, -2.6], [0, 0.8, -1.6], { seconds: 20 }),
  nose: ship([-4.6, 1.5, 7.2], [0, 0.7, 0], { seconds: 20 }),
  paint: ship([2.75, 1.15, -1.15], [1.9, 1.0, -1.75], { seconds: 20 }),
  hole: ship([2.15, 1.25, -3.6], [1.2, 0.7, -4.6], { seconds: 20 }),
  tiles: ship([3.0, 0.25, -1.4], [1.7, -0.35, -2.1], { seconds: 20 }),
  above: ship([7.5, 7.5, -6.5], [1.6, -0.6, -4.2], { seconds: 20 }),
  trench: { eye: [90, 2.4, -14.5], target: [72, 0, -9.5], seconds: 20 },
  torn: { eye: [86.2, 1.3, -14.4], target: [82.2, 0, -11.2], seconds: 20 },
  tornNear: { eye: [84.6, 0.9, -12.9], target: [82.6, 0.1, -11.4], seconds: 20 },
  litter: ship([4.6, 0.7, -7.4], [3.4, -0.6, -5.9], { seconds: 20 }),
  seventy: { eye: [118, 3.4, 32], target: [63, 1.5, -9], fov: 50, seconds: 30 },
  spark: ship([2.9, 1.2, -5.6], [1.3, 0.6, -4.4], { seconds: SPARK }),
  belly: ship([-3.4, 0.5, 2.8], [-1.6, 0.2, 1.6], { seconds: 20 }),
  door: ship([3.3, 1.5, 1.4], [0.6, 1.1, 0.4], { seconds: 20 }),
  panes: ship([0.9, 1.7, 5.2], [0, 1.1, 1.2], { seconds: 20 }),
  window: ship([2.9, 1.2, -0.3], [1.0, 1.1, -0.35], { seconds: 20 }),
  rightWindow: ship([-3.0, 1.5, 1.4], [-1.0, 1.2, 0.7], { seconds: 20 }),
  inside: ship([0, 1.5, -1.6], [0.2, 1.2, 3], { seconds: 20 }),
  pod: { eye: [3, 2.6, 32], target: [62, 3, -9], fov: 40, seconds: 30 },
  flying: ship([1.0, 1.25, 1.0], [-0.6, 0.9, 4], { state: { broken: false, here: false } }),
  alone: ship([8.4, 2.4, 3.4], [0, 0.9, -1.9], { state: { broken: false, here: false }, alone: true }),
  calm: ship([7.5, 1.6, -7.5], [0, 1.6, -3.4], { seconds: 90, state: { smoke: 0.12, sparks: 0 } }),
};
