import { Vector3 } from 'three';
import { clamp, seeded, smooth } from './random.ts';
import { CROSSINGS, SPARE } from '../world/crossings.ts';
import type { Land } from './types.ts';

type Crossing = [number, number, number, number];
interface Passage {
  rise: Vector3;
  dive: Vector3;
  length: number;
  follow(distance: number, position: Vector3, tangent: Vector3, age: number): void;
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
export interface Wave {
  index: number;
  age: number;
}
export interface SandPaths {
  during(wave?: Wave | null): SandEvent | null;
  read(seconds: number): SandEvent;
  period: number;
  events: Dive[];
}

const crossings: readonly Crossing[] = CROSSINGS;

function passage(ground: Land, [ax, az, bx, bz]: Crossing, lift: number, lean: number): Passage {
  const at = (x: number, z: number) => new Vector3(x, ground.height(x, z), z);
  const rise = at(ax, az),
    dive = at(bx, bz);
  const centre = rise.clone().lerp(dive, 0.5),
    span = dive.clone().sub(rise);
  const arc = 1.27 + 0.036 * smooth(26, 23, lift);
  const top = Math.cos(arc),
    skew = 0.21 + 0.006 * lean;
  const arch = new Vector3(span.z, 0, -span.x).setLength(lean * 0.22).setY(lift);
  const right = arch.clone().cross(span).normalize();
  span.multiplyScalar(0.5 / Math.sin(arc));
  arch.divideScalar(1 - top);
  const steps = 224,
    curve = new Float64Array(steps + 1);
  const plane = new Float64Array(steps + 1),
    normal = new Float64Array(steps + 1);
  const sine = new Float64Array(steps + 1),
    cosine = new Float64Array(steps + 1);
  const rate = 1.13 * Math.PI;
  let flat = 0;
  const p = new Vector3(),
    prev = rise.clone();
  const place = (a: number, out: Vector3) =>
    out
      .copy(centre)
      .addScaledVector(span, Math.sin(a))
      .addScaledVector(arch, (Math.cos(a) - top) * (1 + skew * Math.sin(a) * (Math.cos(a) - top)));
  for (let i = 1; i <= steps; i++) {
    place(arc * ((2 * i) / steps - 1), p);
    plane[i] = p.distanceToSquared(prev);
    flat += Math.sqrt(plane[i]);
    prev.copy(p);
    const u = (2 * i) / steps - 1;
    const hold = Math.cos((u * Math.PI) / 2) ** 2;
    sine[i] = hold * Math.sin(rate * u);
    cosine[i] = hold * Math.cos(rate * u);
  }
  const length = flat * 1.035;
  let sampled: number | undefined,
    phase = 0,
    amplitude = 0;
  function bend(age: number) {
    sampled = age;
    phase = 0.072 * lean + (age - 3.7) * (0.355 + 0.006 * lean);
    const c = Math.cos(phase),
      s = Math.sin(phase);
    let previous = 0;
    for (let i = 1; i <= steps; i++) {
      const y = sine[i] * c + cosine[i] * s;
      normal[i] = (y - previous) ** 2;
      previous = y;
    }
    let square = (flat * 0.069) ** 2;
    for (let j = 0; j < 5; j++) {
      let derivative = 0;
      for (let i = 1; i <= steps; i++) {
        const ds = Math.sqrt(plane[i] + square * normal[i]);
        curve[i] = curve[i - 1] + ds;
        derivative += normal[i] / (2 * ds);
      }
      if (Math.abs(curve[steps] - length) < 1e-10 || j === 4) break;
      square += (length - curve[steps]) / derivative;
    }
    amplitude = Math.sqrt(square) * (lean < 0 ? -1 : 1);
  }
  function follow(distance: number, position: Vector3, tangent: Vector3, age: number) {
    if (sampled !== age) bend(age);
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
    const u = a / arc,
      wave = rate * u + phase;
    const hold = 0.5 + 0.5 * Math.cos(u * Math.PI),
      offset = amplitude * hold * Math.sin(wave);
    const turn =
      (amplitude / arc) * (hold * rate * Math.cos(wave) - 0.5 * Math.PI * Math.sin(u * Math.PI) * Math.sin(wave));
    tangent.copy(span).multiplyScalar(c).addScaledVector(arch, slope).addScaledVector(right, turn).normalize();
    place(a, position)
      .addScaledVector(right, offset)
      .addScaledVector(tangent, distance - d);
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
    const path = events[i];
    return event(path, t - path.start - 11);
  }

  const [[x, z, u, v], east] = SPARE;
  const west: Crossing = [x, z, x + (u - x) * 0.75, z + (v - z) * 0.75];
  const back: Crossing = [west[2], west[3], west[0], west[1]];
  const storm = [west, east, back].map((ends) => ({
    ...passage(ground, ends, r.range(33, 36), ends === east ? -17 : r.range(-6, 6)),
    index: 2,
    start: 0,
    speed: r.range(16.8, 17.4),
  }));
  function during(wave?: Wave | null) {
    return wave && storm[wave.index] ? event(storm[wave.index], wave.age) : null;
  }
  function event(path: Dive, age: number): SandEvent {
    const distance = age * path.speed;
    const gape = smooth(-2, 22, distance) * smooth(-2, 26, path.length - distance);
    return { path, distance, age, gape };
  }
  return { read, during, period, events };
}
