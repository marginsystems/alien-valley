import * as THREE from 'three';
import { PIECES_AT } from './glsl.ts';
import type { Footfall, Ground } from './types.ts';

const CELLS = 256,
  SLOTS = 8,
  WIDE = CELLS * SLOTS * 2,
  PIECES = 256,
  ROWS = (PIECES * PIECES) / WIDE;
export const LASTS = 90;

export const PRINTS = `
${PIECES_AT}uniform float uNow, uKeep;
float printShade;                                    // how much sun the walls of the prints take away here
// How deep a print is at a point, 0 above to -1 on its floor. q: x to the animal's left, y the way the foot points,
// in radii. side: +1 for a left foot. toes: 5 and more is a pad with nails, 2 to 4 are toes, 1 is a hoof or a point.
float pressed(vec2 q, float seed, float toes, float reach, float side) {
  float rough = noise1(q * 2.3 + seed) - .5, fine = noise1(q * 7.1 + seed) - .5, edge;
  if (toes > 4.5) {
    edge = length(q * vec2(1.03, .96)) - .96;
    for (float i = -2.; i < 2.5; i++) edge = min(edge, length(q - vec2(sin(i * .5), cos(i * .5)) * .94) - .17);
  } else if (toes > 1.5) {
    edge = length(q * vec2(1., .9)) - .60;
    for (float i = 0.; i < toes; i++) {
      float a = (i - (toes - 1.) * .5) * .47;
      vec2 way = vec2(sin(a), cos(a));
      float k = clamp(dot(q, way), .2, reach - .15);
      float d = length(q - way * k) - mix(.36, .19, k / reach) * (.8 + .1 * reach);
      float soft = clamp(.5 + .5 * (edge - d) / .16, 0., 1.);
      edge = mix(edge, d, soft) - .16 * soft * (1. - soft);
    }
  } else edge = length(q * vec2(1.22, 1.)) - .92;
  edge += (rough * .28 + (noise1(q * 4.3 + seed * 1.7) - .5) * .12 + fine * .04) * (toes > 1.5 && toes < 4.5 ? .45 : 1.);
  // A flat floor and a short wall. Soil lies outside only where the foot pushed it: behind and to the outside.
  float floorAt = -(1. - smoothstep(-.24, .05, edge)) * (.94 + .20 * rough);
  float pushed = smoothstep(-.15, .9, dot(normalize(q + 1e-4), vec2(side * .55, -.83))) * smoothstep(.22, .68, noise1(q * 2.9 + seed + 9.));
  float rim = .46 * pushed * smoothstep(-.02, .08, edge) * (1. - smoothstep(.06, .24 + .3 * pushed, edge)) * (.7 + 1.2 * fine);
  return floorAt + rim + fine * .13 * smoothstep(-.3, .0, edge) * (1. - smoothstep(.02, .32, edge));
}
// x, y: how the normal leans. z: lighter or darker soil. w: closed to the sky. gives: how soft the soil is here, 1 for gravel and sand mixed.
vec4 printsAt(vec2 p, vec3 world, float gives) {
  vec4 sum = vec4(0.);
  printShade = 0.;
  if (distance(world, cameraPosition) > 70.) return sum;
  ivec2 c = (ivec2(floor(p * 2.)) + ${CELLS * 8 + CELLS / 2}) & ${CELLS - 1}, at = ivec2(c.x * ${SLOTS * 2}, c.y);
  float flatSun = length(uSunDirection.xz), rise = uSunDirection.y / flatSun; vec3 eye = cameraPosition - world; float away = length(eye); eye /= away;
  for (int i = 0; i < ${SLOTS}; i++) {
    vec4 a = texelFetch(uLandTable, at + ivec2(i * 2, 0), 0);
    if (a.z <= 0.) break;
    vec2 d = (p - a.xy) / a.z;
    if (dot(d, d) > 36.) continue;
    vec4 b = texelFetch(uLandTable, at + ivec2(i * 2 + 1, 0), 0);
    // Toes before the point, how far they reach behind it, the side in the sign.
    float toes = floor(abs(b.w)), reach = fract(abs(b.w)) * 8., side = sign(b.w);
    float far = max(1.6, reach + .4);
    if (dot(d, d) > far * far) continue;
    float age = uNow - b.x;
    float fresh = (1. - smoothstep(${(LASTS * 0.4).toFixed(1)}, ${LASTS.toFixed(1)}, age)) * smoothstep(0., .06, age) * uKeep, left = b.y * fresh * gives;
    if (left <= 0.) continue;
    vec2 f = vec2(sin(a.w), cos(a.w)), s = vec2(f.y, -f.x);
    vec2 q = vec2(dot(d, s), dot(d, f));
    // One looks into it: the floor lies deeper than the ground around it, so the near wall hides a part of it and the far one shows.
    if (away < 26.) { vec2 way = vec2(dot(eye.xz, s), dot(eye.xz, f)) / max(eye.y, .24), q0 = q; for (int k = 0; k < 2; k++) q = q0 + way * pressed(q, b.z, toes, reach, side) * left * .62 * (1. - smoothstep(16., 26., away)); }
    float e = .05, h = pressed(q, b.z, toes, reach, side), hx = pressed(q + vec2(e, 0.), b.z, toes, reach, side), hy = pressed(q + vec2(0., e), b.z, toes, reach, side);
    vec2 g = vec2(hx - h, hy - h) / e * left;
    sum.xy -= g.x * s + g.y * f;
    // The floor is damper and darker, thrown out soil dry and paler.
    sum.z += fresh * min(gives, 1.4) * (h < 0. ? h * (.12 + .40 * b.y) : h * .30);
    sum.w = max(sum.w, clamp(-h * fresh * (.08 + 1.1 * b.y) * min(gives, 1.5), 0., .72));
    // The wall towards the low sun shades the floor.
    vec2 sun = uSunDirection.xz / flatSun, k = vec2(dot(sun, s), dot(sun, f));
    for (float t = .12; t < .5; t += .15)
      printShade = max(printShade, .52 * fresh * smoothstep(-.02, .09, (pressed(q + k * t, b.z, toes, reach, side) - h) * b.y * gives - t * rise));
  }
  sum.z = clamp(sum.z, -.42, .20);
  // Loose sand holds no steep wall: however hard the foot, its sides lean less than forty degrees.
  sum.xy /= 1. + 1.19 * length(sum.xy);
  return sum;
}
`;

