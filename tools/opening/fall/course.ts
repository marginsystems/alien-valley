import type { Vector3 } from 'three';
import type { FallState } from '../../../src/opening/fall/types.ts';

interface Moment {
  t: number;
  high: number;
  heat: number;
  cloud: number;
  pitch: number;
}

const DEGREE = Math.PI / 180;
const HEADING = -1.48;

export const COURSE: Moment[] = [
  { t: 0, high: 120, heat: 0, cloud: 0, pitch: 21 },
  { t: 4, high: 104, heat: 0, cloud: 0, pitch: 21 },
  { t: 6, high: 80, heat: 0.02, cloud: 0, pitch: 22 },
  { t: 8.5, high: 62, heat: 0.8, cloud: 0, pitch: 25 },
  { t: 10, high: 52, heat: 1, cloud: 0, pitch: 26 },
  { t: 11.5, high: 43, heat: 0.75, cloud: 0, pitch: 26 },
  { t: 13, high: 30, heat: 0.15, cloud: 0, pitch: 25 },
  { t: 14.2, high: 21, heat: 0, cloud: 0, pitch: 24 },
  { t: 15.6, high: 12.5, heat: 0, cloud: 0, pitch: 22 },
  { t: 16.6, high: 9.2, heat: 0, cloud: 0.45, pitch: 20 },
  { t: 17.4, high: 7.2, heat: 0, cloud: 1, pitch: 18 },
  { t: 18, high: 6, heat: 0, cloud: 1, pitch: 16 },
];

export function stateAt(t: number, sun: Vector3): FallState {
  let i = 0;
  while (i < COURSE.length - 2 && t > COURSE[i + 1].t) i++;
  const a = COURSE[i];
  const b = COURSE[i + 1];
  const share = Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)));
  const between = (key: 'high' | 'heat' | 'cloud' | 'pitch') => a[key] + (b[key] - a[key]) * share;
  return {
    high: between('high'),
    heat: between('heat'),
    cloud: between('cloud'),
    pitch: between('pitch') * DEGREE,
    heading: HEADING,
    roll: -0.05 * Math.sin(t * 0.7),
    sun,
  };
}
