// Footprints. Every half metre of the playable square remembers its last eight; the ground reads them while it
// is being shaded, so a print has the light, the shadow and the haze of the soil it is in.
import * as THREE from 'three';

const CELLS = 256, SLOTS = 8 /* uEight */, WIDE = CELLS * SLOTS * 2;
export const LASTS = 90;                             // seconds until wind has filled a print

export const PRINTS = /* glsl */`
uniform highp sampler2D uPrints;
uniform float uNow;
float printShade;                                    // how much sun the walls of the prints take away here
// How deep a print is at a point, 0 above to -1 on its floor. q: x to the animal's left, y the way the foot points,
// in radii. side: +1 for a left foot. toes: 5 and more is a pad with nails, 2 to 4 are toes, 1 is a hoof or a point.
float pressed(vec2 q, float seed, float toes, float reach, float side) {
  float rough = noise1(q * 2.3 + seed) - .5, fine = noise1(q * 7.1 + seed) - .5, edge;
  if (toes > 4.5) {
    edge = length(q * vec2(1.03, .96)) - .96;
    for (int k = 0; k < uFive; k++) { float i = float(k) - 2.; edge = min(edge, length(q - vec2(sin(i * .5), cos(i * .5)) * .94) - .17); }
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
  float rim = .34 * pushed * smoothstep(-.02, .08, edge) * (1. - smoothstep(.06, .24 + .3 * pushed, edge)) * (.7 + 1.2 * fine);
  return floorAt + rim + fine * .13 * smoothstep(-.3, .0, edge) * (1. - smoothstep(.02, .32, edge));
}
// x, y: how the normal leans. z: lighter or darker soil. w: closed to the sky.
vec4 printsAt(vec2 p, vec3 world) {
  vec4 sum = vec4(0.);
  printShade = 0.;
  vec2 c = floor(p * 2.) + ${CELLS / 2}.;
  if (min(c.x, c.y) < 0. || max(c.x, c.y) > ${CELLS - 1}. || distance(world, cameraPosition) > 70.) return sum;
  ivec2 at = ivec2(int(c.x) * ${SLOTS * 2}, int(c.y));
  float flatSun = length(uSunDirection.xz), rise = uSunDirection.y / flatSun;
  for (int i = 0; i < uEight; i++) {
    vec4 a = texelFetch(uPrints, at + ivec2(i * 2, 0), 0);
    if (a.z <= 0.) break;
    vec2 d = (p - a.xy) / a.z;
    if (dot(d, d) > 36.) continue;
    vec4 b = texelFetch(uPrints, at + ivec2(i * 2 + 1, 0), 0);
    // Toes before the point, how far they reach behind it, the side in the sign.
    float toes = floor(abs(b.w)), reach = fract(abs(b.w)) * 8., side = sign(b.w);
    float far = max(1.6, reach + .4);
    if (dot(d, d) > far * far) continue;
    float age = uNow - b.x;
    float fresh = (1. - smoothstep(${(LASTS * .4).toFixed(1)}, ${LASTS.toFixed(1)}, age)) * smoothstep(0., .06, age), left = b.y * fresh;
    if (left <= 0.) continue;
    vec2 f = vec2(sin(a.w), cos(a.w)), s = vec2(f.y, -f.x);
    vec2 q = vec2(dot(d, s), dot(d, f));
    // One look at the shape here, two for its slope, three towards the low sun: its wall shades the floor.
    vec2 sun = uSunDirection.xz / flatSun, k = vec2(dot(sun, s), dot(sun, f));
    float e = .05, h = 0., hx = 0., hy = 0.;
    for (int j = 0; j < uSix; j++) {
      float t = .12 + .15 * float(j - 3);
      float v = pressed(q + (j == 0 ? vec2(0.) : j == 1 ? vec2(e, 0.) : j == 2 ? vec2(0., e) : k * t), b.z, toes, reach, side);
      if (j == 0) h = v; else if (j == 1) hx = v; else if (j == 2) hy = v;
      else printShade = max(printShade, .68 * fresh * smoothstep(-.02, .09, (v - h) * b.y - t * rise));
    }
    vec2 g = vec2(hx - h, hy - h) / e * left;
    sum.xy -= g.x * s + g.y * f;
    // The floor is damper and darker, thrown out soil dry and paler.
    sum.z += fresh * (h < 0. ? h * .34 : h * .35);
    sum.w = max(sum.w, clamp(-h * fresh * .42, 0., .5));
  }
  sum.z = clamp(sum.z, -.36, .16);
  return sum;
}
`;

export function createPrints(ground) {
  const data = new Float32Array(WIDE * CELLS * 4), next = new Uint8Array(CELLS * CELLS);
  const texture = new THREE.DataTexture(data, WIDE, CELLS, THREE.RGBAFormat, THREE.FloatType);
  texture.needsUpdate = true;
  let seed = 0;
  return {
    texture,
    add(x, z, heading, radius, force, now, { toes, toe, side }) {
      // Without a word about the foot: three toes twice as long as the ball is wide, or a pad for the giant.
      toes = Math.min(7, Math.max(1, Math.round(toes ?? (radius < .2 ? 3 : 5))));
      const long = toes > 4 || toes < 2 ? 1.1 : Math.min(5.5, Math.max(1.3, (toe ?? radius * 2) / radius));
      const reach = radius * Math.max(1.6, long + .4);
      // How deep, in radii: small feet are light and still leave a clear mark in dust, giants press deep.
      const deep = (.24 - .07 * Math.min(1, radius / .5)) * (.35 + .65 * force) * (long > 2.5 ? .8 : 1);
      seed = (seed + 7.31) % 97;
      const x0 = Math.max(0, Math.floor((x - reach) * 2) + CELLS / 2), x1 = Math.min(CELLS - 1, Math.floor((x + reach) * 2) + CELLS / 2);
      const z0 = Math.max(0, Math.floor((z - reach) * 2) + CELLS / 2), z1 = Math.min(CELLS - 1, Math.floor((z + reach) * 2) + CELLS / 2);
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
        const k = j * CELLS + i, slot = next[k];
        next[k] = (slot + 1) % SLOTS;
        const o = (j * WIDE + (i * SLOTS + slot) * 2) * 4;
        data[o] = x; data[o + 1] = z; data[o + 2] = radius; data[o + 3] = heading;
        data[o + 4] = now; data[o + 5] = deep; data[o + 6] = seed; data[o + 7] = (side < 0 ? -1 : 1) * (toes + long / 8);
        texture.addUpdateRange(o, 8);
      }
      texture.needsUpdate = true;
    },
    // Row by row: a print added before the next picture would otherwise shrink the upload to its own cells.
    clear() {
      data.fill(0); next.fill(0); texture.clearUpdateRanges();
      for (let j = 0; j < CELLS; j++) texture.addUpdateRange(j * WIDE * 4, WIDE * 4);
      texture.needsUpdate = true;
    },
    dispose() { texture.dispose(); },
  };
}
