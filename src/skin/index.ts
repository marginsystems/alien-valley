import { sent, thrift } from '../animal/thrift.ts';
import * as T from 'three';
import { fitBody, legLength, SPOTS, CELLS } from './fit.ts';
import { reliefMap, askReliefs, noiseBlock, TILE, STEEP } from './maps.ts';
import {
  skinVertexPars,
  skinVertexNormal,
  jigglePars,
  jiggle,
  worldPars,
  skyPars,
  skinPars,
  skinSurface,
  skinLights,
  skinSky,
  haze,
  lamp,
  lampEnd,
  scan,
  scanPars,
  splitShadow,
} from './shader.ts';
import { createEye } from './eye.ts';
import { faceUniforms } from './face.ts';
import { surfaces } from './surface.ts';
import type { WorldLight } from '../world/types.ts';
import type { Fitted, Skin, SkinOptions } from './types.ts';

const PATTERNS: string[] = [
  'plain',
  'patches',
  'stripes',
  'spots',
  'saddle',
  'rings',
  'bands',
  'eyespots',
  'rosettes',
  'network',
];
const FOLDS = { hide: [4.2, 0.9, 0.3], scales: [3.4, 0.4, 0], smooth: [5.5, 0.75, 0.3] };

const texture = (
  data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>,
  width: number,
  height: number,
  format: T.PixelFormat,
  type: T.TextureDataType,
  internal: T.PixelFormatGPU,
) => {
  const t = new T.DataTexture(data, width, height, format, type);
  t.internalFormat = internal;
  t.minFilter = t.magFilter = T.NearestFilter;
  t.generateMipmaps = false;
  t.unpackAlignment = 1;
  t.needsUpdate = true;
  return t;
};
const bare = {
  fit: texture(new Float32Array([0, 0, 1, 1]), 1, 1, T.RGBAFormat, T.FloatType, 'RGBA32F'),
  four: texture(new Uint32Array(4), 1, 1, T.RGBAIntegerFormat, T.UnsignedIntType, 'RGBA32UI'),
  one: texture(new Uint32Array(1), 1, 1, T.RedIntegerFormat, T.UnsignedIntType, 'R32UI'),
};

const plainNumbers = (a?: T.BufferAttribute | T.InterleavedBufferAttribute) => {
  if (!a?.normalized) return a?.array;
  const top = 1 / (2 ** (a.array.BYTES_PER_ELEMENT * 8) - 1);
  return Float32Array.from(a.array, (v) => v * top);
};

const LAMPS = new Map<string | undefined, number>([
  ['grazer', 1],
  ['giant', 0.85],
]);

