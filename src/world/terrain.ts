import * as THREE from 'three';
import { gone } from '../animal/thrift.ts';
import { HAZE, HEIGHT, LAND, NOISE, SKY, WET } from './glsl.ts';
import { bytes, decode, layers, surface, type Pixels } from './load.ts';
import { PRINTS } from './prints.ts';
import { CONTACT } from './contact.ts';
import { withSun } from './sun.ts';
import { UNDER } from './weather.ts';
import { STAND } from './stand.ts';
import type { Ground, HeightGrid, Kind, LandMaps, Look, Point, Rgb, Uniforms, WorldUniforms } from './types.ts';

const LEVELS = 10;
const PATCH = 2;

export const LAND_MAPS = [
  'uLandHeights',
  'uRelief',
  'uLandNear',
  'uLandFar',
  'uGroundColour',
  'uGroundRelief',
] as const;

export interface Land extends LandMaps {
  pieces: Float32Array;
  sunNear: Uint8Array<ArrayBuffer>;
  sunFar: Uint8Array<ArrayBuffer>;
}

export type MakeGround = (
  name: string,
  shape: boolean,
  more?: Uniforms,
  defines?: Look['defines'],
) => THREE.MeshStandardMaterial;

export type Shade = THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> & {
  follow: (x: number, z: number, most?: number) => void;
};

function heights(renderer: THREE.WebGLRenderer, [A, ...wide]: HeightGrid[]): THREE.DataArrayTexture {
  const n = wide[0].n,
    all = new THREE.DataArrayTexture(null, n, n, 7),
    at = new THREE.Vector3(),
    square = new THREE.Box2();
  all.format = THREE.RedFormat;
  all.type = THREE.FloatType;
  all.minFilter = all.magFilter = THREE.NearestFilter;
  all.generateMipmaps = false;
  all.source.dataReady = false;
  all.needsUpdate = true;
  const put = (g: HeightGrid, x: number, y: number, layer: number) => {
    const part = new THREE.DataTexture(g.data, g.n, g.n, THREE.RedFormat, THREE.FloatType);
    square.min.set(x * n, y * n);
    square.max.set((x + 1) * n, (y + 1) * n);
    renderer.copyTextureToTexture(part, all, square, at.set(0, 0, layer));
    part.dispose();
  };
  wide.forEach((g, i) => put(g, 0, 0, i));
  for (let i = 0; i < 4; i++) put(A, i & 1, i >> 1, 3 + i);
  return all;
}

