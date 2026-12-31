// Shader pieces and numbers that the heat view and the see-through animals share. The upper part runs in Node as well.
import * as T from 'three'
import {seeded, clamp, lerp, smooth} from '../animal/random.js'

// ---- the colours of warmth ----
// From nothing to the hottest: deep red, orange, white. As a screen shows them, 0..1.
const FIRE = [[0, 0, 0, 0], [.10, .105, .012, .008], [.22, .27, .030, .014], [.38, .50, .075, .022], [.54, .73, .185, .036], [.68, .89, .365, .085], [.80, .97, .590, .235], [.90, 1, .800, .520], [1, 1, .965, .885]]
export function fire(h) {
  h = clamp(h, 0, 1); let i = 0; while (i < FIRE.length - 2 && h > FIRE[i + 1][0]) i++
  const a = FIRE[i], b = FIRE[i + 1], t = (h - a[0]) / (b[0] - a[0]); return [1, 2, 3].map(k => lerp(a[k], b[k], t))
}
export function fireMap() {
  const n = 256, data = new Uint8Array(n * 4)
  for (let i = 0; i < n; i++) { const c = fire(i / (n - 1)); for (let k = 0; k < 3; k++) data[i * 4 + k] = Math.round(c[k] * 255); data[i * 4 + 3] = 255 }
  const t = new T.DataTexture(data, n, 1); t.minFilter = t.magFilter = T.LinearFilter; t.needsUpdate = true; return t
}

// ---- soft noise that tiles, 32 cells a side: r and g coarse, b finer, a finest ----
export function humData(side = 32) {
  const r = seeded(4711), data = new Uint8Array(side ** 3 * 4), ease = t => t * t * t * (t * (t * 6 - 15) + 10)
  ;[4, 4, 8, 16].forEach((cells, k) => {
    const grid = Float32Array.from({length: cells ** 3}, () => r.next()), at = (x, y, z) => grid[(z % cells) * cells * cells + (y % cells) * cells + x % cells], step = cells / side
    for (let z = 0, o = k; z < side; z++) for (let y = 0; y < side; y++) for (let x = 0; x < side; x++, o += 4) {
      const X = x * step, Y = y * step, Z = z * step, i = X | 0, j = Y | 0, l = Z | 0, u = ease(X - i), v = ease(Y - j), w = ease(Z - l)
      const row = (b, c) => lerp(at(i, j + b, l + c), at(i + 1, j + b, l + c), u)
      data[o] = Math.round(lerp(lerp(row(0, 0), row(1, 0), v), lerp(row(0, 1), row(1, 1), v), w) * 255)
    }
  })
  return data
}
export function humMap(side = 32) {
  const t = new T.Data3DTexture(humData(side), side, side, side); t.format = T.RGBAFormat; t.minFilter = t.magFilter = T.LinearFilter; t.wrapS = t.wrapT = t.wrapR = T.RepeatWrapping; t.needsUpdate = true; return t
}

// ---- the switch from one eye to the other ----
// What a lens and a sensor do in the third of a second between them. `a` runs from 0 to 1 and back. The old picture loses focus and
// light, hot spots come first and out of focus, the cold ground last. `live` says which of the two is drawn anew: never both.
export function between(a, up) {
  const plain = 1 - smooth(.26, .66, a), warm = smooth(.32, .70, a)
  return {
    plain: plain * (1 - .5 * smooth(.08, .5, a)), warm, blurPlain: smooth(0, .5, a) ** 1.5, blurWarm: (1 - smooth(.42, 1, a)) ** 1.5,
    gain: 1 + .55 * (1 - smooth(.5, .95, a)), cold: lerp(.5, 1, smooth(.42, .95, a)), drift: Math.sin(Math.PI * clamp(a, 0, 1)) * .018,
    live: a <= 0 ? 'plain' : a >= 1 ? 'warm' : up ? (a < .32 ? 'plain' : 'warm') : a > .66 ? 'warm' : 'plain'
  }
}

// ---- how far warmth is seen ----
// Metres of sight lost: in calm air next to nothing, in dust half of it every 34 m, where the eye has 5.
export const CLEAR = 1 / 2400, DUST = .0205
// Somebody at `eye` in or before a storm whose edge lies `front` metres along (x, z). Share of the way to `at` that is in the dust, in metres.
export function dustyWay(eye, at, {x, z, front}) {
  const a = eye.x * x + eye.z * z - front, b = at.x * x + at.z * z - front, far = Math.hypot(eye.x - at.x, (eye.y ?? 0) - (at.y ?? 0), eye.z - at.z)
  return a > 0 && b > 0 ? far : a <= 0 && b <= 0 ? 0 : far * Math.max(a, b) / Math.abs(a - b)
}
// An animal further off than the picture can show grows by so many dots all round, so that legs do not fall between them.
// `tall`: its height in dots; `lines`: lines of the picture.
export const fuller = (tall, lines) => clamp((26 - tall) / 26, 0, 1) * 1.5 * Math.max(.6, lines / 1080)
// How strongly it glows beyond its outline: 0 near, 1 where it is a few dots.
export const beacon = tall => smooth(40, 5, tall)

export const COMMON = /* glsl */`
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
`

export const FULL = 'void main() { gl_Position = vec4(position.xy, 0., 1.); }'
