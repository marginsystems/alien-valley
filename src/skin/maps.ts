import * as T from 'three';
import { seeded } from './fit.ts';

type ReliefKind = 'hide' | 'smooth';

interface Relief {
  across: number;
  steep: number;
  body: string;
}

interface ReliefPlan {
  camera: T.OrthographicCamera;
  scene: T.Scene;
  sheet: T.Mesh<T.PlaneGeometry, T.Material>;
  rough: T.WebGLRenderTarget;
  done: T.WebGLRenderTarget;
  first: T.ShaderMaterial;
  second: T.ShaderMaterial;
}

const noise = `
uvec3 pcg(uvec3 v) { v = v * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return v; }
vec3 rnd(vec2 cell, vec2 period, float salt) { cell = mod(cell, period); return vec3(pcg(uvec3(uint(cell.x), uint(cell.y), uint(salt)))) / 4294967295.; }
float perlin(vec2 p, vec2 period, float salt) {
  vec2 i = floor(p), f = p - i, u = f * f * f * (f * (f * 6. - 15.) + 10.); float v[4];
  for (int k = 0; k < 4; k++) { vec2 o = vec2(k & 1, k >> 1); float a = rnd(i + o, period, salt).x * 6.2831853; v[k] = dot(vec2(cos(a), sin(a)), f - o); }
  return mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y) * 1.45;
}
// Distance to the nearest point, distance to the border of its cell, and two random numbers of the cell.
vec4 cells(vec2 p, vec2 period, float loose, float salt) {
  vec2 i = floor(p), f = p - i, at = vec2(0.), to = vec2(0.); float best = 9.; vec3 who = vec3(0.);
  for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); vec3 h = rnd(i + o, period, salt); vec2 r = o + .5 + (h.xy - .5) * loose - f; float d = dot(r, r); if (d < best) { best = d; to = r; at = o; who = h; } }
  float rim = 9.;
  for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 o = at + vec2(x, y); vec2 r = o + .5 + (rnd(i + o, period, salt).xy - .5) * loose - f; if (dot(to - r, to - r) > 1e-5) rim = min(rim, dot(.5 * (to + r), normalize(r - to))); }
  return vec4(sqrt(best), rim, who.z, fract(who.x * 7.31 + who.y * 3.17));
}`;