export async function loadLand(
  at: string,
  ground: Ground,
  water: (out: Float32Array, n: number) => void,
  { fine: anisotropy, texture, quality }: Pick<Look, 'fine' | 'texture' | 'quality'>,
  renderer: THREE.WebGLRenderer,
): Promise<Land> {
  const names = [
    'light_near.webp',
    'light_far.webp',
    'cover_near.webp',
    'cover_far.webp',
    'ground_colour.avif',
    'ground_relief.avif',
  ] as const;
  const raw: (ArrayBuffer | null)[] = await Promise.all(names.map((n) => bytes(at + n)));
  const take = async (index: number, most = 0): Promise<Pixels> => {
    const data = raw[index]!;
    raw[index] = null;
    return decode(data, at + names[index], most);
  };
  const [A, B, C, D] = ground.grids;

  function land(g: HeightGrid, light: Pixels, row: number, out: Uint8Array, o: number) {
    const { n, data, cell } = g,
      k = 1 / (2 * cell),
      size = n * n,
      sun = row * size,
      open = (row + 1) * size;
    let seed = 1;
    for (let j = 0, i = 0; j < n; j++) {
      const up = j > 0 ? n : 0,
        down = j < n - 1 ? n : 0;
      for (let c = 0; c < n; c++, i++) {
        const gx = (data[i + (c < n - 1 ? 1 : 0)] - data[i - (c > 0 ? 1 : 0)]) * k,
          gz = (data[i + down] - data[i - up]) * k;
        const l = 127 / Math.sqrt(gx * gx + gz * gz + 1);
        seed = (seed * 1664525 + 1013904223) | 0;
        const a = ((seed >>> 8) & 255) / 256,
          b = ((seed >>> 16) & 255) / 256;
        out[o++] = 128 - gx * l + a;
        out[o++] = 128 - gz * l + b;
        out[o++] = light.data[(sun + i) * 4];
        out[o++] = light.data[(open + i) * 4];
      }
    }
  }
  const nearMap = new Uint8Array(A.n * A.n * 4),
    farMap = new Uint8Array(B.n * B.n * 4 * 7);
  const sunNear = new Uint8Array(A.n * A.n),
    sunFar = new Uint8Array(B.n * B.n * 3);
  land(A, await take(0), 0, nearMap, 0);
  {
    const far = await take(1);
    [B, C, D].forEach((g, i) => land(g, far, i * 2, farMap, i * B.n * B.n * 4));
  }
  const shades: [Kind, Rgb[]][] = [
    [
      'tree',
      [
        [0.09, 0.3, 0.62],
        [0.4, 0.2, 0.3],
      ],
    ],
    ['fan', [[0.13, 0.12, 0.55]]],
    ['pipes', [[0.32, 0.1, 0.72]]],
    ['reeds', [[0.2, 0.1, 0.36]]],
    ['cushion', [[0.62, 0.02, 0.62]]],
    ['crystals', [[0.6, 0.05, 0.68]]],
  ];
  const maps: [HeightGrid, Uint8Array][] = [
    [A, nearMap],
    [B, farMap],
    [C, farMap.subarray(B.n * B.n * 4)],
  ];
  for (const [kind, spots] of shades)
    for (const p of ground.planted?.lists[kind] ?? [])
      for (const [wide, more, k] of spots) {
        const r = wide * p[3] + more;
        for (const [g, map] of maps) {
          if (r < g.cell * 0.8) continue;
          const cx = p[0] / g.cell + g.n / 2,
            cz = p[2] / g.cell + g.n / 2,
            d = r / g.cell;
          for (let j = Math.max(0, Math.ceil(cz - d)); j <= Math.min(g.n - 1, cz + d); j++)
            for (let i = Math.max(0, Math.ceil(cx - d)); i <= Math.min(g.n - 1, cx + d); i++) {
              const q = 1 - ((i - cx) ** 2 + (j - cz) ** 2) / (d * d);
              if (q > 0) {
                const o = (j * g.n + i) * 4 + 3;
                map[o] *= 1 - k * q * q;
              }
            }
        }
      }
  {
    const cover = await take(3);
    farMap.set(new Uint8Array(cover.data.buffer, cover.data.byteOffset, B.n * B.n * 12), B.n * B.n * 12);
  }
  {
    const coverNear = await take(2);
    farMap.set(new Uint8Array(coverNear.data.buffer, coverNear.data.byteOffset, B.n * B.n * 4), B.n * B.n * 24);
  }
  for (let i = 0; i < sunNear.length; i++) sunNear[i] = nearMap[i * 4 + 2];
  for (let i = 0; i < sunFar.length; i++) sunFar[i] = farMap[i * 4 + 2];
  const colour = layers(await take(4, texture), { srgb: true, repeat: true, anisotropy });
  const relief = layers(await take(5, texture), { repeat: true, anisotropy });

  const { shift, relief: fine, step } = ground.pieces,
    skip = quality ? 1 : 2,
    across = A.n / skip,
    half = new Uint16Array(across * across);
  for (let j = 0, o = 0; j < across; j++)
    for (let i = 0; i < across; i++) half[o++] = THREE.DataUtils.toHalfFloat(fine[(j * A.n + i) * skip] * step);
  const laid = new THREE.DataTexture(half, across, across, THREE.RedFormat, THREE.HalfFloatType);
  laid.minFilter = laid.magFilter = THREE.LinearFilter;
  laid.needsUpdate = true;
  const S = Math.sqrt(shift.length / 2),
    N = S * 4,
    where = new Float32Array(N * N * 4);
  for (let j = 0; j < S; j++)
    for (let i = 0; i < S; i++) {
      const o = (j * 4 * N + i * 4) * 4,
        k = (j * S + i) * 2;
      where[o] = shift[k] / 16 + 192;
      where[o + 1] = shift[k + 1] / 16 + 192;
    }
  water(where, N);
  return {
    pieces: where,
    sunNear,
    sunFar,
    uRelief: { value: gone(laid) },
    uLandHeights: { value: heights(renderer, ground.grids) },
    uLandNear: { value: surface(new THREE.DataTexture(nearMap, A.n, A.n), { anisotropy: Math.min(8, anisotropy) }) },
    uLandFar: {
      value: surface(new THREE.DataArrayTexture(farMap, B.n, B.n, 7), { anisotropy: Math.min(8, anisotropy) }),
    },
    uGroundColour: { value: colour },
    uGroundRelief: { value: relief },
  };
}

export function strata(): { texture: THREE.DataTexture; mean: THREE.Color } {
  const S = 512,
    data = new Uint8Array(S * 4),
    mean = new THREE.Color(0, 0, 0),
    one = new THREE.Color();
  const tones = [
    [146, 94, 66],
    [190, 164, 134],
    [98, 80, 64],
    [172, 131, 92],
    [133, 125, 101],
    [126, 82, 60],
    [199, 178, 150],
    [156, 113, 80],
    [116, 102, 84],
    [180, 146, 108],
  ];
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let at = 0, last = -1; at < S;) {
    let t: number;
    do t = Math.floor(random() * tones.length);
    while (t === last);
    const end = Math.min(S, at + 4 + Math.floor(random() ** 2 * 38)),
      k = 0.9 + random() * 0.2;
    for (last = t; at < end; at++) {
      const f = 0.93 + 0.14 * random();
      for (let n = 0; n < 3; n++) data[at * 4 + n] = Math.min(255, tones[t][n] * k * f);
      data[at * 4 + 3] = 255;
      mean.add(one.setRGB(data[at * 4] / 255, data[at * 4 + 1] / 255, data[at * 4 + 2] / 255, THREE.SRGBColorSpace));
    }
  }
  const texture = surface(new THREE.DataTexture(data, S, 1), { srgb: true });
  texture.wrapS = THREE.RepeatWrapping;
  return { texture, mean: mean.multiplyScalar(1 / S) };
}