export function createSkin({ plan, light = {}, renderer, laid, twin }: SkinOptions): Skin {
  laid ??= twin?.laid;
  const look = plan.skin,
    kind = ['hide', 'scales', 'smooth'].includes(look.kind) ? look.kind : 'hide',
    map = kind === 'smooth' ? 'smooth' : 'hide';
  const given = <K extends keyof WorldLight>(name: K, value: WorldLight[K]['value']) =>
    (light[name] || { value }) as WorldLight[K];
  const world = {
    sunDirection: given('sunDirection', new T.Vector3(0.4, 0.5, 0.3).normalize()),
    skyColor: given('skyColor', new T.Color(0.35, 0.45, 0.6)),
    groundColor: given('groundColor', new T.Color(0.22, 0.17, 0.12)),
    hazeColor: given('hazeColor', new T.Color(0.6, 0.65, 0.7)),
    hazeDensity: given('hazeDensity', 0),
  };
  const noise = noiseBlock(),
    color = (hex: string | undefined, other: string) => ({ value: new T.Color(hex || other) }),
    luck = ((look.seed! | 0) * 0.6180339887) % 1,
    dice = (n: number) => (luck * (n * 37 + 11)) % 1;
  const face = faceUniforms(plan),
    closure = { value: 0 };
  const uniforms = {
    ...face.uniforms,
    ...world,
    skinNoise: { value: noise },
    skinMap: { value: renderer ? reliefMap(renderer, map) : null },
    skinMapSize: { value: new T.Vector4(TILE[map], STEEP[map], surfaces[look.surface!] ?? 0, 0) },
    skinDisplay: color(look.display, look.mark || '#ab6428'),
    skinBase: color(look.base, '#7a6a58'),
    skinBack: color(look.back, '#4b4036'),
    skinBelly: color(look.belly, '#b3a48c'),
    skinMark: color(look.mark, '#2c241d'),
    skinHorn: color(look.horn, '#6f624f'),
    skinHead: { value: new T.Vector2(plan.head?.length || 0.4, plan.head?.broad || 0.5) },
    skinLook: {
      value: new T.Vector4(look.grain || 0.015, look.patternScale || 0.2, look.contrast ?? 0.5, look.dust ?? 0.4),
    },
    skinBody: {
      value: new T.Vector4(
        plan.height || 1,
        Math.max(0, PATTERNS.indexOf((look.motif ?? look.pattern)!)),
        luck,
        (luck * 7.13) % 1,
      ),
    },
    skinStyle: {
      value: new T.Vector4(1.15 - 0.5 * dice(1), 0.35 + 0.9 * dice(1), 0.8 + 0.5 * dice(2), 0.3 + 0.7 * dice(3)),
    },
    skinFolds: { value: FOLDS[kind][2] * (1 + 0.4 * T.MathUtils.smoothstep(plan.height || 1, 1.5, 5)) },
    skinLegs: {
      value: new T.Vector2(
        ...((plan.form === 'crab'
          ? [0.6 + 0.35 * dice(4), 1]
          : kind === 'scales'
            ? [0.25 + 0.5 * dice(4), 0.6]
            : [0.1 + 0.45 * dice(4), 0.12]) as [number, number]),
      ),
    },
    skinLamp: { value: new T.Vector4(look.lamps ?? LAMPS.get(plan.form) ?? 0, luck * 40, luck, 0) },
    skinScan: { value: new T.Vector4(0, 0, 0.05, 0.5) },
    skinJiggle: { value: new T.Vector3() },
    skinFit: { value: bare.fit },
    scaleSpots: { value: bare.four },
    scaleLists: { value: bare.four },
    scaleShift: { value: bare.one },
    scaleGrid: { value: new T.Vector4() },
    scaleDims: { value: [0, 0, 0, 0] },
    scaleSpan: { value: new T.Vector4() },
  };

  const material = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0, ior: 1.45 });
  material.name = 'skin ' + kind;
  if (kind === 'smooth') {
    material.clearcoat = 1;
    material.clearcoatRoughness = 0.2;
  }
  material.defines = {
    ...material.defines,
    FOLD_LONG: FOLDS[kind][0].toFixed(2),
    FOLD_DEEP: FOLDS[kind][1].toFixed(2),
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\n' + skinVertexPars)
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n' + skinVertexNormal)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + jiggle);
    shader.fragmentShader = splitShadow(shader.fragmentShader, T.ShaderChunk)
      .replace('#include <common>', '#include <common>\n' + worldPars + scanPars + skinPars(kind))
      .replace('#include <color_fragment>', skinSurface)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = skRough;')
      .replace(
        '#include <normal_fragment_maps>',
        `normal = skNormal; { float away = dot(transformNormalByInverseViewMatrix(skFlat, viewMatrix), sunDirection); skReach = sunDirection * skinBody.x * max(.022 * skSoft, .09 * skThin) * smoothstep(.12, -.12, away); }`,
      )
      .replace(
        '#include <clearcoat_normal_fragment_begin>',
        '#ifdef USE_CLEARCOAT\n vec3 clearcoatNormal = normalize(mix(skFlat, skNormal, .8));\n#endif',
      )
      .replace(
        '#include <lights_physical_pars_fragment>',
        '#include <lights_physical_pars_fragment>\n' + skyPars + skinLights,
      )
      .replace(
        '#include <lights_physical_fragment>',
        `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat = clamp(skCoat + skWet, 0., 1.); float film = mix(.36, .16, material.clearcoat); film *= film; material.clearcoatRoughness = clamp(sqrt(sqrt(film * film + skLost)) + geometryRoughness, .08, 1.);
        #endif`,
      )
      .replace('#include <lights_fragment_maps>', skinSky)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + lamp + scan + haze)
      .replace('#include <dithering_fragment>', '#include <dithering_fragment>' + lampEnd);
  };
  material.customProgramCacheKey = () => 'alien skin ' + kind;

  const depth = new T.MeshDepthMaterial();
  depth.name = 'skin shadow';
  depth.onBeforeCompile = (shader) => {
    shader.uniforms.skinJiggle = uniforms.skinJiggle;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 part;\n' + jigglePars)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + jiggle);
  };
  depth.customProgramCacheKey = () => 'alien skin shadow';

  const fits: Skin['fits'] = twin?.fits ?? new Map<T.BufferAttribute | T.InterleavedBufferAttribute, Fitted>();
  let worn: T.BufferAttribute | T.InterleavedBufferAttribute | null = null;
  function fit(geometry: T.BufferGeometry, made = laid) {
    const body0 = geometry.attributes.position;
    let f = fits.get(body0);
    if (!f) {
      const a = (name: string) => plainNumbers(geometry.attributes[name]),
        body: Fitted['body'] =
          made?.vertices === geometry.attributes.position.count
            ? made
            : fitBody(
                {
                  position: a('position')!,
                  normal: a('normal')!,
                  index: geometry.index?.array,
                  tone: a('tone'),
                  part: a('part'),
                  grain: a('grain'),
                },
                { ...look, kind, face: plan.head?.length, leg: legLength(plan) },
              );
      const width = Math.min(2048, body.vertices),
        height = Math.ceil(body.vertices / width),
        data = new Float32Array(width * height * 4);
      data.set(body.data!);
      f = { fit: texture(data, width, height, T.RGBAFormat, T.FloatType, 'RGBA32F'), body } as Fitted;
      const s = body.scales;
      if (s) {
        f.spots = texture(s.spots, SPOTS, s.rows, T.RGBAIntegerFormat, T.UnsignedIntType, 'RGBA32UI');
        f.lists = texture(s.lists, CELLS, s.slots / CELLS, T.RGBAIntegerFormat, T.UnsignedIntType, 'RGBA32UI');
        f.shift = texture(s.shift, CELLS, s.shift.length / CELLS, T.RedIntegerFormat, T.UnsignedIntType, 'R32UI');
        f.grid = [s.low[0], s.low[1], s.low[2], 1 / s.cell];
        f.dims = [s.dims[0], s.dims[1], s.slots, s.shifts];
        f.span = [0, 1, 2].map((m) => (s.high[m] - s.low[m]) / 65535).concat(s.big / 65535);
      }
      f.bytes = data.byteLength + (s ? s.spots.byteLength + s.lists.byteLength + s.shift.byteLength : 0);
      if (thrift.on) {
        for (const k of ['fit', 'spots', 'lists', 'shift'] as const) if (f[k]) sent(f[k]);
        body.data = body.scales = null;
      }
      fits.set(body0, f);
    }
    if (worn !== body0) {
      worn = body0;
      uniforms.skinFit.value = f.fit;
      if (f.spots) {
        uniforms.scaleSpots.value = f.spots;
        uniforms.scaleLists.value = f.lists!;
        uniforms.scaleShift.value = f.shift!;
        uniforms.scaleGrid.value.fromArray(f.grid!);
        uniforms.scaleDims.value = f.dims!;
        uniforms.scaleSpan.value.fromArray(f.span!);
      }
    }
    return f;
  }
  material.onBeforeRender = (r, scene, camera, geometry, object) => {
    if (!uniforms.skinMap.value) uniforms.skinMap.value = reliefMap(r, map);
    fit(geometry);
    if (!object.customDepthMaterial) object.customDepthMaterial = depth;
  };

  const eye = createEye({ plan, uniforms: { ...world, eyeClosure: closure }, noise }),
    target = new T.Vector3();
  return {
    material,
    eye,
    depth,
    fit,
    fits,
    kind,
    laid,
    face: face.set,
    scan: uniforms.skinScan.value,
    ready(geometry: T.BufferGeometry) {
      const f = fit(geometry);
      if (renderer) for (const k of ['fit', 'spots', 'lists', 'shift'] as const) if (f[k]) renderer.initTexture(f[k]);
    },
    update(dt: number, { jiggle, blink = 0 }: { jiggle?: T.Vector3; blink?: number } = {}) {
      uniforms.skinLamp.value.y += dt;
      uniforms.skinJiggle.value.copy(jiggle ?? target);
      closure.value = Math.sin(Math.PI * Math.min(1, blink)) ** 1.5;
    },
    dispose() {
      material.dispose();
      depth.dispose();
      eye.dispose();
      worn = null;
      if (!twin) {
        for (const f of fits.values()) for (const k of ['fit', 'spots', 'lists', 'shift'] as const) f[k]?.dispose();
        fits.clear();
      }
    },
  };
}
createSkin.ahead = ({ renderer }: { renderer: T.WebGLRenderer }) => askReliefs(renderer);
