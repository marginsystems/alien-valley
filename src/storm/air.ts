import * as THREE from 'three';
import { HEIGHT } from '../world/glsl.ts';
import { surface } from '../world/load.ts';
import type { Quality, World } from '../world/types.ts';
import { BLUE } from './blue.ts';
import { FRONT, type StormPlan, type StormState } from './front.ts';
import type { StormAir, StormRoom } from './types.ts';

const QUALITY = [
  { steps: 34, share: 3, blob: 64, streams: 2 },
  { steps: 56, share: 2, blob: 96, streams: 4 },
  { steps: 96, share: 2, blob: 128, streams: 5 },
];
const FULL = 'void main() { gl_Position = vec4(position.xy, 1., 1.); }';
const VEIL = { back: 1150, ahead: 650, high: 620 };

const BLOBS = `
precision highp float;
uniform float uSlice;
vec3 dice(vec3 p, float n) {
  uvec3 q = uvec3(ivec3(mod(p, n))) * uvec3(1597334673u, 3812015801u, 2798796415u);
  uint k = (q.x ^ q.y ^ q.z ^ uint(n) * 2654435769u) * 1597334673u;
  k ^= k >> 15; k *= 2246822519u; k ^= k >> 13;
  return vec3(uvec3(k, k * 16807u, k * 48271u) >> 8) / 16777216.;
}
float heaps(vec3 p, float n) {
  p *= n; vec3 i = floor(p), f = p - i; float a = 9., b = 9.;
  for (int z = -1; z < 2; z++) for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) {
    vec3 c = vec3(x, y, z), d = c + dice(i + c, n) - f; float r = dot(d, d);
    if (r < a) { b = a; a = r; } else if (r < b) b = r;
  }
  return clamp(1. - a * 1.5, 0., 1.);
}
float soft(vec3 p, float n) {
  p *= n; vec3 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); float v = 0.;
  for (int k = 0; k < 8; k++) { vec3 c = vec3(k & 1, k >> 1 & 1, k >> 2 & 1); v += dice(i + c, n).x * mix(1. - f.x, f.x, c.x) * mix(1. - f.y, f.y, c.y) * mix(1. - f.z, f.z, c.z); }
  return v;
}
void main() {
  vec3 p = vec3(gl_FragCoord.xy, uSlice + .5) / SIZE;
  gl_FragColor = vec4(heaps(p, 3.), heaps(p + .31, 7.), heaps(p + .67, 15.), soft(p, 5.) * .5 + soft(p + .5, 11.) * .3 + soft(p, 23.) * .2);
}`;

const BODY = `
precision highp sampler3D;
${FRONT}
uniform sampler3D uBlobs;
uniform sampler2D uLow, uVeil;
uniform vec3 uSunDirection, uSun, uSky, uGround, uGlow;
uniform float uTime, uGrown, uShelter, uThick, uOpening, uFollow;
uniform vec4 uRoom, uBolts[4], uReach; uniform vec2 uRoomSize; uniform float uFlash;
const vec3 BOLT = vec3(1., .80, .56);
// Where the dust begins on a ray from inside the closed pod: behind its walls and its window.
float begins(vec3 eye, vec3 v) {
  if (uShelter <= 0.) return 0.;
  if (uRoomSize.x <= 0.) return uShelter * 3.4;
  vec2 a = eye.xz - uRoom.xy, e = vec2(a.x * uRoom.w - a.y * uRoom.z, dot(a, uRoom.zw)), w = vec2(v.x * uRoom.w - v.z * uRoom.z, dot(v.xz, uRoom.zw));
  if (abs(e.x) > uRoomSize.x || abs(e.y) > uRoomSize.y) return 0.;
  vec2 t = (sign(w) * uRoomSize - e) / (abs(w) + 1e-4) * sign(w);
  return uShelter * min(min(t.x, t.y), 12.);
}
// Lightning inside the cloud, seen from p looking along v.
vec3 bolts(vec3 p, vec3 v) {
  vec3 sum = vec3(0.);
  for (int k = 0; k < 4; k++) {
    vec3 d = uBolts[k].xyz - p; float r = length(d);
    sum += uBolts[k].w * (1. + 34. / uReach[k]) * exp(-r / uReach[k]) / (1. + r * r / (uReach[k] * uReach[k])) * (.22 + 1.5 * pow(max(dot(d, v) / max(r, 1.), 0.), 3.)) * exp(-r / uReach[k] * vec3(0., .32, .75));   // the further through dust, the redder
  }
  return BOLT * sum;
}
const float REACH = 112.;                            // metres the largest lobes can stand out
// Sky light in the folds has met dust on its way there.
#define SHADE (mix(uSky, vec3(dot(uSky, vec3(.3, .5, .2))) * vec3(1.16, 1., .78), .65))
const vec3 TINT = vec3(.47, .305, .183), POWDER = vec3(.76, .555, .355);   // what dust sends on, after many bounces and after one
float low(vec2 p) { return textureLod(uLow, p / 8192. + .5, 0.).r * .8; }
// Metres that heaps add to the smooth wall here. at: across the wall, height, behind its edge. far: metres to the eye.
// They climb the face and lag behind it, the small ones faster, so the wall seems to roll.
vec4 one, two, three;
float heaped(vec3 at, float far, float size) {
  vec3 q = mat3(.80, .36, -.48, -.60, .48, -.64, 0., .80, .60) * at;
  one = textureLod(uBlobs, q / 1010. + vec3(.0021, -.0052, .0011) * uTime, 0.);
  two = textureLod(uBlobs, q.zxy / 163. + vec3(-.034, .009, .021) * uTime, log2(max(far * size * .59, 1.)));
  float d = 86. * (one.r - .5) + 62. * (one.g - .5) + 34. * (one.b - .5) + 19. * (two.r - .5) + 11. * (two.g - .5) + 5.5 * (two.b - .5);
  // Close by the small heaps have smaller ones on them.
  three = vec4(.5);
  if (far < 900.) {
    float k = 1. - smoothstep(450., 900., far);
    three = mix(three, textureLod(uBlobs, q.yzx / 37. + vec3(.05, -.13, .08) * uTime, log2(max(far * size * 2.6, 1.))), k);
    d += 4.2 * (three.r - .5) + 2.4 * (three.g - .5) + 1.3 * (three.b - .5);
  }
  return uGrown * d * (1. - .45 * smoothstep(uWall.y * .75, uWall.y * 1.15, at.y));
}
float heapedRough(vec3 at) {
  vec3 q = mat3(.80, .36, -.48, -.60, .48, -.64, 0., .80, .60) * at;
  vec3 a = textureLod(uBlobs, q / 1010. + vec3(.0021, -.0052, .0011) * uTime, 0.).rgb;
  return uGrown * (86. * (a.r - .5) + 62. * (a.g - .5) + 34. * (a.b - .5)) * (1. - .45 * smoothstep(uWall.y * .75, uWall.y * 1.15, at.y));
}
vec2 veil(float s, float h) { return textureLod(uVeil, vec2((s + ${VEIL.back}.) / ${VEIL.back + VEIL.ahead}., sqrt(clamp(h / ${VEIL.high}., 0., 1.))), 0.).rg * uWall.w; }
float lobe(float c, float g) { return (1. - g * g) * .0795775 / pow(max(1. + g * g - 2. * g * c, 1e-4), 1.5); }
`;

