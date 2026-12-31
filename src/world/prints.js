// Footprints. Every half metre of the playable square remembers its last eight; the ground reads them while it
// is being shaded, so a print has the light, the shadow and the haze of the soil it is in.
import * as THREE from 'three';

const CELLS = 256, SLOTS = 8, WIDE = CELLS * SLOTS * 2;
export const LASTS = 90;                             // seconds until wind has filled a print

export const PRINTS = /* glsl */`
uniform highp sampler2D uPrints;
uniform float uNow;
// Depth of one print, in radii. q: x sideways, y the way the foot points.
float pressed(vec2 q, float seed) {
  float r = length(q * vec2(1.14, .98)) + (noise1(q * 1.9 + seed) - .5) * .30 + (noise1(q * 6.3 + seed) - .5) * .11;
  float side = .55 + .45 * noise1(q * 1.3 + seed + 5.);
  float h = -(1. - smoothstep(.42, 1.02, r)) * (.72 + .28 * q.y);
  // Soil pushed out, more on one side than the other, crumbling.
  h += .42 * side * exp(-pow(max(r - 1.10, -.35) * (r < 1.10 ? 7. : 3.4), 2.)) * (.35 + 1.1 * noise1(q * 4.7 + seed));
  for (float t = -1.; t < 1.5; t++) { vec2 toe = q - vec2(sin(t * .66), cos(t * .66)) * .80; h -= .55 * exp(-dot(toe, toe) * 17.); }
  return h + (noise1(q * 8. + seed) - .5) * .20 * (1. - smoothstep(.9, 1.45, r)) + (noise1(q * 19. + seed) - .5) * .07 * (1. - smoothstep(1., 1.5, r));
}
// x, y: how the normal leans. z: lighter or darker soil. w: closed to the sky.
vec4 printsAt(vec2 p, vec3 world) {
  vec4 sum = vec4(0.);
  vec2 c = floor(p * 2.) + ${CELLS / 2}.;
  if (min(c.x, c.y) < 0. || max(c.x, c.y) > ${CELLS - 1}. || distance(world, cameraPosition) > 70.) return sum;
  ivec2 at = ivec2(int(c.x) * ${SLOTS * 2}, int(c.y));
  for (int i = 0; i < ${SLOTS}; i++) {
    vec4 a = texelFetch(uPrints, at + ivec2(i * 2, 0), 0);
    if (a.z <= 0.) break;
    vec2 d = (p - a.xy) / a.z;
    if (dot(d, d) > 2.56) continue;
    vec4 b = texelFetch(uPrints, at + ivec2(i * 2 + 1, 0), 0);
    float age = uNow - b.x;
    float left = b.y * (1. - smoothstep(${(LASTS * .4).toFixed(1)}, ${LASTS.toFixed(1)}, age)) * smoothstep(0., .06, age);
    if (left <= 0.) continue;
    vec2 f = vec2(sin(a.w), cos(a.w)), s = vec2(f.y, -f.x);
    vec2 q = vec2(dot(d, s), dot(d, f));
    float e = .06, h = pressed(q, b.z), hx = pressed(q + vec2(e, 0.), b.z), hy = pressed(q + vec2(0., e), b.z);
    vec2 g = vec2(hx - h, hy - h) / e * left;
    sum.xy -= g.x * s + g.y * f;
    sum.z += left * (h < 0. ? h * .55 : h * .7);
    sum.w = max(sum.w, clamp(-h * left * 1.6, 0., .5));
  }
  sum.z = clamp(sum.z, -.3, .2);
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
    add(x, z, heading, radius, force, now) {
      const reach = radius * 1.6;
      // How deep, in radii: small feet are light and still leave a clear mark in dust, giants press deep.
      const deep = (.24 - .07 * Math.min(1, radius / .5)) * (.35 + .65 * force);
      seed = (seed + 7.31) % 97;
      const x0 = Math.max(0, Math.floor((x - reach) * 2) + CELLS / 2), x1 = Math.min(CELLS - 1, Math.floor((x + reach) * 2) + CELLS / 2);
      const z0 = Math.max(0, Math.floor((z - reach) * 2) + CELLS / 2), z1 = Math.min(CELLS - 1, Math.floor((z + reach) * 2) + CELLS / 2);
      for (let j = z0; j <= z1; j++) for (let i = x0; i <= x1; i++) {
        const k = j * CELLS + i, slot = next[k];
        next[k] = (slot + 1) % SLOTS;
        const o = (j * WIDE + (i * SLOTS + slot) * 2) * 4;
        data[o] = x; data[o + 1] = z; data[o + 2] = radius; data[o + 3] = heading;
        data[o + 4] = now; data[o + 5] = deep; data[o + 6] = seed; data[o + 7] = 0;
        texture.addUpdateRange(o, 8);
      }
      texture.needsUpdate = true;
    },
    dispose() { texture.dispose(); },
  };
}