const reliefs: Record<ReliefKind, Relief> = {
  hide: {
    across: 20,
    steep: 150,
    body: `
    float groove(float d, float w) { d /= w; return 1. / (1. + d * d * (1. + d * d)); }
    float relief(vec2 uv) {
      vec2 q1 = vec2(perlin(uv * 9., vec2(9.), 1.), perlin(uv * 9., vec2(9.), 2.)), q2 = vec2(perlin(uv * 31., vec2(31.), 3.), perlin(uv * 31., vec2(31.), 4.)), q3 = vec2(perlin(uv * 90., vec2(90.), 7.), perlin(uv * 90., vec2(90.), 8.));
      vec2 p = uv + .030 * q1 + .0085 * q2 + .0016 * q3;
      float strong = smoothstep(-.5, .5, perlin(uv * 5., vec2(5.), 5.)), other = smoothstep(-.45, .5, perlin(uv * 7., vec2(7.), 6.));
      vec4 a = cells(p * 22., vec2(22.), .95, 11.), b = cells(p * 53. + .3 * a.zw, vec2(53.), .95, 12.), c = cells(p * 128., vec2(128.), .95, 13.);
      float ga = mix(.25, 1., smoothstep(-.35, .3, perlin(p * 24., vec2(24.), 14.))) * mix(.55, 1., strong), gb = mix(.12, 1., smoothstep(-.2, .4, perlin(p * 40., vec2(40.), 15.))) * mix(.45, 1., other);
      float h = -.46 * ga * groove(a.y, .05) - .2 * ga * groove(a.y, .19) - .25 * gb * groove(b.y, .085) - .1 * gb * groove(b.y, .26) - .07 * groove(c.y, .16) * mix(.4, 1., other);
      // Long wrinkles, where slow noise crosses zero.
      for (int k = 0; k < 3; k++) {
        float f = float(k), n = k == 0 ? 5. : k == 1 ? 8. : 13., v = perlin(p * n + .07 * q2, vec2(n), 20. + f), g = length(vec2(perlin(p * n + .07 * q2 + vec2(.02, 0.), vec2(n), 20. + f), perlin(p * n + .07 * q2 + vec2(0., .02), vec2(n), 20. + f)) - v) / .02;
        float d = abs(v) / max(g, .35) / n, there = smoothstep(-.1, .35, perlin(uv * (n + 2.), vec2(n + 2.), 24. + f)); // in tiles
        h -= there * (k == 0 ? .5 : k == 1 ? .4 : .3) * (.7 * groove(d, .0026) + .3 * groove(d, .010));
      }
      h += .10 * (a.z - .5) * smoothstep(0., .3, a.y) + .05 * (b.z - .5) * smoothstep(0., .3, b.y) + .08 * perlin(uv * 11., vec2(11.), 30.) + .035 * perlin(uv * 160., vec2(160.), 31.);
      return clamp(.86 + h, 0., 1.);
    }`,
  },
  smooth: {
    across: 24,
    steep: 130,
    body: `
    float relief(vec2 uv) {
      vec2 p = uv * 24. + .3 * vec2(perlin(uv * 12., vec2(12.), 41.), perlin(uv * 12., vec2(12.), 42.));
      vec4 fine = cells(p * 5., vec2(120.), .9, 43.);
      float skin = .10 * pow(smoothstep(0., .4, fine.y), .6) + .05 * (1. - fine.x), h = .2 + skin + .06 * perlin(uv * 16., vec2(16.), 45.);
      float warts = 0.;
      for (int k = 0; k < 3; k++) {
        float n = k == 0 ? 6. : k == 1 ? 12. : 24.; vec4 w = cells(uv * n + (k == 2 ? .25 : .12) * vec2(perlin(uv * n * 2., vec2(n * 2.), 50.), perlin(uv * n * 2., vec2(n * 2.), 51.)), vec2(n), .8, 46. + float(k));
        float there = smoothstep(k == 0 ? .55 : .42, k == 0 ? .75 : .6, w.z), r = mix(.2, .46, w.w) * (k == 0 ? .7 : 1.), x = w.x / r, dome = pow(max(0., 1. - x * x), .75), pore = 1. - smoothstep(0., .22, x);
        warts = max(warts, there * (dome - .16 * pore * w.w) * r * (k == 0 ? 1.5 : k == 1 ? .95 : .5));
      }
      return clamp(h + warts * .95 * (1. - .35 * skin * 4.) + skin * warts * .8, 0., 1.);
    }`,
  },
};

const kept = new WeakMap<T.WebGLRenderer, Partial<Record<ReliefKind, T.Texture>>>();
export const TILE = Object.fromEntries(Object.entries(reliefs).map(([k, r]) => [k, r.across])) as Record<
  ReliefKind,
  number
>;
export const STEEP = Object.fromEntries(Object.entries(reliefs).map(([k, r]) => [k, r.steep])) as Record<
  ReliefKind,
  number
>;