const TABLE = `
precision highp float;
${FRONT}
uniform vec2 uToSun;                                 // towards the storm's side, up
float thick(float s, float h) { return smoothstep(-6., 40., inside(s, h)) * lost(h) + thinAt(s, h); }
void main() {
  vec2 at = gl_FragCoord.xy / vec2(144., 48.);
  float s = at.x * ${VEIL.back + VEIL.ahead}. - ${VEIL.back}., h = at.y * at.y * ${VEIL.high}., top = max(0., uWall.y * 1.02 - h), far = min(1600., top / max(.05, uToSun.y)), a = 0., b = 0.;
  for (float i = 0.; i < 32.; i++) {
    float k0 = i / 32., k1 = (i + 1.) / 32.; k0 *= k0; k1 *= k1; float k = (k0 + k1) * .5;
    a += thick(s + uToSun.x * far * k, h + uToSun.y * far * k) * far * (k1 - k0);
    b += thick(s, h + top * k) * top * (k1 - k0);
  }
  gl_FragColor = vec4(a, b, 0., 1.);
}`;

const RAY = `
uniform highp sampler2D uDepth;
uniform vec3 uEye, uRight, uUp, uAhead;
uniform vec2 uNearFar, uFull;
float metres(float z) { return uNearFar.x * uNearFar.y / (uNearFar.y - z * (uNearFar.y - uNearFar.x)); }  // along the view axis
`;

