import type { Point3 } from '../world/types.ts';
import type { StormPhase, StormStart, StormSurge } from './types.ts';

export interface StormPlan extends Required<StormStart> {
  x: number;
  z: number;
  speed: number;
  end: number;
}

export interface StormState {
  phase: StormPhase;
  surge: StormSurge | null;
  front: number;
  high: number;
  deep: number;
  thick: number;
  left: number;
}

type Shape = Pick<StormState, 'high' | 'deep'>;

export interface Bolt {
  t: number;
  here: boolean;
  strength: number;
  ahead: number;
  across: number;
  up: number;
}

export const CLEARING = 12;
export const WALL = { high: 295, deep: 200 };
export const DUST = { aloft: 0.062, low: 0.15, layer: 13, veil: 0.0017 };
export const REDDEN = [1, 1.26, 1.7];
export const SWALLOW = [0.06, 0.086, 0.124];
export const VEER = 0.85;
const BREEZE = [1.27, 0, -0.7];

export const clamp = (v: number, a = 0, b = 1): number => (v < a ? a : v > b ? b : v);
export const smooth = (a: number, b: number, v: number): number => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

export function plan({
  from = 0,
  warn = 60,
  hold = 40,
  strength = 1,
  seed,
  lightning = 1,
}: StormStart = {}): StormPlan {
  warn = Math.max(1, +warn || 60);
  hold = Math.max(0, +hold || 0);
  strength = clamp(+strength || 1, 0.2, 1.5);
  const speed = clamp(1800 / warn, 24, 45);
  seed = Math.floor(seed ?? Math.abs(from) * 1000 + warn * 7 + hold) | 0;
  return {
    from,
    x: Math.sin(from),
    z: Math.cos(from),
    warn,
    hold,
    strength,
    speed,
    seed,
    lightning,
    end: warn + hold + CLEARING,
  };
}

export function surgeAt(p: Pick<StormPlan, 'warn' | 'hold'>, t: number): StormSurge | null {
  const front = t - p.warn,
    first = -18,
    spacing = 21.25;
  const index = Math.floor((front - first + 3) / spacing);
  const at = first + index * spacing;
  if (index < 0 || index > 2 || p.warn + at < 3 || at + 18 > p.hold + CLEARING) return null;
  const age = front - at;
  const opening = index ? smooth(1.5, 4, age) * (1 - smooth(7.5, 11, age)) : 0;
  return { index, age, opening };
}

export function stateAt(p: Pick<StormPlan, 'warn' | 'hold' | 'strength' | 'speed' | 'end'>, t: number): StormState {
  const u = clamp((t - p.warn - p.hold) / CLEARING);
  const rise = smooth(0, 3.2, t) * (1 - smooth(0.72, 1, u)),
    grown = 0.9 + 0.1 * smooth(0, Math.min(14, p.warn * 0.4), t);
  return {
    phase: t >= p.end ? 'calm' : t >= p.warn + p.hold ? 'passing' : t >= p.warn ? 'here' : 'coming',
    surge: surgeAt(p, t),
    front: p.speed * (p.warn - t),
    high: WALL.high * (0.72 + 0.28 * p.strength) * grown,
    deep: WALL.deep * (0.55 + 0.45 * grown),
    thick: rise * Math.exp(-7.2 * u) * (0.35 + 0.65 * p.strength),
    left: 1 - u,
  };
}

export function inside(st: Shape, s: number, h: number): number {
  const a = Math.max(st.deep - s, 0) / st.deep,
    b = Math.max(h, 0) / st.high;
  return (1 - Math.hypot(a, b)) * st.deep * 0.95;
}
export const lost = (h: number): number => DUST.aloft + DUST.low * Math.exp(-Math.max(h, 0) / DUST.layer);
export const thin = (s: number, h: number): number => DUST.veil * Math.exp(Math.min(s, 0) / 320 - h / 150);
export const density = (st: Shape, s: number, h: number): number =>
  smooth(-6, 40, inside(st, s, h)) * lost(h) + thin(s, h);

export function columns(st: Shape, s: number, h: number, sun: number[], out = [0, 0]): number[] {
  const N = 24;
  let a = 0,
    b = 0;
  const top = Math.max(0, st.high * 1.02 - h),
    far = Math.min(1600, top / Math.max(0.05, sun[1]));
  for (let i = 0; i < N; i++) {
    const k0 = (i / N) ** 2,
      k1 = ((i + 1) / N) ** 2,
      k = (k0 + k1) / 2;
    a += density(st, s + sun[0] * far * k, h + sun[1] * far * k) * far * (k1 - k0);
    b += density(st, s, h + top * k) * top * (k1 - k0);
  }
  out[0] = a;
  out[1] = b;
  return out;
}

export const glow = (up: number, c: number, deep = up): number =>
  ((1 - Math.exp(-0.55 * up)) / (1 + 0.11 * deep)) * Math.exp(-SWALLOW[c] * deep);
export const depth = (sun: number, up: number, lean = 1): number => Math.max(up, sun * 0.3 * lean);

export const thickAt = (st: Pick<StormState, 'thick'>, s: number): number =>
  smooth(-25, 55, s) * Math.min(1, Math.pow(st.thick, 0.42));