export const SOIL = `
uniform highp sampler2DArray uGroundColour;
uniform highp sampler2DArray uGroundRelief;
uniform sampler2D uStrata;
uniform vec3 uStrataMean;
uniform vec2 uDip;

struct Soil { vec3 colour; vec2 slope; float high; };

// One scan without a visible tile: two shifted copies, swapped by a slow noise, the higher grain winning.
Soil scan(vec2 p, vec2 dx, vec2 dy, float size, float turn, float layer, float swap) {
  float c = cos(turn), s = sin(turn);
  mat2 r = mat2(c, s, -s, c);
  vec2 uv = r * p / size, ux = r * dx / size, uy = r * dy / size;
  // One read takes the even copies, the other the odd ones. So neither moves on while it can be seen.
  float k = swap * 7., i = floor(k), odd = mod(i, 2.), f = abs(odd - (k - i)), w = 0.;
  vec2 a = uv + sin(vec2(3., 7.) * (i + odd)) * vec2(1.7, 2.3), b = uv + sin(vec2(3., 7.) * (i + 1. - odd)) * vec2(1.7, 2.3);
  vec3 colour, t;
  // Only the seam between two copies needs both.
  if (f < .3) { colour = textureGrad(uGroundColour, vec3(a, layer), ux, uy).rgb; t = textureGrad(uGroundRelief, vec3(a, layer), ux, uy).rgb; }
  else if (f > .7) { colour = textureGrad(uGroundColour, vec3(b, layer), ux, uy).rgb; t = textureGrad(uGroundRelief, vec3(b, layer), ux, uy).rgb; }
  else {
    vec3 ra = textureGrad(uGroundRelief, vec3(a, layer), ux, uy).rgb, rb = textureGrad(uGroundRelief, vec3(b, layer), ux, uy).rgb;
    float g = (f - .3) / .4;
    w = clamp(g + (rb.z - ra.z) * 1.4 * g * (1. - g) * 2., 0., 1.); w = w * w * (3. - 2. * w);
    colour = mix(textureGrad(uGroundColour, vec3(a, layer), ux, uy).rgb, textureGrad(uGroundColour, vec3(b, layer), ux, uy).rgb, w);
    t = mix(ra, rb, w);
  }
  // The normal's x runs with u, its y against v.
  vec2 g = (t.xy * 2. - 1.) * vec2(1., -1.);
  return Soil(colour, g * r, t.z);
}
// Only how high the surface is, for the large shapes.
float scanHigh(vec2 p, vec2 dx, vec2 dy, float size, float layer) {
  return textureGrad(uGroundRelief, vec3(p / size, layer), dx / size, dy / size).b;
}
// Bare rock, looked at from three sides. Its two side views follow the sheets of the rock.
void rockAt(vec3 p, vec3 px, vec3 py, vec3 w, float size, float swap, float amount, inout vec3 grain, inout vec3 lean, inout float high) {
  if (amount < .01) return;
  if (w.x > .02) { Soil a = scan(p.zy, px.zy, py.zy, size, 0., 2., swap); a.high *= w.x; grain += amount * w.x * a.colour / vec3(.200, .084, .031); lean += amount * w.x * vec3(0., -a.slope.y, a.slope.x); high += amount * a.high; }
  if (w.z > .02) { Soil b = scan(p.xy, px.xy, py.xy, size, 0., 2., 1. - swap); b.high *= w.z; grain += amount * w.z * b.colour / vec3(.200, .084, .031); lean += amount * w.z * vec3(b.slope.x, -b.slope.y, 0.); high += amount * b.high; }
  if (w.y > .02) { Soil c = scan(p.xz, px.xz, py.xz, size * 1.3, .66, 3., swap); c.high *= w.y; grain += amount * w.y * c.colour / vec3(.119, .060, .031); lean += amount * w.y * vec3(c.slope.x, 0., c.slope.y); high += amount * c.high; }
}
vec3 layersOfRock(float q) { return texture(uStrata, vec2(q, .5)).rgb; }
`;

const PART = `
        if (vPart > .005) {
          float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))), t = (vPart < .5 ? vPart - .01 : vPart - .51) / .48;
          if ((vPart < .5) != (grain < t)) discard;
        }`;

export type TerrainUniforms = {
  uEye: THREE.IUniform<THREE.Vector3>;
  uFocus: THREE.IUniform<THREE.Vector3>;
  uRanges: THREE.IUniform<number[]>;
  uStrata: THREE.IUniform<THREE.DataTexture>;
  uStrataMean: THREE.IUniform<THREE.Color>;
  uDip: THREE.IUniform<THREE.Vector2>;
};