const MARCH = `
precision highp float;
${RAY}${BODY}
uniform sampler2D uBlue;
uniform float uTurn, uSize, uShare;
// Metres of a layer that thins or thickens along the ray, counted at its first density.
float along(float slope, float far) { return abs(slope * far) < 1e-3 ? far : (exp(clamp(slope * far, -40., 8.)) - 1.) / slope; }
void main() {
  // Every small pixel looks through one of the full ones, a different corner by turns.
  ivec2 at = ivec2(gl_FragCoord.xy), corner = ivec2(at.y & 1, at.x & 1);
  vec2 whole = min(vec2(at) * uShare + vec2(corner), uFull - 1.);
  float z = texelFetch(uDepth, ivec2(whole), 0).r;
  vec2 ndc = (whole + .5) / uFull * 2. - 1.;
  vec3 v = uAhead + ndc.x * uRight + ndc.y * uUp;
  float len = length(v), end = z < 1. ? metres(z) * len : 9000.; v /= len;
  float grain = fract(texelFetch(uBlue, at & 63, 0).r + uTurn);
  vec2 side = vec2(uFrom.y, -uFrom.x);
  float toWall = dot(v.xz, uFrom), begin = dot(uEye.xz, uFrom) - uWall.x, floorAt = low(uEye.xz), sunny = dot(v, uSunDirection);
  if (v.y > 0.) end = min(end, max(0., uWall.y * 1.4 + 430. - uEye.y) / v.y);
  end = min(end, 9000.);

  vec3 shine = vec3(0.), left = vec3(1.); float t = begins(uEye, v), clear = 1.;
  // Fine dust runs ahead of the wall. Up to the wall it has a formula.
  vec3 fine = uSun * (.55 * lobe(sunny, .62) + .035) * POWDER, dim = SHADE * TINT * 1.1;
  // A ray that hardly comes nearer to the wall is walked from the eye on, one that heads for it from where its lobes can be. In between
  // they go over into each other by angle: two neighbours that are reckoned differently would show as an edge in the sky.
  float reach = REACH * uGrown + 6., enter = begin > -reach || toWall < 1e-4 ? 0. : (-reach - begin) / toWall * smoothstep(.02, .45, toWall);
  float slope = toWall / 320. - v.y / 150.;
  {
    float upTo = min(enter, end), sum = VEIL * exp(min(begin, 0.) / 320. - max(uEye.y - floorAt, 0.) / 150.) * along(slope, upTo) * uWall.w;
    float gone = 1. - exp(-sum);
    shine += (fine * exp(-veil(begin * .5, 0.).x * REDDEN * .5) + dim) * gone; clear *= 1. - gone;
    t = max(t, enter);
  }
  // From outside the folds of the wall are dark; one who stands in it sees by the light that has found its way in.
  float entered = -1., inner = smoothstep(-80., 90., begin); vec3 last = vec3(0.);
  float soften = min(uWall.w * 2., 1.);
  for (int i = 0; i < STEPS; i++) {
    if (t >= end || clear < .006) break;
    vec3 p = uEye + v * t;
    float s = dot(p.xz, uFrom) - uWall.x, ground = low(p.xz), h = max(p.y - ground, 0.), d = inside(s, h), pixel = t * uSize;
    float thin = thinAt(s, h) * uWall.w, step;
    if (d < -reach) step = max(-d - reach * .9, toWall > 1e-4 ? (-reach - s) / toWall : 1e5);
    // Folds that go too deep for the steps there are: dark dust, not the sky behind.
    else if (i > STEPS - 3 && entered >= 0. && uWall.w > .4 && h < uWall.y * .7) { shine += clear * last * .85; clear = 0.; break; }
    else {
      vec3 q = vec3(dot(p.xz, side), h, s);
      d += heaped(q, t, uSize);
      if (d <= 0.) step = max(-d * .62, (pixel * 1.2 + .4) * (1. + float(i) * .07));   // a ray that only grazes gets away
      else {
        float most = lost(h) * uWall.w, close = mix(uThick, 1., smoothstep(30., 150., t));
        float gap = uOpening * (1. - smoothstep(106., 211., t)) * (1. - smoothstep(42., 85., h));
        close = mix(close, .048, gap);
        close *= 1. - uFollow * .79 * (1. - smoothstep(8., 18., t));
        // Short steps at the skin of the wall, where all of its shape is, longer ones behind it.
        if (entered < 0.) entered = t;
        step = min(.13 * t + .4, max(max(5. + .008 * t, .38 / most), pixel));
        step = min(step, max(1.1 + pixel * .8, (t - entered) * .42 + 1.1));
        step = mix(step, max(step, min(1.5 + .19 * t, 14.)), gap);
        if (t == entered) t += step * grain * .9;
        step = clamp(step, 0., max(0., end - t));
        if (step <= 0.) break;
        // Gusts: long sheets close to the eye, patches further off.
        float sheet = 1.;
        if (t < 260.) {
          vec4 n = textureLod(uBlobs, vec3(q.x / 21., q.y / 13., q.z / 86.) + vec3(.03, .05, .02) * uTime, t * .012);
          sheet = mix(mix(.22, 1.9, smoothstep(.25, .75, n.a * .7 + n.g * .3)), 1., t / 260.);
        }
        float body = smoothstep(0., mix(6., 16., smoothstep(uWall.y * .5, uWall.y * 1.1, h)), d), dust = most * close * body * sheet * mix(.62, 1.25, one.a * .5 + two.a * .5) + thin;
        // Dust that clears lets one see far: longer steps then, or the last ones end before the golden haze does.
        step = min(max(step, min((end - t) / float(STEPS - i), .30 * (1. - uWall.w) / max(dust, 1e-5))), end - t);
        // Sun: what the heaps next to it take, then what the wall as a whole takes.
        vec3 a = p + uSunDirection * 11., b = p + uSunDirection * 42.;
        float sa = dot(a.xz, uFrom) - uWall.x, sb = dot(b.xz, uFrom) - uWall.x, ha = max(a.y - ground, 0.), hb = max(b.y - ground, 0.);
        float shut = smoothstep(-2., 12., inside(sa, ha) + heapedRough(vec3(dot(a.xz, side), ha, sa)) + (two.r - .5) * 9.) * 22. + smoothstep(-6., 30., inside(sb, hb) + heapedRough(vec3(dot(b.xz, side), hb, sb))) * 48.;
        vec2 far = veil(sb, hb), here = veil(s, h);
        float sunk = shut * most + far.x;
        // Heaps are bright, the folds between them dark: light finds its way out of a fold only after many bounces.
        float fold = mix(.30, 1.22, smoothstep(.22, .78, one.r * .14 + one.g * .27 + one.b * .24 + two.r * .17 + two.g * .11 + three.r * .07)) * mix(.62, 1., smoothstep(0., 70., h)), near = exp(-d * most * .55);
        vec3 lit = uSun * (.52 * (lobe(sunny, .70) * .62 + lobe(sunny, -.22) * .38) * POWDER * exp(-sunk * REDDEN) + .16 * TINT * exp(-(shut * most + far.x * uLean) * REDDEN * .36) * fold);
        lit += SHADE * TINT * (.58 * exp(-here.y * .34) + .36 * near) * fold + uGround * TINT * .5 * near * exp(-h / 70.);
        if (uFlash > 0.) lit += bolts(p, v) * mix(.75, 1.15, two.a) * mix(fold * fold, 1., inner);
        lit += uGlow * glow(here.y, depth(here)) * mix(.34 * fold, 1., inner) * mix(.84, 1.16, v.y * .5 + .5) * mix(1.30, .78, clamp(sheet * .5, 0., 1.)) * mix(.62, 1.38, smoothstep(.3, .7, two.a));
        float gone = 1. - exp(-dust * step);
        shine += clear * lit * gone; clear *= 1. - gone; last = lit;
        t += step;
        continue;
      }
    }
    step = min(step, end - t);
    // The wind tears dust off the ground just ahead of the wall.
    float skirt = smoothstep(-210., -20., s) * exp(-h / 9.) * .022 * uWall.w;
    if (h < 40. && s > -230.) step = min(step, s > -reach ? 11. + .02 * t : 26. + .06 * t);
    else if (h < 40. && toWall > 1e-4 && s < -230.) step = min(step, (-229. - s) / toWall);
    float gone = 1. - exp(-(s < 0. ? thin * along(slope, step) + skirt * step : (thin + skirt) * step)), free = exp(-max(s, 0.) / 26.);
    vec2 there = veil(s, h);
    shine += clear * (fine * free * exp(-there.x * REDDEN * .5) + dim * mix(.45, 1., free) + uGlow * TINT * glow(there.y, depth(there)) * mix(.5, 1.6, inner)) * gone; clear *= 1. - gone;
    t += step;
  }
  // Out of steps in the open: the thin rest has its formula again.
  if (t < end && clear > .006) {
    vec3 p = uEye + v * t; float s = dot(p.xz, uFrom) - uWall.x;
    if (s < 0.) { float gone = 1. - exp(-thinAt(s, max(p.y - low(p.xz), 0.)) * uWall.w * along(slope, end - t)); shine += clear * (fine * exp(-veil(s, 0.).x * REDDEN * .5) + dim) * gone; clear *= 1. - gone; }
  }
  gl_FragColor = vec4(shine, clear);
}`;

