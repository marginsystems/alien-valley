import * as T from 'three';
import type { Point } from '../world/types.ts';
import type { Floor } from './types.ts';
export const WIDE = 512,
  HIGH = 64,
  LOW = -0.22,
  SPAN = 0.62;
const byte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
export function* survey(
  ground: Floor,
  { x, z }: Point,
  data = new Uint8Array(WIDE * HIGH * 4),
): Generator<undefined, Uint8Array<ArrayBuffer>> {
  const eye = ground.height(x, z) + 1.8;
  for (let i = 0; i < WIDE; i++) {
    const a = ((i + 0.5) / WIDE) * Math.PI * 2 - Math.PI,
      s = Math.sin(a),
      c = Math.cos(a);
    let row = 0,
      last = [128, 128, 60];
    for (let d = 260; d < 5200 && row < HIGH; d *= 1.016) {
      const px = x + s * d,
        pz = z + c * d,
        h = ground.height(px, pz),
        up = ((Math.atan2(h - eye, d) - LOW) / SPAN) * HIGH;
      if (!(up > row)) continue;
      const r = 6 + d * 0.03,
        nx = (ground.height(px - r, pz) - ground.height(px + r, pz)) / (2 * r),
        nz = (ground.height(px, pz - r) - ground.height(px, pz + r)) / (2 * r),
        l = Math.hypot(nx, 1, nz);
      last =
        d === 260
          ? [128, 128, byte(Math.log2(d) / 13)]
          : [byte((nx / l) * 0.5 + 0.5), byte((nz / l) * 0.5 + 0.5), byte(Math.log2(d) / 13)];
      if (row) data[((row - 1) * WIDE + i) * 4 + 3] = 255;
      for (; row < up && row < HIGH; row++) {
        const k = (row * WIDE + i) * 4;
        data[k] = last[0];
        data[k + 1] = last[1];
        data[k + 2] = last[2];
        data[k + 3] = byte(Math.min(1, up - row));
      }
    }
    for (; row < HIGH; row++) {
      const k = (row * WIDE + i) * 4;
      data[k] = last[0];
      data[k + 1] = last[1];
      data[k + 2] = last[2];
      data[k + 3] = 0;
    }
    if (i % 4 === 3) yield;
  }
  const was = data.slice();
  for (let y = 0; y < HIGH; y++) {
    for (let i = 0; i < WIDE; i++) {
      let a = 0,
        b = 0,
        n = 0;
      for (let v = -1; v < 2; v++)
        for (let u = -3; u < 4; u++) {
          const k = (Math.max(0, Math.min(HIGH - 1, y + v)) * WIDE + ((i + u + WIDE) % WIDE)) * 4;
          a += was[k];
          b += was[k + 1];
          n++;
        }
      const k = (y * WIDE + i) * 4;
      data[k] = a / n;
      data[k + 1] = b / n;
    }
    if (y % 8 === 7) yield;
  }
  return data;
}
export function range(data = new Uint8Array(WIDE * HIGH * 4)): T.DataTexture {
  const t = new T.DataTexture(data, WIDE, HIGH);
  t.wrapS = T.RepeatWrapping;
  t.magFilter = t.minFilter = T.LinearFilter;
  t.needsUpdate = true;
  return t;
}
export const mirrorPars = `
uniform sampler2D uRange; uniform float uRangeOn; uniform vec3 sunDirection, sunColor, skyColor, groundColor;
vec3 ppMirror = vec3(0.);
// The light that comes back from direction r, and in w how much of it is land.
vec4 ppLand(vec3 r) {
  float up = (asin(clamp(r.y, -1., 1.)) - ${LOW.toFixed(3)}) / ${SPAN.toFixed(3)}; vec2 at = vec2(atan(r.x, r.z) / 6.2831853 + .5, up); vec4 m = textureLod(uRange, vec2(at.x, clamp(up, .008, .99)), 0.); vec3 n = vec3(m.x * 2. - 1., 0., m.y * 2. - 1.); n.y = sqrt(max(.05, 1. - dot(n, n)));
  float far = exp2(m.z * 13.), streak = texture(uGrain, vec2(at.x * 3., up * 2.3 + m.z * 4.)).r; vec3 rock = mix(vec3(.30, .165, .095), vec3(.44, .32, .23), smoothstep(.35, .7, streak));
  vec3 c = rock * (sunColor * .31831 * max(dot(n, sunDirection), 0.) + mix(groundColor, skyColor, n.y * .5 + .5)); c = mix(c, hazeColor, 1. - exp(-hazeDensity * far)); return vec4(c, m.w * smoothstep(-.10, .05, up) * uRangeOn);
}
`;
export const mirror = `if (ppIs(5)) { vec3 v = normalize(vViewPosition), r = inverseTransformDirection(reflect(-v, normal), viewMatrix); vec4 land = ppLand(r); vec3 f = ppMirror + (1. - ppMirror) * pow(1. - clamp(dot(normal, v), 0., 1.), 5.); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, land.rgb * f, land.w * (1. - ppDust)); }`;
