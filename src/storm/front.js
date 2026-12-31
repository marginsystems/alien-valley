// The storm as numbers: where its wall stands, how thick the dust is, how much light gets through, how the wind blows.
// No page, no renderer, no clock of its own: everything follows from a plan and the seconds since it began.
//
// Lengths along the wall's way: `s` metres behind its leading edge (minus is ahead of it), `h` metres above the ground.

export const CLEARING = 12;                          // seconds until the air is clean again
export const WALL = { high: 295, deep: 200 };        // as high as the cliffs; metres until it has its full height
export const DUST = { aloft: .062, low: .15, layer: 13, veil: .0017 }; // light lost per metre: in the wall, more at the ground, and ahead of it
export const REDDEN = [1, 1.26, 1.70];               // dust takes blue before red
export const SWALLOW = [.060, .086, .124];           // what many bounces inside the cloud cost
export const VEER = .85;                             // radians
const BREEZE = [1.27, 0, -.70];                      // the light air of a calm evening

export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const smooth = (a, b, v) => { const k = clamp((v - a) / (b - a)); return k * k * (3 - 2 * k); };
const mix = (a, b, k) => a + (b - a) * k;

export function plan({ from = 0, warn = 60, hold = 40, strength = 1, seed, lightning = 1 } = {}) {
  warn = Math.max(1, +warn || 60); hold = Math.max(0, +hold || 0); strength = clamp(+strength || 1, .2, 1.5);
  const speed = clamp(1800 / warn, 24, 45);
  seed = Math.floor(seed ?? Math.abs(from) * 1000 + warn * 7 + hold) | 0;
  return { from, x: Math.sin(from), z: Math.cos(from), warn, hold, strength, speed, seed, lightning, end: warn + hold + CLEARING };
}

// Everything that depends on time alone.
export function stateAt(p, t) {
  const u = clamp((t - p.warn - p.hold) / CLEARING);
  // It rises behind the ridge, not out of nothing; and it thins so that sight opens at an even pace.
  const rise = smooth(0, 3.2, t) * (1 - smooth(.72, 1, u)), grown = .9 + .1 * smooth(0, Math.min(14, p.warn * .4), t);
  return {
    phase: t >= p.end ? 'calm' : t >= p.warn + p.hold ? 'passing' : t >= p.warn ? 'here' : 'coming',
    front: p.speed * (p.warn - t),                   // metres from the middle of the valley to the leading edge
    high: WALL.high * (.72 + .28 * p.strength) * grown, deep: WALL.deep * (.55 + .45 * grown),
    thick: rise * Math.exp(-7.2 * u) * (.35 + .65 * p.strength),
    left: 1 - u,
  };
}

// Metres inside the smooth body of the wall, minus outside. The lobes are added in the shader.
export function inside(st, s, h) {
  const a = Math.max(st.deep - s, 0) / st.deep, b = Math.max(h, 0) / st.high;
  return (1 - Math.hypot(a, b)) * st.deep * .95;
}
export const lost = h => DUST.aloft + DUST.low * Math.exp(-Math.max(h, 0) / DUST.layer);
export const thin = (s, h) => DUST.veil * Math.exp(Math.min(s, 0) / 320 - h / 150);   // fine dust, far ahead of the wall already
export const density = (st, s, h) => smooth(-6, 40, inside(st, s, h)) * lost(h) + thin(s, h);

// How much dust lies between a point and the sun, and between it and the sky straight above, at full thickness.
// sun: [towards the storm's side, up], the parts of the direction to the sun.
export function columns(st, s, h, sun, out = [0, 0]) {
  const N = 24;
  let a = 0, b = 0;
  const top = Math.max(0, st.high * 1.02 - h), far = Math.min(1600, top / Math.max(.05, sun[1]));
  for (let i = 0; i < N; i++) {                      // finer near the point: the layer at the ground is thin
    const k0 = (i / N) ** 2, k1 = ((i + 1) / N) ** 2, k = (k0 + k1) / 2;
    a += density(st, s + sun[0] * far * k, h + sun[1] * far * k) * far * (k1 - k0);
    b += density(st, s, h + top * k) * top * (k1 - k0);
  }
  out[0] = a; out[1] = b;
  return out;
}

// Light that has bounced about in the cloud: bright gold under a little dust, dull red and then next to nothing under a lot.
// up: dust between here and the open sky. deep: the same, or more where the wall keeps the sun off its face.
export const glow = (up, c, deep = up) => (1 - Math.exp(-.55 * up)) / (1 + .11 * deep) * Math.exp(-SWALLOW[c] * deep);
// lean: a low sun's rays cross more dust, but the light that bounces about in the cloud comes in from everywhere. So their way counts as
// long as in the late morning: sine of the sun's height by then, at most 1.
export const depth = (sun, up, lean = 1) => Math.max(up, sun * .30 * lean);

