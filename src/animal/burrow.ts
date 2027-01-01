import { Vector3 } from 'three';
import { clamp, seeded, smooth } from './random.ts';
import type { Land } from './types.ts';

type Crossing = [number, number, number, number];
interface Passage {
  rise: Vector3;
  dive: Vector3;
  length: number;
  follow(distance: number, position: Vector3, tangent: Vector3): void;
  right: Vector3;
}
export interface Dive extends Passage {
  speed: number;
  index: number;
  start: number;
}
export interface SandEvent {
  path: Dive;
  distance: number;
  age: number;
  gape: number;
}
export interface SandPaths {
  read(seconds: number): SandEvent;
  period: number;
  events: Dive[];
}

const crossings: Crossing[] = [
  [102, 13, 77, 83],
  [-69, 153, -114, 86],
  [9, -100, 77, -118],
  [-143, -46, -85, -36],
  [140, 95, 95, 155],
  [113, -81, 75, -26],
];

function passage(ground: Land, [ax, az, bx, bz]: Crossing, lift: number, lean: number): Passage {
  const at = (x: number, z: number) => new Vector3(x, ground.height(x, z), z);
  const rise = at(ax, az),
    dive = at(bx, bz);
  const centre = rise.clone().lerp(dive, 0.5),
    span = dive.clone().sub(rise);
  const arc = 1.27 + 0.036 * smooth(26, 23, lift);
  const top = Math.cos(arc),
    skew = 0.21 + 0.006 * lean;
  const arch = new Vector3(span.z, 0, -span.x).setLength(lean).setY(lift);
  const right = arch.clone().cross(span).normalize();
  span.multiplyScalar(0.5 / Math.sin(arc));
  arch.divideScalar(1 - top);
  const steps = 160,
    curve = new Float64Array(steps + 1);
  const p = new Vector3(),
    prev = rise.clone();
  const place = (a: number, out: Vector3) =>
    out
      .copy(centre)
      .addScaledVector(span, Math.sin(a))
      .addScaledVector(arch, (Math.cos(a) - top) * (1 + skew * Math.sin(a) * (Math.cos(a) - top)));
  for (let i = 1; i <= steps; i++) {
    place(arc * ((2 * i) / steps - 1), p);
    curve[i] = curve[i - 1] + p.distanceTo(prev);
    prev.copy(p);
  }
  const length = curve[steps];
  function follow(distance: number, position: Vector3, tangent: Vector3) {
    const d = clamp(distance, 0, length);
    let i = 0,
      j = steps;
    while (j - i > 1) {
      const m = (i + j) >> 1;
      if (curve[m] < d) i = m;
      else j = m;
    }
    const a = arc * ((2 * (i + (d - curve[i]) / (curve[j] - curve[i]))) / steps - 1);
    const c = Math.cos(a),
      s = Math.sin(a);
    const slope = -s + skew * (c - top) * (c * (c - top) - 2 * s * s);
    tangent.copy(span).multiplyScalar(c).addScaledVector(arch, slope).normalize();
    place(a, position).addScaledVector(tangent, distance - d);
  }
  return { rise, dive, length, follow, right };
}

export function sandPaths(seed: number, ground: Land): SandPaths {
  const r = seeded(seed ^ 0x10ec8a),
    events: Dive[] = [];
  let period = 0;
  for (const [i, id] of [0, 1, 2, 5, 0, 3, 4, 1].entries()) {
    const [ax, az, bx, bz] = crossings[id],
      adult = !(i % 2);
    const ends: Crossing = i && r.chance(0.5) ? [bx, bz, ax, az] : [ax, az, bx, bz];
    const lift = adult ? r.range(31, 37) : r.range(23, 30);
    const path = passage(ground, ends, lift, r.range(-11, 11));
    const speed = r.range(13.6, 15.6);
    events.push({ ...path, speed, index: i % 2, start: period });
    period += r.range(32, 44);
  }
  function read(seconds: number): SandEvent {
    const t = seconds % period;
    let i = events.length - 1;
    while (i > 0 && events[i].start > t) i--;
    const path = events[i],
      age = t - path.start - 11;
    const distance = age * path.speed;
    const gape = smooth(-2, 22, distance) * smooth(-2, 26, path.length - distance);
    return { path, distance, age, gape };
  }
  return { read, period, events };
}