const SCOUR = `
precision highp sampler3D;
uniform sampler3D uBlobs;
void main() {
  vec2 p = gl_FragCoord.xy / SIZE;
  vec4 a = textureLod(uBlobs, vec3(p, .11), 0.);
  vec4 b = textureLod(uBlobs, vec3(p * 2., .71), 0.);
  vec2 curl = vec2(a.g, a.a) - .5;
  vec2 q = p + curl * vec2(.009, .075) + (b.ag - .5) * vec2(.004, .022);
  vec4 swale = textureLod(uBlobs, vec3(q, .48), 0.);
  vec4 row = textureLod(uBlobs, vec3(q * vec2(2., 4.), .34), 0.);
  vec4 line = textureLod(uBlobs, vec3(q * vec2(4., 12.), .86), 0.);
  float loose = smoothstep(.34, .71, .48 * swale.a + .32 * a.r + .20 * b.a);
  float fine = smoothstep(.37, .70, .56 * row.a + .28 * line.a + .16 * row.g);
  float lift = smoothstep(.34, .79, .59 * swale.g + .27 * a.a + .14 * row.r);
  gl_FragColor = vec4(loose, fine, lift, b.a);
}`;

const LAY = `
precision highp float;
${RAY}${BODY}${HEIGHT}
uniform sampler2D uScene, uAirMap, uBlue, uScour;
uniform float uSize;
uniform float uTurn, uShare, uStream, uSheets, uDisc;
uniform vec3 uLitNow; uniform float uRun;
uniform vec2 uAirSize;
uniform vec3 uGone;                                  // metres the wind has carried sand so far
#include <common>
#ifdef TONE_MAPPING
vec3 tone(vec3 c) { return toneMapping(c); }
#else
vec3 tone(vec3 c) { return min(c, 1.); }
#endif
void main() {
  vec2 at = gl_FragCoord.xy; ivec2 pixel = ivec2(at);
  float z = texelFetch(uDepth, pixel, 0).r;
  vec2 ndc = at / uFull * 2. - 1.;
  vec3 v = uAhead + ndc.x * uRight + ndc.y * uUp; float len = length(v), here = metres(z), far = z < 1. ? here * len : 9000.; v /= len;
  vec3 c = sRGBTransferEOTF(vec4(texelFetch(uScene, pixel, 0).rgb, 1.)).rgb;

  // The four small pixels around, those that looked just as far first.
  vec2 q = (at - .5 - (uShare - 1.) * .5) / uShare, f = fract(q); ivec2 base = ivec2(floor(q));
  vec4 air = vec4(0.); float sum = 0.;
  for (int k = 0; k < 4; k++) {
    ivec2 o = ivec2(k & 1, k >> 1), i = clamp(base + o, ivec2(0), ivec2(uAirSize) - 1);
    float d = metres(texelFetch(uDepth, ivec2(min(vec2(i) * uShare + vec2(i.y & 1, i.x & 1), uFull - 1.)), 0).r);
    float w = (o.x == 1 ? f.x : 1. - f.x) * (o.y == 1 ? f.y : 1. - f.y) + .02;
    w /= .02 + abs(d - here) / min(d, here);
    air += texelFetch(uAirMap, i, 0) * w; sum += w;
  }
  air /= sum;

  float grain = texelFetch(uBlue, (pixel + ivec2(19, 7)) & 63, 0).r;
  if (uStream > 0. && z < 1. && far < 160.) {
    vec3 p = uEye + v * far;
    float glass = begins(uEye, v);
    float over = max(0., p.y - landHeight(p.xz));
    float steep = max(-v.y, .085), span = min(max(far - glass, 0.), 2.7 / max(.17, steep));
    vec2 way = -uFrom, side = vec2(uFrom.y, -uFrom.x);
    float carried = dot(uGone.xz, way), wide = max(far * uSize / uShare, .0001);
    float lod = log2(max(1., wide * SCALE)), thickness = 0.;
    for (int k = 0; k < STREAMS; k++) {
      float u = (float(k) + .5) / float(STREAMS), d = u * u * span;
      float h = over + d * steep, ds = 2. * u * span / float(STREAMS);
      vec2 g = p.xz - v.xz * d;
      vec2 w = vec2(dot(g, way), dot(g, side));
      vec4 eddy = textureLod(uScour, vec2((w.x - .62 * carried) / 172., w.y / 81.), lod);
      vec2 drift = vec2(w.x - carried, w.y + (eddy.a - .5) * 1.4 + .28 * h);
      vec4 lines = textureLod(uScour, drift / vec2(93., 29.), lod);
      float ribbon = lines.g * (.08 + .92 * lines.r);
      float lift = eddy.b * (.32 + .68 * eddy.r);
      float stream = 1.48 * ribbon * exp(-h / .31);
      float plume = (.45 * lift * (.24 + .76 * lines.g) + .051 * lines.b) * exp(-h / (.57 + 1.26 * lift));
      thickness += (stream + plume) * ds;
    }
    float skin = .65 * (1. - exp(-2.28 * thickness * uStream));
    skin *= smoothstep(glass, glass + .65, far) * (1. - smoothstep(93., 160., far));
    vec2 shade = veil(dot(p.xz, uFrom) - uWall.x, 1.);
    vec3 lit = (uSun * exp(-shade.x * REDDEN) * (.30 * max(uSunDirection.y, 0.) + .5 * lobe(dot(v, uSunDirection), .55)) + uSky * exp(-shade.y * .35) + uGlow * glow(shade.y, depth(shade))) * vec3(.46, .30, .185);
    c = mix(c, tone(lit), skin);
  }

  // Thin curtains of sand between the eye and the first metres of dust, fast enough to be streaks.
  if (uSheets > 0.) {
    // They run across the way the wall came, as the wind does behind its edge.
    vec2 way = -vec2(uFrom.x * VEER.x + uFrom.y * VEER.y, uFrom.y * VEER.x - uFrom.x * VEER.y), side = vec2(way.y, -way.x);
    float glass = begins(uEye, v), gone = uRun, along = 1. - smoothstep(.70, .97, abs(dot(v.xz, way)));   // seen end on they are no streaks
    for (int k = 0; k < 4; k++) {
      float n_ = float(k), r = glass + .5 + n_ * (.9 + .55 * n_);
      if (r > far) break;
      vec3 p = uEye + v * r; float run = dot(p.xz, way) - gone * (1. + .07 * n_), off = dot(p.xz, side);
      // The nearest fill the whole view at once: long along the wind, so they swell and fade over many pictures instead of flickering.
      float slow = max(0., 2.6 - n_ * .75);
      vec2 wave = textureLod(uBlobs, vec3(run / 23., p.y / 19., .2 * n_ + uTime * .02), 1. + slow).ag - .5; float h = p.y + wave.x * .8 + wave.y * .3;
      float field = textureLod(uBlobs, vec3(run / 140., h / 9., off / 19. + n_ * .21), slow).a, broad = textureLod(uBlobs, vec3(run / 100., h / 4.1, off / 7.6 + n_ * .37), slow + .3).a, thread = textureLod(uBlobs, vec3(run / 62., h / 1.9, off / 5.3 + n_ * .53), slow + .8).a;
      float line = smoothstep(.34, .62, field) * (smoothstep(.44, .78, broad) * .75 + smoothstep(.50, .80, thread) * .65) * along * smoothstep(0., .5, far - r);
      float dense = line * mix(.34, .28, n_ / 3.) * uSheets;
      // Some shine, some are darker than the gloom behind them.
      air.rgb = mix(air.rgb, uLitNow * mix(.40, 1.85, smoothstep(.36, .64, wave.y + .5)), dense); air.a *= 1. - dense;
    }
  }

  float a = air.a;
  // What is seen through dust loses its blue first.
  vec3 through = pow(vec3(max(a, 1e-5)), mix(vec3(1.), REDDEN, .55));
  c = c * through;
  vec3 shine = air.rgb;
  if (z >= 1.) { // the sun's disc stays a disc until the dust has taken it
    float off = acos(clamp(dot(v, uSunDirection), -1., 1.));
    shine += uDisc * uSun * through * through * (1. - smoothstep(.0044, .0066, off)) * smoothstep(1., .8, a);
  }
  c += tone(shine);
  gl_FragColor = sRGBTransferOETF(vec4(c, 1.));
  gl_FragColor.rgb += (grain - .5) / 255. * smoothstep(1., .98, a);
}`;