const plans = new WeakMap<T.WebGLRenderer, Partial<Record<ReliefKind, ReliefPlan>>>();
function planOf(renderer: T.WebGLRenderer, kind: ReliefKind, size: number) {
  if (!plans.has(renderer)) plans.set(renderer, {});
  const own = plans.get(renderer)!,
    relief = reliefs[kind];
  if (own[kind]) return own[kind];
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1),
    scene = new T.Scene(),
    sheet = new T.Mesh<T.PlaneGeometry, T.Material>(new T.PlaneGeometry(2, 2)),
    vertexShader = 'varying vec2 at; void main() { at = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  sheet.frustumCulled = false;
  scene.add(sheet);
  const rough = new T.WebGLRenderTarget(size, size, {
    type: T.FloatType,
    format: T.RedFormat,
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    depthBuffer: false,
  });
  const done = new T.WebGLRenderTarget(size, size, {
    type: T.UnsignedByteType,
    minFilter: T.LinearMipmapLinearFilter,
    magFilter: T.LinearFilter,
    wrapS: T.RepeatWrapping,
    wrapT: T.RepeatWrapping,
    generateMipmaps: true,
    anisotropy: Math.min(16, renderer.capabilities.getMaxAnisotropy()),
    depthBuffer: false,
  });
  const first = new T.ShaderMaterial({
    vertexShader,
    fragmentShader: `varying vec2 at;\n${noise}\n${relief.body}\nvoid main() { gl_FragColor = vec4(relief(at), 0., 0., 1.); }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const second = new T.ShaderMaterial({
    uniforms: { map: { value: rough.texture } },
    vertexShader,
    fragmentShader: `varying vec2 at; uniform sampler2D map;
    float h(ivec2 p) { return texelFetch(map, (p + ${size}) % ${size}, 0).r; }
    void main() {
      ivec2 p = ivec2(at * ${size}.); float k = ${size}. / 8. / ${relief.steep.toFixed(1)};
      vec2 d = k * vec2(h(p + ivec2(1, 1)) + 2. * h(p + ivec2(1, 0)) + h(p + ivec2(1, -1)) - h(p + ivec2(-1, 1)) - 2. * h(p + ivec2(-1, 0)) - h(p + ivec2(-1, -1)), h(p + ivec2(1, 1)) + 2. * h(p + ivec2(0, 1)) + h(p + ivec2(-1, 1)) - h(p + ivec2(1, -1)) - 2. * h(p + ivec2(0, -1)) - h(p + ivec2(-1, -1)));
      d = clamp(d, -1., 1.); vec2 grit = (fract(52.9829189 * fract(vec2(dot(vec2(p), vec2(.06711056, .00583715)), dot(vec2(p.yx), vec2(.06711056, .00583715))))) - .5) / 255.;
      gl_FragColor = vec4(.5 + d * (127. / 255.) + grit + .5 / 255., h(p), min(1., dot(d, d) * 4.));
    }`,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  return (own[kind] = { camera, scene, sheet, rough, done, first, second });
}
export function askReliefs(renderer: T.WebGLRenderer, size = 1024): void {
  const before = renderer.getRenderTarget();
  for (const kind in reliefs) {
    const p = planOf(renderer, kind as ReliefKind, size);
    for (const [material, target] of [
      [p.first, p.rough],
      [p.second, p.done],
    ] as const) {
      p.sheet.material = material;
      renderer.setRenderTarget(target);
      renderer.compile(p.scene, p.camera);
    }
  }
  renderer.setRenderTarget(before);
}
export function reliefMap(renderer: T.WebGLRenderer, kind: ReliefKind, size = 1024): T.Texture {
  if (!kept.has(renderer)) kept.set(renderer, {});
  const own = kept.get(renderer)!;
  if (own[kind]) return own[kind];
  const { camera, scene, sheet, rough, done, first, second } = planOf(renderer, kind, size);
  delete plans.get(renderer)![kind];
  const before = renderer.getRenderTarget(),
    clear = renderer.autoClear,
    xr = renderer.xr.enabled;
  renderer.autoClear = true;
  renderer.xr.enabled = false;
  sheet.material = first;
  renderer.setRenderTarget(rough);
  renderer.render(scene, camera);
  sheet.material = second;
  renderer.setRenderTarget(done);
  renderer.render(scene, camera);
  renderer.setRenderTarget(before);
  renderer.autoClear = clear;
  renderer.xr.enabled = xr;
  rough.dispose();
  first.dispose();
  second.dispose();
  sheet.geometry.dispose();
  done.texture.name = 'skin ' + kind;
  return (own[kind] = done.texture);
}

let block: T.Data3DTexture | null = null;
export function noiseBlock(size = 48): T.Data3DTexture {
  if (block) return block;
  const random = seeded(4711),
    data = new Uint8Array(size ** 3 * 4);
  const lattice = (n: number) => {
    const v = new Float32Array(n ** 3 * 3);
    for (let i = 0; i < n ** 3; i++) {
      const z = random() * 2 - 1,
        a = random() * Math.PI * 2,
        r = Math.sqrt(1 - z * z);
      v[i * 3] = r * Math.cos(a);
      v[i * 3 + 1] = r * Math.sin(a);
      v[i * 3 + 2] = z;
    }
    return v;
  };
  const cloud = (n: number, g: Float32Array, x: number, y: number, z: number) => {
    const i = Math.floor(x),
      j = Math.floor(y),
      k = Math.floor(z),
      u = x - i,
      v = y - j,
      w = z - k,
      s = (t: number) => t * t * t * (t * (t * 6 - 15) + 10),
      a = s(u),
      b = s(v),
      c = s(w);
    const at = (p: number, q: number, r: number) => {
        const e = (((i + p) % n) + n * (((j + q) % n) + n * ((k + r) % n))) * 3;
        return g[e] * (u - p) + g[e + 1] * (v - q) + g[e + 2] * (w - r);
      },
      m = (p: number, q: number, t: number) => p + (q - p) * t;
    return m(
      m(m(at(0, 0, 0), at(1, 0, 0), a), m(at(0, 1, 0), at(1, 1, 0), a), b),
      m(m(at(0, 0, 1), at(1, 0, 1), a), m(at(0, 1, 1), at(1, 1, 1), a), b),
      c,
    );
  };
  const A = lattice(4),
    A2 = lattice(8),
    B = lattice(4),
    B2 = lattice(8),
    F = lattice(12),
    F2 = lattice(24),
    n = 6,
    spots = Float32Array.from({ length: n ** 3 * 3 }, () => 0.5 + (random() - 0.5) * 0.75);
  const byte = (x: number) => Math.max(0, Math.min(255, Math.round((x * 0.5 + 0.5) * 255)));
  let o = 0;
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const p = x / size,
          q = y / size,
          r = z / size;
        data[o++] = byte(1.5 * cloud(4, A, p * 4, q * 4, r * 4) + 0.7 * cloud(8, A2, p * 8, q * 8, r * 8));
        data[o++] = byte(1.5 * cloud(4, B, p * 4, q * 4, r * 4) + 0.7 * cloud(8, B2, p * 8, q * 8, r * 8));
        let best = 9;
        const i = Math.floor(p * n),
          j = Math.floor(q * n),
          k = Math.floor(r * n);
        for (let c = -1; c <= 1; c++)
          for (let b = -1; b <= 1; b++)
            for (let a = -1; a <= 1; a++) {
              const e = (((i + a + n) % n) + n * (((j + b + n) % n) + n * ((k + c + n) % n))) * 3,
                dx = i + a + spots[e] - p * n,
                dy = j + b + spots[e + 1] - q * n,
                dz = k + c + spots[e + 2] - r * n,
                d = dx * dx + dy * dy + dz * dz;
              if (d < best) best = d;
            }
        data[o++] = Math.min(255, Math.round(Math.sqrt(best) * 230));
        data[o++] = byte(1.5 * cloud(12, F, p * 12, q * 12, r * 12) + 0.8 * cloud(24, F2, p * 24, q * 24, r * 24));
      }
  block = new T.Data3DTexture(data, size, size, size);
  block.format = T.RGBAFormat;
  block.type = T.UnsignedByteType;
  block.wrapS = block.wrapT = block.wrapR = T.RepeatWrapping;
  block.minFilter = T.LinearMipmapLinearFilter;
  block.magFilter = T.LinearFilter;
  block.generateMipmaps = true;
  block.unpackAlignment = 1;
  block.needsUpdate = true;
  block.name = 'skin noise';
  return block;
}