export interface Prints {
  texture: THREE.DataTexture;
  add(
    x: number,
    z: number,
    heading: number,
    radius: number,
    force: number,
    now: number,
    foot: Pick<Footfall, 'toes' | 'toe' | 'mass'> & { side: number },
  ): void;
  lay(pieces: Float32Array): void;
  clear(): void;
  dispose(): void;
}

export function createPrints(_ground?: Ground): Prints {
  const data = new Float32Array(WIDE * (CELLS + ROWS) * 4),
    next = new Uint8Array(CELLS * CELLS);
  const texture = new THREE.DataTexture(data, WIDE, CELLS + ROWS, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  const send = (from: number, rows: number) => {
    for (let j = from; j < from + rows; j++) texture.addUpdateRange(j * WIDE * 4, WIDE * 4);
    texture.needsUpdate = true;
  };
  let seed = 0;
  return {
    texture,
    lay(pieces) {
      data.set(pieces, WIDE * CELLS * 4);
      send(CELLS, ROWS);
    },
    add(x, z, heading, radius, force, now, { toes, toe, side, mass }) {
      toes = Math.min(7, Math.max(1, Math.round(toes ?? (radius < 0.2 ? 3 : 5))));
      const long = toes > 4 || toes < 2 ? 1.1 : Math.min(5.5, Math.max(1.3, (toe ?? radius * 2) / radius));
      const reach = radius * Math.max(1.6, long + 0.4);
      mass ??= 6000 * radius ** 1.5;
      const deep =
        Math.min(0.66, Math.max(0.1, 0.12 + 0.145 * Math.log10(mass / 10))) *
        (0.35 + 0.65 * force) *
        (long > 2.5 ? 0.8 : 1);
      radius *= 1 + 0.16 * Math.min(1, Math.max(0, Math.log10(mass / 200)));
      seed = (seed + 7.31) % 97;
      const x0 = Math.floor((x - reach) * 2) + CELLS / 2,
        x1 = Math.floor((x + reach) * 2) + CELLS / 2;
      const z0 = Math.floor((z - reach) * 2) + CELLS / 2,
        z1 = Math.floor((z + reach) * 2) + CELLS / 2;
      for (let q = z0; q <= z1; q++)
        for (let p = x0; p <= x1; p++) {
          const i = p & (CELLS - 1),
            j = q & (CELLS - 1);
          const k = j * CELLS + i,
            slot = next[k];
          next[k] = (slot + 1) % SLOTS;
          const o = (j * WIDE + (i * SLOTS + slot) * 2) * 4;
          data[o] = x;
          data[o + 1] = z;
          data[o + 2] = radius;
          data[o + 3] = heading;
          data[o + 4] = now;
          data[o + 5] = deep;
          data[o + 6] = seed;
          data[o + 7] = (side < 0 ? -1 : 1) * (toes + long / 8);
          texture.addUpdateRange(o, 8);
        }
      texture.needsUpdate = true;
    },
    clear() {
      data.fill(0, 0, WIDE * CELLS * 4);
      next.fill(0);
      texture.clearUpdateRanges();
      send(0, CELLS + ROWS);
    },
    dispose() {
      texture.dispose();
    },
  };
}