const heaps = new WeakMap<THREE.WebGLRenderer, THREE.ShaderMaterial>();
export function askHeaps(renderer: THREE.WebGLRenderer, quality: Quality): THREE.ShaderMaterial {
  const S = QUALITY[quality].blob;
  const heap = new THREE.ShaderMaterial({
    name: 'storm heaps',
    uniforms: { uSlice: { value: 0 } },
    vertexShader: FULL,
    fragmentShader: BLOBS,
    defines: { SIZE: `${S}.` },
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
  });
  const sheet = new THREE.Mesh(
      new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3)),
      heap,
    ),
    small = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }),
    t = renderer.getRenderTarget();
  renderer.setRenderTarget(small);
  renderer.compile(sheet, new THREE.OrthographicCamera());
  renderer.setRenderTarget(t);
  small.dispose();
  heaps.set(renderer, heap);
  return heap;
}

export interface AirOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  world: World;
  quality: Quality;
}

export interface AirView {
  plan: StormPlan;
  state: StormState;
  time: number;
  sun: number[];
  shelter: number;
  room: StormRoom | null;
  stream: number;
  sheets: number;
  lit: THREE.Color;
  gone: THREE.Vector3;
  run: number;
  thick: number;
  steps: number;
}

export type AirUniforms = {
  uWall: THREE.IUniform<THREE.Vector4>;
  uFrom: THREE.IUniform<THREE.Vector2>;
  uToSun: THREE.IUniform<THREE.Vector2>;
  uTime: THREE.IUniform<number>;
  uGrown: THREE.IUniform<number>;
  uBlobs: THREE.IUniform<THREE.Texture>;
  uScour: THREE.IUniform<THREE.Texture>;
  uLow: THREE.IUniform<THREE.DataTexture>;
  uVeil: THREE.IUniform<THREE.Texture>;
  uBlue: THREE.IUniform<THREE.DataTexture>;
  uSunDirection: THREE.IUniform<THREE.Vector3>;
  uLean: THREE.IUniform<number>;
  uSun: THREE.IUniform<THREE.Color>;
  uSky: THREE.IUniform<THREE.Color>;
  uGround: THREE.IUniform<THREE.Color>;
  uGlow: THREE.IUniform<THREE.Color>;
  uDepth: THREE.IUniform<THREE.DepthTexture | null>;
  uScene: THREE.IUniform<THREE.Texture | null>;
  uAirMap: THREE.IUniform<THREE.Texture>;
  uAirSize: THREE.IUniform<THREE.Vector2>;
  uEye: THREE.IUniform<THREE.Vector3>;
  uRight: THREE.IUniform<THREE.Vector3>;
  uUp: THREE.IUniform<THREE.Vector3>;
  uAhead: THREE.IUniform<THREE.Vector3>;
  uNearFar: THREE.IUniform<THREE.Vector2>;
  uFull: THREE.IUniform<THREE.Vector2>;
  uTurn: THREE.IUniform<number>;
  uShelter: THREE.IUniform<number>;
  uSize: THREE.IUniform<number>;
  uShare: THREE.IUniform<number>;
  uStream: THREE.IUniform<number>;
  uSheets: THREE.IUniform<number>;
  uRun: THREE.IUniform<number>;
  uThick: THREE.IUniform<number>;
  uOpening: THREE.IUniform<number>;
  uFollow: THREE.IUniform<number>;
  uRoom: THREE.IUniform<THREE.Vector4>;
  uRoomSize: THREE.IUniform<THREE.Vector2>;
  uFlash: THREE.IUniform<number>;
  uReach: THREE.IUniform<THREE.Vector4>;
  uBolts: THREE.IUniform<THREE.Vector4[]>;
  uLitNow: THREE.IUniform<THREE.Color>;
  uDisc: THREE.IUniform<number>;
  uGone: THREE.IUniform<THREE.Vector3>;
  uHeightNear: THREE.IUniform<THREE.DataTexture>;
  uHeightFar: THREE.IUniform<THREE.DataArrayTexture>;
  uRelief: THREE.IUniform<THREE.DataTexture>;
  uReliefAt: THREE.IUniform<number>;
  uPieces: THREE.IUniform<THREE.DataTexture>;
};