const dice = (n: number) => {
  let k = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  k ^= k >>> 13;
  k = Math.imul(k, 0xc2b2ae35);
  return ((k ^ (k >>> 16)) >>> 0) / 2147483648 - 1;
};
export const drift = (t: number, salt = 0): number => {
  const i = Math.floor(t),
    f = t - i,
    k = f * f * (3 - 2 * f);
  return mix(dice(i + salt * 7919), dice(i + 1 + salt * 7919), k);
};
export const lullAt = (t: number): number =>
  smooth(-0.42, 0.5, 0.62 * Math.sin(t * 0.86 + 1.1) + 0.3 * drift(t * 0.31, 5) + 0.22 * drift(t * 0.9, 6));
export const closed = (lull: number): number => 2.6 * (0.56 / 2.6) ** lull;

export const LASTING = 0.75;
export function flicker(t: number, n: number): number {
  if (t <= 0 || t >= LASTING) return 0;
  let v = 0;
  for (let k = 0; k < 4; k++) {
    const at = k ? k * 0.125 + 0.035 * dice(n * 13 + k) : 0,
      own = k ? 0.28 + 0.42 * (dice(n * 29 + k) * 0.5 + 0.5) : 1,
      u = t - at;
    if (u > 0) v += own * smooth(0, 0.08, u) * Math.exp(-u / 0.13) * 1.55;
  }
  return v * (1 - smooth(LASTING * 0.55, LASTING, t));
}
export function boltsOf(p: Pick<StormPlan, 'warn' | 'hold' | 'seed' | 'lightning'>): Bolt[] {
  const list: Bolt[] = [],
    one = (n: number) => dice(p.seed * 31 + n) * 0.5 + 0.5;
  if (!p.lightning) return list;
  for (let t = p.warn * 0.3 + 4 * one(1), n = 10; t < p.warn + p.hold - 1; n += 5) {
    const here = t > p.warn - 2;
    list.push({
      t,
      here,
      strength: p.lightning * (here ? 0.7 + 1.1 * one(n) : 2.6 + 2.4 * one(n)),
      ahead: here ? (one(n + 1) * 2 - 1) * 60 : 80 + 70 * one(n + 1),
      across: (one(n + 2) * 2 - 1) * (here ? 55 : 420),
      up: here ? 14 + 30 * one(n + 3) : 50 + 120 * one(n + 3),
    });
    t += (here ? 5.5 : 6) + 6 * one(n + 4);
  }
  return list;
}
export const reachOf = (distance: number): number => 15 + 70 * smooth(60, 240, distance);
export const boltAt = (r: number, reach: number): number =>
  ((1 + 34 / reach) * Math.exp(-r / reach)) / (1 + (r / reach) ** 2);

export const gust = (t: number): number => 0.62 * drift(t * 0.43, 1) + 0.38 * drift(t * 1.21, 2);

export function windAt<P extends Point3>(
  p: Pick<StormPlan, 'x' | 'z' | 'strength'> | null,
  st: Pick<StormState, 'left'> | null,
  t: number,
  s: number,
  out: P,
  since = t,
): P {
  const near = p ? smooth(-700, 10, s) ** 1.25 * smooth(0, 0.55, st!.left) * smooth(0, 4, since) : 0;
  const g = gust(t),
    side = drift(t * 0.31, 3),
    force = near * 27 * (0.6 + 0.4 * (p?.strength ?? 1)) * (1 + 0.3 * g),
    calm = (1 - near) * (1 + 0.35 * g);
  const turn = p ? VEER * smooth(-60, 160, s) : 0,
    c = Math.cos(turn),
    d = Math.sin(turn),
    x = p ? -p.x * c - p.z * d : 0,
    z = p ? -p.z * c + p.x * d : 0;
  out.x = BREEZE[0] * calm + (x + z * 0.16 * side) * force;
  out.y = near * 1.6 * drift(t * 0.83, 4);
  out.z = BREEZE[2] * calm + (z - x * 0.16 * side) * force;
  return out;
}

const vec = (a: number[]) => `vec3(${a.map((v) => v.toFixed(4)).join(', ')})`,
  f = (v: number) => v.toFixed(5);
export const FRONT = `
uniform vec4 uWall;
uniform vec2 uFrom;
const vec3 REDDEN = ${vec(REDDEN)}, SWALLOW = ${vec(SWALLOW)};
const float VEIL = ${f(DUST.veil)};
const vec2 VEER = vec2(${f(Math.cos(VEER))}, ${f(Math.sin(VEER))});
float inside(float s, float h) { return (1. - length(vec2(max(uWall.z - s, 0.) / uWall.z, max(h, 0.) / uWall.y))) * uWall.z * .95; }
float thinAt(float s, float h) { return VEIL * exp(min(s, 0.) / 320. - max(h, 0.) / 150.); }
float lost(float h) { return ${f(DUST.aloft)} + ${f(DUST.low)} * exp(-max(h, 0.) / ${f(DUST.layer)}); }
vec3 glow(float up, float deep) { return (1. - exp(-.55 * up)) / (1. + .11 * deep) * exp(-SWALLOW * deep); }
uniform float uLean;
float depth(vec2 dust) { return max(dust.y, dust.x * .30 * uLean); }
`;
