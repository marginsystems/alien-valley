import * as T from 'three';
import { seeded, clamp, lerp, smooth } from '../animal/random.ts';
import type { Point } from '../world/types.ts';

const FIRE = [
  [0, 0, 0, 0],
  [0.1, 0.105, 0.012, 0.008],
  [0.22, 0.27, 0.03, 0.014],
  [0.38, 0.5, 0.075, 0.022],
  [0.54, 0.73, 0.185, 0.036],
  [0.68, 0.89, 0.365, 0.085],
  [0.8, 0.97, 0.59, 0.235],
  [0.9, 1, 0.8, 0.52],
  [1, 1, 0.965, 0.885],
];
export function fire(h: number): number[] {
  h = clamp(h, 0, 1);
  let i = 0;
  while (i < FIRE.length - 2 && h > FIRE[i + 1][0]) i++;
  const a = FIRE[i],
    b = FIRE[i + 1],
    t = (h - a[0]) / (b[0] - a[0]);
  return [1, 2, 3].map((k) => lerp(a[k], b[k], t));
}
export function fireMap(): T.DataTexture {
  const n = 256,
    data = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const c = fire(i / (n - 1));
    for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(c[k] * 255);
    data[i * 4 + 3] = 255;
  }
  const t = new T.DataTexture(data, n, 1);
  t.minFilter = t.magFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}

export function humData(side = 32): Uint8Array<ArrayBuffer> {
  const r = seeded(4711),
    data = new Uint8Array(side ** 3 * 4),
    ease = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  [4, 4, 8, 16].forEach((cells, k) => {
    const grid = Float32Array.from({ length: cells ** 3 }, () => r.next()),
      at = (x: number, y: number, z: number) => grid[(z % cells) * cells * cells + (y % cells) * cells + (x % cells)],
      step = cells / side;
    for (let z = 0, o = k; z < side; z++)
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++, o += 4) {
          const X = x * step,
            Y = y * step,
            Z = z * step,
            i = X | 0,
            j = Y | 0,
            l = Z | 0,
            u = ease(X - i),
            v = ease(Y - j),
            w = ease(Z - l);
          const row = (b: number, c: number) => lerp(at(i, j + b, l + c), at(i + 1, j + b, l + c), u);
          data[o] = Math.round(lerp(lerp(row(0, 0), row(1, 0), v), lerp(row(0, 1), row(1, 1), v), w) * 255);
        }
  });
  return data;
}
export function humMap(side = 32): T.Data3DTexture {
  const t = new T.Data3DTexture(humData(side), side, side, side);
  t.format = T.RGBAFormat;
  t.minFilter = t.magFilter = T.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

export interface Blend {
  plain: number;
  warm: number;
  blurPlain: number;
  blurWarm: number;
  gain: number;
  cold: number;
  drift: number;
  live: 'plain' | 'warm';
}
export function between(a: number, up: boolean): Blend {
  const plain = 1 - smooth(0.26, 0.66, a),
    warm = smooth(0.32, 0.7, a);
  return {
    plain: plain * (1 - 0.5 * smooth(0.08, 0.5, a)),
    warm,
    blurPlain: smooth(0, 0.5, a) ** 1.5,
    blurWarm: (1 - smooth(0.42, 1, a)) ** 1.5,
    gain: 1 + 0.55 * (1 - smooth(0.5, 0.95, a)),
    cold: lerp(0.5, 1, smooth(0.42, 0.95, a)),
    drift: Math.sin(Math.PI * clamp(a, 0, 1)) * 0.018,
    live: a <= 0 ? 'plain' : a >= 1 ? 'warm' : up ? (a < 0.32 ? 'plain' : 'warm') : a > 0.66 ? 'warm' : 'plain',
  };
}

type Sight = Point & { y?: number };
export const CLEAR = 1 / 2400,
  DUST = 0.0205;
export function dustyWay(eye: Sight, at: Sight, { x, z, front }: Point & { front: number }): number {
  const a = eye.x * x + eye.z * z - front,
    b = at.x * x + at.z * z - front,
    far = Math.hypot(eye.x - at.x, (eye.y ?? 0) - (at.y ?? 0), eye.z - at.z);
  return a > 0 && b > 0 ? far : a <= 0 && b <= 0 ? 0 : (far * Math.max(a, b)) / Math.abs(a - b);
}
export const fuller = (tall: number, lines: number): number =>
  clamp((26 - tall) / 26, 0, 1) * 1.5 * Math.max(0.6, lines / 1080);
export const beacon = (tall: number): number => smooth(40, 5, tall);

export const COMMON = `
uniform highp sampler3D uHum;
uniform mat4 uCam;                                   // from the eye's frame to the world
uniform vec4 uStorm;                                 // where a storm comes from (x, z), how far off its edge is, sight lost per metre in it
uniform float uTick;
// Between the points of the noise it goes on a curve, or its little boxes show where it is drawn large.
vec4 hum(vec3 p) { p = p * 32. - .5; vec3 i = floor(p), f = p - i; return texture(uHum, (i + f * f * (3. - 2. * f) + .5) / 32.); }
float inDust(vec3 to) {
  float a = dot(cameraPosition.xz, uStorm.xy) - uStorm.z, b = dot(to.xz, uStorm.xy) - uStorm.z, far = distance(cameraPosition, to);
  if (uStorm.w <= 0. || max(a, b) <= 0.) return 0.;
  return far * (min(a, b) > 0. ? 1. : max(a, b) / max(abs(a - b), 1e-3)) * smoothstep(0., 30., max(a, b));
}
// Dust has a warmth of its own, nearly none. v: where one looks.
float dustGrey(vec3 v) { return .135 + .085 * (hum(v.zxy * .47 + vec3(.010, .004, 0.) * uTick).r - .5) + .045 * (hum(v.yzx * 1.1 - vec3(.021, 0., .012) * uTick).g - .5) + .02 * (hum(v * 1.9 + vec3(0., .03, .02) * uTick).b - .5); }
// cold: a grey, hot: warmth. Both on their way to the eye.
void throughAir(inout float cold, inout float hot, vec3 to) {
  vec3 way = to - cameraPosition; float far = length(way), dust = inDust(to) * uStorm.w, clear_ = exp(-far * ${CLEAR.toFixed(6)});
  cold = mix(.105, cold, clear_ * clear_); hot *= clear_;
  if (dust > 0.) { cold = mix(dustGrey(way / far), cold, exp(-dust)); hot *= exp(-dust * .72); }
}
`;

export const FULL = 'void main() { gl_Position = vec4(position.xy, 0., 1.); }';