export interface Air extends StormAir {
  uniforms: AirUniforms;
  turned(): void;
  set(view: AirView): void;
  warm(mesh: THREE.Mesh, camera: THREE.Camera): Promise<void>;
  rest(): void;
  dispose(): void;
}

interface SceneHooks {
  onBeforeRender(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.PerspectiveCamera,
    target: THREE.WebGLRenderTarget | null,
  ): void;
  onAfterRender(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void;
}

type Picture = THREE.WebGLRenderTarget & { isXRRenderTarget?: boolean };

export function createAir({ renderer, scene, world, quality }: AirOptions): Air {
  const look = QUALITY[quality],
    gl = renderer.getContext();
  const quad = new THREE.Mesh(
    new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
    ),
  );
  quad.frustumCulled = false;
  const flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    light = world.light;

  const D = world.ground.grids[3],
    L = 256,
    k = D.n / L,
    hills = new Float32Array(L * L);
  for (let j = 0; j < L; j++)
    for (let i = 0; i < L; i++) {
      let v = 0;
      for (let b = 0; b < k; b++) for (let a = 0; a < k; a++) v += D.data[(j * k + b) * D.n + i * k + a];
      hills[j * L + i] = v / (k * k);
    }
  const half = new Uint16Array(L * L);
  for (let j = 0; j < L; j++)
    for (let i = 0; i < L; i++) {
      let v = 0,
        n = 0;
      for (let b = -2; b < 3; b++)
        for (let a = -2; a < 3; a++) {
          const w = (3 - Math.abs(a)) * (3 - Math.abs(b));
          v += w * hills[Math.min(L - 1, Math.max(0, j + b)) * L + Math.min(L - 1, Math.max(0, i + a))];
          n += w;
        }
      half[j * L + i] = THREE.DataUtils.toHalfFloat(v / n);
    }
  const hillsMap = surface(new THREE.DataTexture(half, L, L, THREE.RedFormat, THREE.HalfFloatType), { mips: false });
  const low = (x: number, z: number) => {
    const at = (v: number) => Math.min(L - 1.001, Math.max(0, (v / 8192 + 0.5) * L - 0.5)),
      fx = at(x),
      fz = at(z),
      i = fx | 0,
      j = fz | 0,
      u = fx - i,
      w = fz - j,
      h = (a: number, b: number) => THREE.DataUtils.fromHalfFloat(half[(j + b) * L + i + a]);
    return 0.8 * ((h(0, 0) * (1 - u) + h(1, 0) * u) * (1 - w) + (h(0, 1) * (1 - u) + h(1, 1) * u) * w);
  };