// How thick the dust is at a place, 0 to 1.
export const thickAt = (st, s) => smooth(-25, 55, s) * Math.min(1, Math.pow(st.thick, .42));

// Smooth chance that depends on time alone, -1 to 1.
const dice = n => { let k = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); k ^= k >>> 13; k = Math.imul(k, 0xc2b2ae35); return ((k ^ k >>> 16) >>> 0) / 2147483648 - 1; };
export const drift = (t, salt = 0) => { const i = Math.floor(t), f = t - i, k = f * f * (3 - 2 * f); return mix(dice(i + salt * 7919), dice(i + 1 + salt * 7919), k); };
// Gusts and lulls in the thick of it, 0 to 1: at 0 one sees about 6 m, at 1 about 20. A lull comes every seven seconds or so.
export const lullAt = t => smooth(-.42, .5, .62 * Math.sin(t * .86 + 1.1) + .30 * drift(t * .31, 5) + .22 * drift(t * .9, 6));
export const closed = lull => 2.6 * (.56 / 2.6) ** lull; // how much thicker than usual the dust is around the eye

// Lightning. It lights the cloud from inside: up within .08 s, then two or three more strokes, dark again after .7 s.
export const LASTING = .75;
export function flicker(t, n) {
  if (t <= 0 || t >= LASTING) return 0;
  let v = 0;
  for (let k = 0; k < 4; k++) {
    const at = k ? k * .125 + .035 * dice(n * 13 + k) : 0, own = k ? .28 + .42 * (dice(n * 29 + k) * .5 + .5) : 1, u = t - at;
    if (u > 0) v += own * smooth(0, .08, u) * Math.exp(-u / .13) * 1.55;
  }
  return v * (1 - smooth(LASTING * .55, LASTING, t));
}
// Those a storm brings by itself: a few deep in the wall while it comes, a few around the eye while it is here.
// t in seconds, ahead: metres from the leading edge into the dust, across: along the wall, up: height, all in metres.
export function boltsOf(p) {
  const list = [], one = n => dice(p.seed * 31 + n) * .5 + .5;
  if (!p.lightning) return list;
  for (let t = p.warn * .30 + 4 * one(1), n = 10; t < p.warn + p.hold - 1; n += 5) {
    const here = t > p.warn - 2;
    list.push({ t, here, strength: p.lightning * (here ? .7 + 1.1 * one(n) : 2.6 + 2.4 * one(n)), ahead: here ? (one(n + 1) * 2 - 1) * 60 : 80 + 70 * one(n + 1), across: (one(n + 2) * 2 - 1) * (here ? 55 : 420), up: here ? 14 + 30 * one(n + 3) : 50 + 120 * one(n + 3) });
    t += (here ? 5.5 : 6) + 6 * one(n + 4);
  }
  return list;
}
// Its light at `r` metres, before it is told which way one looks. A bolt far off lights a whole flank of the wall, one
// close by only the dust around it: what stands in front of it then is dark against it.
export const reachOf = distance => 15 + 70 * smooth(60, 240, distance);
export const boltAt = (r, reach) => (1 + 34 / reach) * Math.exp(-r / reach) / (1 + (r / reach) ** 2);

export const gust = t => .62 * drift(t * .43, 1) + .38 * drift(t * 1.21, 2);

// Wind in the open, m/s. It freshens well before the wall is there: the cold air under it runs ahead.
// t: seconds for the gusts, since: seconds since the storm began.
export function windAt(p, st, t, s, out, since = t) {
  const near = p ? smooth(-700, 10, s) ** 1.25 * smooth(0, .55, st.left) * smooth(0, 4, since) : 0;
  const g = gust(t), side = drift(t * .31, 3), force = near * 27 * (.6 + .4 * (p?.strength ?? 1)) * (1 + .30 * g), calm = (1 - near) * (1 + .35 * g);
  // Behind the edge the wind veers: it blows across the way the wall came.
  const turn = p ? VEER * smooth(-60, 160, s) : 0, c = Math.cos(turn), d = Math.sin(turn), x = p ? -p.x * c - p.z * d : 0, z = p ? -p.z * c + p.x * d : 0;
  out.x = BREEZE[0] * calm + (x + z * .16 * side) * force;
  out.y = near * 1.6 * drift(t * .83, 4);
  out.z = BREEZE[2] * calm + (z - x * .16 * side) * force;
  return out;
}

const vec = a => `vec3(${a.map(v => v.toFixed(4)).join(', ')})`, f = v => v.toFixed(5);
// The same in GLSL. uWall: distance of the leading edge, height, depth, thickness.
export const FRONT = /* glsl */`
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