export interface Terrain {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.MeshStandardMaterial>;
  material: THREE.MeshStandardMaterial;
  own: TerrainUniforms;
  make: MakeGround;
  update(camera: THREE.Camera, focus: Point, radius: number, exact?: number): void;
  dispose(): void;
}

export function createTerrain(
  ground: Pick<Ground, 'base' | 'dip'>,
  uniforms: WorldUniforms,
  look: Pick<Look, 'side' | 'reach' | 'slide' | 'defines'>,
): Terrain {
  const SIDE = look.side,
    RANGE = Array.from({ length: LEVELS + 1 }, (_, l) => look.reach[l < 4 ? 0 : l < 5 ? 1 : 2] * 2 ** l);
  const n = SIDE + 1,
    corner = new Uint8Array(n * n * 4),
    index = new Uint16Array(SIDE * SIDE * 6);
  for (let j = 0, o = 0; j < n; j++)
    for (let i = 0; i < n; i++, o += 4) {
      corner[o] = i;
      corner[o + 1] = j;
    }
  for (let j = 0, o = 0; j < SIDE; j++)
    for (let i = 0; i < SIDE; i++) {
      const a = j * n + i;
      index.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], o);
      o += 6;
    }
  const most = 1600,
    nodes = new Float32Array(most * 4);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(corner, 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const node = new THREE.InstancedBufferAttribute(nodes, 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('node', node);

  const tones = strata();
  const own: TerrainUniforms = {
    uEye: { value: new THREE.Vector3() },
    uFocus: { value: new THREE.Vector3() },
    uRanges: { value: RANGE },
    uStrata: { value: tones.texture },
    uStrataMean: { value: tones.mean },
    uDip: { value: new THREE.Vector2(...ground.dip) },
  };
  function make(name: string, shape: boolean, more: Uniforms = {}, defines: Look['defines'] = {}) {
    const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, dithering: true });
    material.name = name;
    material.defines = { ...material.defines, ...look.defines, ...defines };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, own, more);
      if (shape)
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            '#include <common>\nattribute vec4 light; attribute float part; uniform vec3 uHour; varying vec3 vWorld, vLean; varying vec2 vLit; varying float vPart;',
          )
          .replace(
            '#include <beginnormal_vertex>',
            'vec3 objectNormal = normal; vLean = normal; vLit = vec2(dot(light.xyz, uHour), light.w); vPart = part;',
          )
          .replace(
            '#include <begin_vertex>',
            'vec3 transformed = position; vWorld = (modelMatrix * vec4(position, 1.)).xyz;',
          );
      else
        shader.vertexShader = shader.vertexShader
          .replace(
            '#include <common>',
            `#include <common>
        ${HEIGHT}
        attribute vec4 node;                         // x, z, cell, level
        uniform vec3 uEye, uFocus;                   // x, z, height above ground; for the animal how much less it asks for
        uniform float uRanges[${LEVELS + 1}];
        varying vec3 vWorld;`,
          )
          .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
          .replace(
            '#include <begin_vertex>',
            `
        vec2 at = node.xy + position.xy * node.z;
        float away = min(length(vec3(at - uEye.xy, uEye.z)), length(at - uFocus.xy) + uFocus.z);
        float range = uRanges[int(node.w)];
        float slide = clamp((away / range - ${look.slide}) / ${(0.99 - look.slide).toFixed(3)}, 0., 1.);
        at -= mod(position.xy, 2.) * node.z * slide;
        vec3 transformed = vec3(at.x, landHeight(at), at.y);
        vWorld = transformed;`,
          );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\nvarying vec3 vWorld;\n${NOISE}${SKY}${HAZE}${LAND}${SOIL}${PRINTS}${CONTACT}${UNDER}${WET}${STAND}\nfloat landSun; float landOpen; float landWet = 0.;${shape ? 'varying vec3 vLean; varying vec2 vLit; varying float vPart;' : ''}`,
        )
        .replace(
          '#include <map_fragment>',
          `${shape ? PART : ''}
        vec2 p = vWorld.xz, px = dFdx(p), py = dFdy(p);
        float wide = max(length(px), length(py));
        Land land = ${shape ? 'Land(normalize(vLean), vLit.x, vLit.y, vec3(.3, 1., 0.), 0.)' : 'landAt(p, px, py)'};
        float swap = noise1(p * .31) * .7 + noise1(p * 1.3 + 9.) * .3;
        // Soil: gravel on open ground, fine sand where it has gathered.
        float loose = land.cover.r + (noise1(p * 2.7) - .5) * .3;
        // The last storm's sand: in the lee of stones and in hollows, where the sky is partly hidden, and in tongues along its wind.
        if (uDrift.x > 0.) {
          vec2 q = vec2(dot(p, uDrift.zw) * .45, dot(p, vec2(-uDrift.w, uDrift.z)) * 1.5);
          loose += uDrift.x * ((noise1(q + uDrift.y) - .52) * 1.1 + smoothstep(.93, .62, land.open) * (.25 + .8 * noise1(p * .8 - uDrift.y)));
        }
        float sandy = step(.5, loose);
        Soil soil;
        if (loose < .1) soil = scan(p, px, py, 2.48, .4, 0., swap);
        else if (loose > .9) soil = scan(p, px, py, 2.9, 1.9, 1., 1. - swap);
        else {
          Soil gravel = scan(p, px, py, 2.48, .4, 0., swap), sand = scan(p, px, py, 2.9, 1.9, 1., 1. - swap);
          sandy = smoothstep(.25, .75, loose + (sand.high - gravel.high) * .15);
          soil = Soil(mix(gravel.colour, sand.colour, sandy), mix(gravel.slope, sand.slope, sandy), mix(gravel.high, sand.high, sandy));
        }
        soil.slope *= 1.15 - .15 * sandy;

        // The same scans at the size of a slope: they keep far ground from going flat.
        float away = length(vWorld - cameraPosition);
        float mid = scanHigh(p + 7. * noise1(p * .021), px, py, 31., 0.) - .5, big = scanHigh(p.yx + 60. * noise1(p * .003), px.yx, py.yx, 270., 1.) - .5;
        soil.colour *= 1. + mid * mix(.22, .5, smoothstep(.01, .12, wide)) + big * .4;

        vec3 offset = vec3(soil.slope.x, 0., soil.slope.y) * mix(.72, .5, sandy);

        // Bare rock: tilted layers, seen on every steep face and wherever plates of it lie open.
        float bare = land.cover.g;
        float outside = smoothstep(236., 252., max(abs(p.x), abs(p.y)));
        float blade = land.cover.b * outside, crust = land.cover.b * (1. - outside);
        vec3 n = land.normal;
        vec2 strike = vec2(-uDip.y, uDip.x);
        float t = dot(p, uDip), s = dot(p, strike);
        float tilt = vWorld.y + .30 * t;
        float wobble = (noise1(p * .045) - .5) * 2.4 + (noise1(p * .4) - .5) * .5 + (noise1(p * 2.9) - .5) * .16;
        vec3 bands = mix(layersOfRock((tilt + wobble + (soil.high - .5) * .22) / 14.), layersOfRock((tilt + wobble * 5.) / 130. + .37), smoothstep(60., 320., away) * .75 + .12);
        // Thin sheets inside every layer, stains running down across them.
        bands *= .84 + .32 * noise1(vec2(tilt * 5.5 + wobble, s * .21)) * (1. - smoothstep(.05, .3, wide)) + .16 * smoothstep(.05, .3, wide);
        bands *= .88 + .24 * noise1(vec2(s * .11, vWorld.y * .012 + 7.));
        bands = mix(uStrataMean, bands, .82);
        if (bare > .01) {
          #if QUALITY < 2
          vec3 w = max(pow(abs(n), vec3(5.)) - .06, 0.);
#else
          vec3 w = pow(abs(n), vec3(3.));
#endif
          w /= w.x + w.y + w.z;
          // Hard blades: one dark kind of rock, its sheets standing as steep as the blade itself.
          float sheet = mix(tilt, vWorld.y + 1.18 * t, blade);
          vec3 q = vec3(p.x, -sheet, p.y), qx = vec3(px.x, -dFdx(sheet), px.y), qy = vec3(py.x, -dFdy(sheet), py.y);
          // Close by at its true size, from afar the same rock seven times larger.
          vec3 grain = vec3(0.), lean = vec3(0.); float high = 0., far = smoothstep(.015, .12, wide), rest = noise1(p * .3);
          rockAt(q, qx, qy, w, 1.83, rest, 1. - far, grain, lean, high);
          rockAt(q, qx, qy, w, 13.1, rest, far, grain, lean, high);
#if QUALITY > 0
          // Right in front of the eye the scan runs out of grain: the same rock again, four and a half times smaller.
          float close = 1. - smoothstep(.002, .010, wide);
          if (close > .01) {
            vec3 fineGrain = vec3(0.), fineLean = vec3(0.); float fineHigh = 0.;
            rockAt(q + 3.7, qx, qy, w, .41, 1. - rest, close, fineGrain, fineLean, fineHigh);
            grain *= 1. - .6 * close + .6 * fineGrain;
            lean = lean * (1. - .42 * close) + fineLean * .75;
            high += (fineHigh - .5 * close) * .35;
          }
#endif
          vec3 stone = bands * mix(vec3(dot(grain, vec3(.33))), grain, .10);
          stone = mix(stone, vec3(.115, .088, .068) * (.55 + .5 * grain) * (.8 + .4 * noise1(vec2(sheet * .16, s * .02))), blade * .85);
#ifdef BONE
          // Bleached above, stained by the soil below and along its cracks.
          float stain = noise1(vec2(vWorld.x * 1.3 + vWorld.y * .7, vWorld.z * 1.3 - vWorld.y * .9)) * .6 + noise1(vWorld.xz * 5.1 + vWorld.y * 3.) * .4;
          stone = mix(vec3(.43, .372, .285), vec3(.25, .172, .105), smoothstep(.34, .74, stain + .26 * (.5 - n.y))) * (.55 + .5 * dot(grain, vec3(.33)));
#endif
          // Soil keeps lying in the low places and on the flat tops.
          float cover = smoothstep(.93, 1., n.y) * (noise1(p * .7) * .6 + noise1(p * 3.7) * .4) * .55;
          float edge = smoothstep(.26, .56, bare - cover + (high - soil.high) * .4);
          stone *= .70 + .55 * high;                  // dirt sits in the cracks
          soil.colour = mix(soil.colour, stone, edge);
          offset = mix(offset, lean * 1.9, edge);
          soil.high = mix(soil.high, high, edge);
          bare = edge;
        }
        // Pale dried crust in flat hollows, dust of the layers' colour everywhere else.
        soil.colour = mix(soil.colour, soil.colour * vec3(1.12, 1.24, 1.42) + .025, smoothstep(.25, .8, crust + (soil.high - .5) * .4) * (1. - bare) * .7);
        soil.colour = mix(soil.colour, soil.colour * bands / uStrataMean, .25 * (1. - bare));

        // The salt pan: plates a metre and a half wide, their rims pushed up, dust gathered in the middle of each.
        if (land.salt > .01) {
          vec2 q = p * .64 + .5 * vec2(noise1(p * .8), noise1(p * .8 + 31.)), c = floor(q), f = q - c; float one = 9., two = 9.; vec2 to1 = vec2(0.), to2 = vec2(0.);
          for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j)), cell = mod(c + g, 256.), at = g + .15 + .7 * vec2(texelFetch(uNoise, ivec2(cell), 0).r, texelFetch(uNoise, ivec2(mod(cell + 97., 256.)), 0).r) - f; float d = dot(at, at);
            if (d < one) { two = one; to2 = to1; one = d; to1 = at; } else if (d < two) { two = d; to2 = at; }
          }
          vec2 over = normalize(to2 - to1 + 1e-5); float rim = dot(.5 * (to1 + to2), over) / .64 + .05 * (noise1(p * 9.) - .5), near = 1. - smoothstep(.04, .30, wide);
          float ridge = exp(-rim * rim / .006), fine = scanHigh(p, px, py, 1.1, 1.) - .5, old = noise1(p * .11) * .6 + noise1(p * .43) * .4;
          vec3 white = mix(vec3(.60, .535, .455), vec3(.44, .335, .245), smoothstep(.45, .95, old + fine * .5 - ridge * .5 * near)) * (.94 + .22 * fine + .10 * ridge * near);
          float much = smoothstep(.25, .75, land.salt + (soil.high - .5) * .35 + (old - .5) * .3);
          soil.colour = mix(soil.colour, white, much);
          offset = mix(offset, offset * .35 + vec3(over.x, 0., over.y) * ridge * 1.1 * sign(rim) * near * step(.012, abs(rim)), much);
          soil.high = mix(soil.high, .55 + .3 * ridge, much);
        }

        vec4 print = ${shape ? 'vec4(0.)' : 'printsAt(p, vWorld, mix(.72, 1.35, sandy) * (1. - .45 * smoothstep(.2, .7, crust)) * (1. + .8 * soaked(vWorld, .8)))'};
        float keep = 1. - bare * .8;
        n = normalize(n + offset + vec3(print.x, 0., print.y) * keep);
        soil.colour *= 1. + print.z * keep;
        landSun = land.sun * standing(vWorld) * (1. - .92 * printShade * keep);
        landOpen = land.open * (.66 + .34 * smoothstep(.1, .6, soil.high)) * (1. - print.w * keep);
        float under = 1. - hidden(vWorld);
        landOpen *= under;
        // Grains stand in each other's shade when the sun is low.
        landSun *= mix(1., smoothstep(-.05, .16, dot(n, uSunDirection)), .35);
        // And with a low sun behind us we see the lit side of every grain: rough ground glows then far more than a smooth one would.
        if (uGrains > 0.) {
          vec3 toEye = normalize(cameraPosition - vWorld); float here = max(dot(land.normal, uSunDirection), 0.), seen = max(dot(land.normal, toEye), 0.);
          landSun *= 1. + uGrains * 3. * (1. - exp(-max(dot(toEye, uSunDirection) - here * seen, 0.) / max(max(here, seen), .04) / 3.));
        }
        // Where the water reaches: dark, and smooth where a film of it stands between the grains.
        landWet = soaked(vWorld, noise1(p * 2.3) * .6 + (soil.high - .5) * .8 + .2);
        if (landWet > 0.) {
          float even = landWet * (1. - .55 * smoothstep(.35, .75, soil.high)); n = normalize(mix(n, land.normal, even * .75));
          soil.colour *= mix(vec3(1.), mix(vec3(.50, .46, .44), vec3(.58, .56, .54), bare), landWet); landWet = max(even, landWet * bare * .8);
          soil.colour *= mix(vec3(1.), vec3(.42, .50, .46), smoothstep(.02, .45, waterAt(p).x - vWorld.y));   // its bed is dark with silt
        }
        diffuseColor.rgb = soil.colour;`,
        )
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(1., .36, landWet);')
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(n, 0.)).xyz);')
        .replace(
          '#include <lights_fragment_begin>',
          withSun('directLight.color = sunUnder( vWorld.xz, directLight.color ) * landSun;'),
        )
        .replace(
          '#include <aomap_fragment>',
          `
        landOpen *= skyUnder(vWorld.xz);
        reflectedLight.indirectDiffuse *= landOpen;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * (1. - land.open) * .8 * mix(.5, 1., land.sun) * under;
        reflectedLight.indirectSpecular *= landOpen * landOpen * .6; reflectedLight.directSpecular *= 1. - .72 * landWet;`,
        )
        .replace(
          '#include <opaque_fragment>',
          'outgoingLight = inHaze(outgoingLight + (.3 + diffuseColor.rgb) * rimLight(n, vWorld, directLight.color), vWorld);\n#include <opaque_fragment>',
        )
        .replace('uniform vec3 diffuse;', 'uniform vec3 diffuse;\nuniform vec3 uBounce; uniform float uGrains;');
    };
    material.customProgramCacheKey = () => name;
    return material;
  }
  const material = make('valley ground', false);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'ground';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;

  const spans = new Map<string, [number, number]>();
  function span(level: number, x: number, z: number, size: number) {
    const key = `${level},${x},${z}`;
    let s = spans.get(key);
    if (!s) {
      let lo = 1e9,
        hi = -1e9;
      for (let j = 0; j <= 10; j++)
        for (let i = 0; i <= 10; i++) {
          const h = ground.base(x + (i * size) / 10, z + (j * size) / 10);
          if (h < lo) lo = h;
          if (h > hi) hi = h;
        }
      const slack = (hi - lo) * 0.3 + 0.3;
      if (spans.size > 20000) spans.delete(spans.keys().next().value!);
      spans.set(key, (s = [lo - slack, hi + slack]));
    }
    return s;
  }

  const frustum = new THREE.Frustum(),
    matrix = new THREE.Matrix4(),
    box = new THREE.Box3();
  let count = 0;
  function gap(x: number, z: number, size: number, px: number, pz: number) {
    const dx = Math.max(x - px, 0, px - x - size),
      dz = Math.max(z - pz, 0, pz - z - size);
    return dx * dx + dz * dz;
  }
  function pick(level: number, x: number, z: number) {
    const size = PATCH * 2 ** level,
      cell = size / SIDE,
      eye = own.uEye.value,
      focus = own.uFocus.value;
    const [lo, hi] = span(level, x, z, size);
    box.min.set(x, lo, z);
    box.max.set(x + size, hi, z + size);
    if (!frustum.intersectsBox(box)) return;
    if (level > 0) {
      const away = Math.min(
        Math.sqrt(gap(x, z, size, eye.x, eye.y) + eye.z * eye.z),
        Math.sqrt(gap(x, z, size, focus.x, focus.y)) + focus.z,
      );
      if (away < RANGE[level - 1]) {
        const h = size / 2;
        pick(level - 1, x, z);
        pick(level - 1, x + h, z);
        pick(level - 1, x, z + h);
        pick(level - 1, x + h, z + h);
        return;
      }
    }
    if (count < most) {
      nodes[count * 4] = x;
      nodes[count * 4 + 1] = z;
      nodes[count * 4 + 2] = cell;
      nodes[count * 4 + 3] = level;
      count++;
    }
  }

  const order: { at: number; far: number }[] = [],
    sorted = new Float32Array(most * 4);
  function nearestFirst() {
    const { x, y } = own.uEye.value;
    order.length = count;
    for (let i = 0; i < count; i++) {
      const o = i * 4,
        half = (nodes[o + 2] * SIDE) / 2,
        dx = nodes[o] + half - x,
        dz = nodes[o + 1] + half - y;
      (order[i] ??= { at: 0, far: 0 }).at = o;
      order[i].far = dx * dx + dz * dz;
    }
    order.sort((a, b) => a.far - b.far);
    for (let i = 0; i < count; i++) {
      const o = order[i].at;
      for (let k = 0; k < 4; k++) sorted[i * 4 + k] = nodes[o + k];
    }
    nodes.set(count * 4 < sorted.length ? sorted.subarray(0, count * 4) : sorted);
  }

  const lastMatrix = new Float64Array(16);
  let hasLast = false,
    lastEx = 0,
    lastEy = 0,
    lastEz = 0,
    lastFx = 0,
    lastFz = 0,
    lastRadius = 0,
    lastExact: number | undefined;

  return {
    mesh,
    material,
    own,
    make,
    update(camera, focus, radius, exact) {
      camera.updateMatrixWorld();
      const e = camera.matrixWorld.elements;
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const m = matrix.elements;
      if (
        hasLast &&
        e[12] === lastEx &&
        e[13] === lastEy &&
        e[14] === lastEz &&
        focus.x === lastFx &&
        focus.z === lastFz &&
        radius === lastRadius &&
        exact === lastExact
      ) {
        let same = true;
        for (let i = 0; i < 16; i++)
          if (m[i] !== lastMatrix[i]) {
            same = false;
            break;
          }
        if (same) return;
      }
      hasLast = true;
      lastEx = e[12];
      lastEy = e[13];
      lastEz = e[14];
      lastFx = focus.x;
      lastFz = focus.z;
      lastRadius = radius;
      lastExact = exact;
      for (let i = 0; i < 16; i++) lastMatrix[i] = m[i];
      own.uEye.value.set(e[12], e[14], Math.max(0, e[13] - ground.base(e[12], e[14])));
      own.uFocus.value.set(focus.x, focus.z, exact ? RANGE[0] * look.slide - exact : 3 + radius * 1.3);
      frustum.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth);
      count = 0;
      const top = PATCH * 2 ** LEVELS;
      for (let z = -4096; z < 4096; z += top) for (let x = -4096; x < 4096; x += top) pick(LEVELS, x, z);
      nearestFirst();
      geometry.instanceCount = count;
      node.clearUpdateRanges();
      node.addUpdateRange(0, count * 4);
      node.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      tones.texture.dispose();
    },
  };
}

export function createShade(ground: Pick<Ground, 'base'>, S: number): Shade {
  const WIDE = 16,
    ACROSS = 8,
    side = S / ACROSS,
    cell = 128 / S,
    n = side + 1,
    all = ACROSS * ACROSS;
  const position = new Float32Array(all * n * n * 3),
    index = new Uint32Array(S * S * 6),
    lies = new Int32Array(all * 2).fill(1e6);
  for (let q = 0, o = 0; q < all; q++)
    for (let j = 0; j < side; j++)
      for (let i = 0; i < side; i++) {
        const a = q * n * n + j * n + i;
        index.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], o);
        o += 6;
      }
  const geometry = new THREE.BufferGeometry(),
    points = new THREE.BufferAttribute(position, 3).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', points);
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.setDrawRange(0, 0);
  function lay(q: number, a: number, b: number) {
    lies[q * 2] = a;
    lies[q * 2 + 1] = b;
    for (let j = 0, o = q * n * n * 3; j < n; j++)
      for (let i = 0; i < n; i++, o += 3) {
        const x = a * WIDE + i * cell,
          z = b * WIDE + j * cell;
        let h = 1e9;
        for (let v = -1; v <= 1; v++)
          for (let u = -1; u <= 1; u++) h = Math.min(h, ground.base(x + u * cell * 0.5, z + v * cell * 0.5));
        position[o] = x;
        position[o + 1] = h - 0.07;
        position[o + 2] = z;
      }
    points.addUpdateRange(q * n * n * 3, n * n * 3);
    points.needsUpdate = true;
  }
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }),
  ) as Shade;
  mesh.name = 'shade of the land';
  mesh.layers.set(1);
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.onBeforeShadow = () => geometry.setDrawRange(0, Infinity);
  mesh.onAfterShadow = () => geometry.setDrawRange(0, 0);
  const wrap = (v: number) => ((v % ACROSS) + ACROSS) % ACROSS;
  let ax = 1e9,
    az = 1e9;
  function follow(x: number, z: number, most?: number) {
    const u = Math.floor(x / WIDE),
      v = Math.floor(z / WIDE),
      under = wrap(v) * ACROSS + wrap(u);
    most ??= lies[under * 2] === u && lies[under * 2 + 1] === v ? 1 : all;
    if (Math.abs(x / WIDE - ax) > 0.8) ax = Math.round(x / WIDE);
    if (Math.abs(z / WIDE - az) > 0.8) az = Math.round(z / WIDE);
    let best = -1,
      near = 1e9,
      ba = 0,
      bb = 0;
    do {
      best = -1;
      near = 1e9;
      for (let b = az - ACROSS / 2; b < az + ACROSS / 2; b++)
        for (let a = ax - ACROSS / 2; a < ax + ACROSS / 2; a++) {
          const q = wrap(b) * ACROSS + wrap(a);
          if (lies[q * 2] === a && lies[q * 2 + 1] === b) continue;
          const d = Math.hypot((a + 0.5) * WIDE - x, (b + 0.5) * WIDE - z);
          if (d < near) {
            near = d;
            best = q;
            ba = a;
            bb = b;
          }
        }
      if (best >= 0) lay(best, ba, bb);
    } while (best >= 0 && --most > 0);
  }
  follow(0, 0);
  mesh.follow = follow;
  return mesh;
}