  const blue = new THREE.DataTexture(
    Uint8Array.from(atob(BLUE), (c) => c.charCodeAt(0)),
    64,
    64,
    THREE.RedFormat,
  );
  blue.minFilter = blue.magFilter = THREE.NearestFilter;
  blue.needsUpdate = true;
  const S = look.blob,
    blobs = new THREE.WebGL3DRenderTarget(S, S, S, {
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
      generateMipmaps: false,
    });
  blobs.texture.wrapS = blobs.texture.wrapT = blobs.texture.wrapR = THREE.RepeatWrapping;
  const side = quality ? 512 : 256;
  const scour = new THREE.WebGLRenderTarget(side, side, {
    depthBuffer: false,
    wrapS: THREE.RepeatWrapping,
    wrapT: THREE.RepeatWrapping,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: true,
  });
  const table = new THREE.WebGLRenderTarget(144, 48, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: false,
  });
  const dust = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.HalfFloatType,
    depthBuffer: false,
    generateMipmaps: false,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  });

  const uniforms: AirUniforms = {
    uWall: { value: new THREE.Vector4(1e5, 1, 1, 0) },
    uFrom: { value: new THREE.Vector2(0, 1) },
    uToSun: { value: new THREE.Vector2() },
    uTime: { value: 0 },
    uGrown: { value: 1 },
    uBlobs: { value: blobs.texture },
    uScour: { value: scour.texture },
    uLow: { value: hillsMap },
    uVeil: { value: table.texture },
    uBlue: { value: blue },
    uSunDirection: { value: light.sunDirection.value.clone() },
    uLean: { value: 1 },
    uSun: { value: world.weather.full.sun.clone() },
    uSky: { value: world.weather.full.sky.clone() },
    uGround: { value: world.weather.full.ground.clone() },
    uGlow: { value: new THREE.Color() },
    uDepth: { value: null },
    uScene: { value: null },
    uAirMap: { value: dust.texture },
    uAirSize: { value: new THREE.Vector2() },
    uEye: { value: new THREE.Vector3() },
    uRight: { value: new THREE.Vector3() },
    uUp: { value: new THREE.Vector3() },
    uAhead: { value: new THREE.Vector3() },
    uNearFar: { value: new THREE.Vector2() },
    uFull: { value: new THREE.Vector2() },
    uTurn: { value: 0 },
    uShelter: { value: 0 },
    uSize: { value: 1 },
    uShare: { value: look.share },
    uStream: { value: 0 },
    uSheets: { value: 0 },
    uRun: { value: 0 },
    uThick: { value: 1 },
    uOpening: { value: 0 },
    uFollow: { value: 0 },
    uRoom: { value: new THREE.Vector4(0, 0, 0, 1) },
    uRoomSize: { value: new THREE.Vector2() },
    uFlash: { value: 0 },
    uReach: { value: new THREE.Vector4(85, 85, 85, 85) },
    uBolts: { value: Array.from({ length: 4 }, () => new THREE.Vector4()) },
    uLitNow: { value: new THREE.Color() },
    uDisc: { value: 10 },
    uGone: { value: new THREE.Vector3() },
    uHeightNear: world.uniforms.uHeightNear,
    uHeightFar: world.uniforms.uHeightFar,
    uRelief: world.uniforms.uRelief,
    uReliefAt: world.uniforms.uReliefAt,
    uPieces: world.uniforms.uPieces,
  };
  const make = (
    name: string,
    fragmentShader: string,
    defines: Record<string, number | string> = {},
    toneMapped = false,
  ) =>
    new THREE.ShaderMaterial({
      name: `storm ${name}`,
      uniforms,
      vertexShader: FULL,
      fragmentShader,
      defines,
      toneMapped,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NoBlending,
    });
  const heap = heaps.get(renderer) ?? askHeaps(renderer, quality);
  heaps.delete(renderer);
  const tabled = make('table', TABLE),
    march = make('march', MARCH, { STEPS: look.steps });
  const bake = make('scour', SCOUR, { SIZE: side + '.' });
  const lay = make('lay', LAY, { STREAMS: look.streams, SCALE: (side / 29).toFixed(2) }, true);
  const all = [heap, tabled, march, lay];

  function pass(material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget | null, layer?: number) {
    const tidy = renderer.autoClear,
      reset = renderer.info.autoReset;
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    quad.material = material;
    renderer.setRenderTarget(target, layer);
    renderer.render(quad, flat);
    renderer.autoClear = tidy;
    renderer.info.autoReset = reset;
  }
  const held = renderer.getRenderTarget();
  for (let i = 0; i < S; i++) {
    heap.uniforms.uSlice.value = i;
    if (i === S - 1) blobs.texture.generateMipmaps = true;
    pass(heap, blobs, i);
  }
  heap.dispose();
  pass(bake, scour);
  bake.dispose();

  let picture: Picture | null = null,
    mine = false,
    on = false,
    high = 0;
  const size = new THREE.Vector2(),
    before = (scene as unknown as SceneHooks).onBeforeRender,
    after = (scene as unknown as SceneHooks).onAfterRender,
    helpers: THREE.Object3D[] = [];
  renderer.setRenderTarget(null);
  const smooth = Math.min(4, gl.getParameter(gl.SAMPLES) as number);
  renderer.setRenderTarget(held);

  function fit() {
    renderer.getDrawingBufferSize(size);
    if (picture && picture.width === size.x && picture.height === size.y) return;
    if (picture) {
      picture.depthTexture!.dispose();
      picture.dispose();
    }
    picture = new THREE.WebGLRenderTarget(size.x, size.y, {
      samples: smooth,
      colorSpace: renderer.outputColorSpace as THREE.ColorSpace,
      generateMipmaps: false,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      depthTexture: new THREE.DepthTexture(size.x, size.y, THREE.UnsignedIntType),
    });
    picture.isXRRenderTarget = true;
    picture.texture.internalFormat = 'RGBA8';
    uniforms.uScene.value = picture.texture;
    uniforms.uDepth.value = picture.depthTexture;
    const w = Math.ceil(size.x / look.share),
      h = Math.ceil(size.y / look.share);
    dust.setSize(w, h);
    uniforms.uAirSize.value.set(w, h);
    uniforms.uFull.value.copy(size);
  }
  (scene as unknown as SceneHooks).onBeforeRender = function (r, s, camera, target) {
    before.call(this, r, s, camera, target);
    if (!on || target || !camera.isPerspectiveCamera) return;
    mine = true;
    fit();
    const e = camera.matrixWorld.elements,
      p = camera.projectionMatrix.elements,
      u = uniforms;
    u.uEye.value.set(e[12], e[13], e[14]);
    u.uRight.value.set(e[0], e[1], e[2]).multiplyScalar(1 / p[0]);
    u.uUp.value.set(e[4], e[5], e[6]).multiplyScalar(1 / p[5]);
    u.uAhead.value.set(-e[8], -e[9], -e[10]).addScaledVector(u.uRight.value, p[8]).addScaledVector(u.uUp.value, p[9]);
    u.uNearFar.value.set(camera.near, camera.far);
    u.uSize.value = (2 / p[5] / size.y) * look.share;
    for (const h of helpers) h.visible = true;
    r.setRenderTarget(picture);
  };
  (scene as unknown as SceneHooks).onAfterRender = function (r, s, camera) {
    after.call(this, r, s, camera);
    if (!mine) return;
    mine = false;
    for (const h of helpers) h.visible = false;
    pass(march, dust);
    pass(lay, null);
    r.setRenderTarget(null);
  };

  return {
    uniforms,
    low,
    helpers,
    materials: all,
    get on() {
      return on;
    },
    turned() {
      high = 0;
    },
    set({ plan, state, time, sun, shelter, room, stream, sheets, lit, gone, run, thick, steps }) {
      on = true;
      const u = uniforms;
      u.uFrom.value.set(plan.x, plan.z);
      u.uWall.value.set(state.front, state.high, state.deep, state.thick);
      u.uTime.value = time;
      u.uGrown.value = state.high / 295;
      u.uOpening.value = state.surge?.opening ?? 0;
      u.uShelter.value = shelter;
      u.uStream.value = stream;
      u.uSheets.value = sheets;
      u.uRun.value = run;
      u.uThick.value = thick;
      if (room) {
        u.uRoom.value.set(room.x, room.z, Math.sin(room.heading ?? 0), Math.cos(room.heading ?? 0));
        u.uRoomSize.value.set((room.width ?? 3.5) / 2, (room.depth ?? 3.5) / 2);
      } else u.uRoomSize.value.set(0, 0);
      u.uLitNow.value.copy(lit);
      u.uGone.value.copy(gone);
      u.uTurn.value = (steps * 0.61803398875) % 1;
      u.uToSun.value.set(sun[0], sun[1]);
      if (high !== state.high) {
        high = state.high;
        const t = renderer.getRenderTarget();
        pass(tabled, table);
        renderer.setRenderTarget(t);
      }
    },
    async warm(mesh, camera) {
      const small: Picture = new THREE.WebGLRenderTarget(4, 4, {
          colorSpace: renderer.outputColorSpace as THREE.ColorSpace,
          depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType),
        }),
        was = uniforms.uScene.value;
      small.isXRRenderTarget = true;
      const back: Picture = new THREE.WebGLRenderTarget(4, 4, {
        colorSpace: renderer.outputColorSpace as THREE.ColorSpace,
        depthBuffer: false,
      });
      back.isXRRenderTarget = true;
      uniforms.uScene.value = small.texture;
      uniforms.uDepth.value = small.depthTexture;
      uniforms.uFull.value.set(4, 4);
      uniforms.uAirSize.value.set(4, 4);
      const one = new THREE.Scene(),
        ready: Promise<THREE.Object3D>[] = [];
      const ask = (object: THREE.Object3D, target: THREE.WebGLRenderTarget) => {
        one.clear();
        one.add(object);
        const t = renderer.getRenderTarget();
        renderer.setRenderTarget(target);
        ready.push(renderer.compileAsync(one, camera));
        renderer.setRenderTarget(t);
      };
      const home = mesh.parent;
      quad.material = tabled;
      ask(quad, table);
      quad.material = march;
      ask(quad, dust);
      quad.material = lay;
      ask(quad, back);
      mesh.visible = true;
      ask(mesh, small);
      await Promise.all(ready);
      const t = renderer.getRenderTarget(),
        tidy = renderer.autoClear;
      pass(tabled, table);
      renderer.setRenderTarget(small);
      renderer.render(one, camera);
      pass(march, dust);
      pass(lay, back);
      renderer.setRenderTarget(t);
      renderer.autoClear = tidy;
      mesh.visible = false;
      home?.add(mesh);
      uniforms.uScene.value = was;
      uniforms.uDepth.value = null;
      small.depthTexture!.dispose();
      small.dispose();
      back.dispose();
    },
    rest() {
      on = false;
      high = 0;
      if (picture) {
        picture.depthTexture!.dispose();
        picture.dispose();
        picture = null;
        dust.setSize(4, 4);
      }
    },
    dispose() {
      this.rest();
      (scene as unknown as SceneHooks).onBeforeRender = before;
      (scene as unknown as SceneHooks).onAfterRender = after;
      for (const t of [blobs, scour, table, dust, hillsMap, blue, quad.geometry, ...all]) t.dispose();
    },
  };
}
