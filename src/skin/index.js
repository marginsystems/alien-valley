// Skin for animals grown by code. See CONTRACT.md for what a geometry has to bring.
//
//   const skin = createSkin({plan, light: world.light, renderer})
//   const mesh = new SkinnedMesh(geometry, skin.material), eyeball = new Mesh(sphere, skin.eye)
//   skin.fit(geometry)          // optional: does the layout now instead of in the first frame
//   createSkin({..., laid})      // optional: the layout from `layOut(plan, body)` in fit.js, made in a worker
//   skin.update(dt, {jiggle})   // jiggle in metres, in the axes of the animal: left, up, forward
//
// Three kinds: hide, scales, smooth. The mesh also gets a depth material, so shadows wobble along.
import {sent, thrift} from '../animal/thrift.js'
import * as T from 'three'
import {fitBody, legLength, SPOTS, CELLS} from './fit.js'
import {reliefMap, askReliefs, noiseBlock, TILE, STEEP} from './maps.js'
import {skinVertexPars, skinVertexNormal, jigglePars, jiggle, worldPars, skyPars, skinPars, skinSurface, skinLights, skinSky, haze, scan, scanPars, splitShadow} from './shader.js'
import {createEye} from './eye.js'
import {faceUniforms} from './face.js'
import {surfaces} from './surface.js'

const PATTERNS = ['plain', 'patches', 'stripes', 'spots', 'saddle', 'rings', 'bands', 'eyespots', 'rosettes', 'network']
const FOLDS = {hide: [4.2, .9, .3], scales: [3.4, .4, 0], smooth: [5.5, .75, .3]} // length, depth, on open skin

const texture = (data, width, height, format, type, internal) => {
  const t = new T.DataTexture(data, width, height, format, type)
  t.internalFormat = internal; t.minFilter = t.magFilter = T.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 1; t.needsUpdate = true
  return t
}
const bare = {
  fit: texture(new Float32Array([0, 0, 1, 1]), 1, 1, T.RGBAFormat, T.FloatType, 'RGBA32F'),
  four: texture(new Uint32Array(4), 1, 1, T.RGBAIntegerFormat, T.UnsignedIntType, 'RGBA32UI'),
  one: texture(new Uint32Array(1), 1, 1, T.RedIntegerFormat, T.UnsignedIntType, 'R32UI')
}

// Attributes may be packed into bytes; the layout wants 0..1.
const plainNumbers = a => { if (!a?.normalized) return a?.array; const top = 1 / (2 ** (a.array.BYTES_PER_ELEMENT * 8) - 1); return Float32Array.from(a.array, v => v * top) }

// `twin`: another skin of the same body. The new one shares its layout and only keeps its own colours and wobble.
export function createSkin({plan, light = {}, renderer, laid, twin}) {
  laid ??= twin?.laid // or the page works out for seconds what the worker already did
  const look = plan.skin, kind = ['hide', 'scales', 'smooth'].includes(look.kind) ? look.kind : 'hide', map = kind === 'smooth' ? 'smooth' : 'hide'
  const given = (name, value) => light[name] || {value}
  const world = {
    sunDirection: given('sunDirection', new T.Vector3(.4, .5, .3).normalize()), skyColor: given('skyColor', new T.Color(.35, .45, .6)), groundColor: given('groundColor', new T.Color(.22, .17, .12)),
    hazeColor: given('hazeColor', new T.Color(.6, .65, .7)), hazeDensity: given('hazeDensity', 0)
  }
  const noise = noiseBlock(), color = (hex, other) => ({value: new T.Color(hex || other)}), luck = (look.seed | 0) * .6180339887 % 1, dice = n => (luck * (n * 37 + 11)) % 1
  const face = faceUniforms(plan), closure = {value: 0}
  const uniforms = {
    ...face.uniforms, ...world, skinNoise: {value: noise}, skinMap: {value: renderer ? reliefMap(renderer, map) : null}, skinMapSize: {value: new T.Vector4(TILE[map], STEEP[map], surfaces[look.surface] ?? 0, 0)},
    skinDisplay: color(look.display, look.mark || '#ab6428'), skinBase: color(look.base, '#7a6a58'), skinBack: color(look.back, '#4b4036'), skinBelly: color(look.belly, '#b3a48c'), skinMark: color(look.mark, '#2c241d'), skinHorn: color(look.horn, '#6f624f'),
    skinHead: {value: new T.Vector2(plan.head?.length || .4, plan.head?.broad || .5)},
    skinLook: {value: new T.Vector4(look.grain || .015, look.patternScale || .2, look.contrast ?? .5, look.dust ?? .4)},
    skinBody: {value: new T.Vector4(plan.height || 1, Math.max(0, PATTERNS.indexOf(look.motif ?? look.pattern)), luck, luck * 7.13 % 1)},
    // From cobbled like a rhino to finely wrinkled like an elephant.
    skinStyle: {value: new T.Vector4(1.15 - .5 * dice(1), .35 + .9 * dice(1), .8 + .5 * dice(2), .3 + .7 * dice(3))},
    skinFolds: {value: FOLDS[kind][2] * (1 + .4 * T.MathUtils.smoothstep(plan.height || 1, 1.5, 5))}, // big ones carry more loose skin
    // How dark the lower leg is, and how much the joints and toes harden. Arched legs are nearly armour.
    skinLegs: {value: new T.Vector2(...(plan.form === 'crab' ? [.6 + .35 * dice(4), 1] : kind === 'scales' ? [.25 + .5 * dice(4), .6] : [.1 + .45 * dice(4), .12]))},
    skinScan: {value: new T.Vector4(0, 0, .05, .5)}, skinJiggle: {value: new T.Vector3()}, skinFit: {value: bare.fit},
    scaleSpots: {value: bare.four}, scaleLists: {value: bare.four}, scaleShift: {value: bare.one}, scaleGrid: {value: new T.Vector4()}, scaleDims: {value: [0, 0, 0, 0]}, scaleSpan: {value: new T.Vector4()}
  }

  const material = new T.MeshPhysicalMaterial({color: 0xffffff, roughness: .7, metalness: 0, ior: 1.45})
  material.name = 'skin ' + kind
  if (kind === 'smooth') { material.clearcoat = 1; material.clearcoatRoughness = .2 }
  material.defines = {...material.defines, FOLD_LONG: FOLDS[kind][0].toFixed(2), FOLD_DEEP: FOLDS[kind][1].toFixed(2)}
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + skinVertexPars)
      .replace('#include <skinnormal_vertex>', '#include <skinnormal_vertex>\n' + skinVertexNormal)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + jiggle)
    shader.fragmentShader = splitShadow(shader.fragmentShader, T.ShaderChunk).replace('#include <common>', '#include <common>\n' + worldPars + scanPars + skinPars(kind))
      .replace('#include <color_fragment>', skinSurface)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = skRough;')
      .replace('#include <normal_fragment_maps>', `normal = skNormal; { float away = dot(transformNormalByInverseViewMatrix(skFlat, viewMatrix), sunDirection); skReach = sunDirection * skinBody.x * max(.022 * skSoft, .09 * skThin) * smoothstep(.12, -.12, away); }`)
      .replace('#include <clearcoat_normal_fragment_begin>', '#ifdef USE_CLEARCOAT\n vec3 clearcoatNormal = normalize(mix(skFlat, skNormal, .8));\n#endif')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + skyPars + skinLights)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
        #ifdef USE_CLEARCOAT
          material.clearcoat = clamp(skCoat + skWet, 0., 1.); float film = mix(.36, .16, material.clearcoat); film *= film; material.clearcoatRoughness = clamp(sqrt(sqrt(film * film + skLost)) + geometryRoughness, .08, 1.);
        #endif`)
      .replace('#include <lights_fragment_maps>', skinSky)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + scan + haze)
  }
  material.customProgramCacheKey = () => 'alien skin ' + kind

  const depth = new T.MeshDepthMaterial()
  depth.name = 'skin shadow'
  depth.onBeforeCompile = shader => {
    shader.uniforms.skinJiggle = uniforms.skinJiggle
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 part;\n' + jigglePars).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + jiggle)
  }
  depth.customProgramCacheKey = () => 'alien skin shadow'

  // What the skin worked out for each geometry it was asked to dress.
  const fits = twin?.fits ?? new Map()
  let worn = null
  function fit(geometry, made = laid) {
    // Lighter versions of a body share its vertices and so its layout.
    const body0 = geometry.attributes.position
    let f = fits.get(body0)
    if (!f) {
      const a = name => plainNumbers(geometry.attributes[name]), body = made?.vertices === geometry.attributes.position.count ? made : fitBody({position: a('position'), normal: a('normal'), index: geometry.index?.array, tone: a('tone'), part: a('part'), grain: a('grain')}, {...look, kind, face: plan.head?.length, leg: legLength(plan)})
      const width = Math.min(2048, body.vertices), height = Math.ceil(body.vertices / width), data = new Float32Array(width * height * 4)
      data.set(body.data)
      f = {fit: texture(data, width, height, T.RGBAFormat, T.FloatType, 'RGBA32F'), body}
      const s = body.scales
      if (s) {
        f.spots = texture(s.spots, SPOTS, s.rows, T.RGBAIntegerFormat, T.UnsignedIntType, 'RGBA32UI'); f.lists = texture(s.lists, CELLS, s.slots / CELLS, T.RGBAIntegerFormat, T.UnsignedIntType, 'RGBA32UI'); f.shift = texture(s.shift, CELLS, s.shift.length / CELLS, T.RedIntegerFormat, T.UnsignedIntType, 'R32UI')
        f.grid = [s.low[0], s.low[1], s.low[2], 1 / s.cell]; f.dims = [s.dims[0], s.dims[1], s.slots, s.shifts]; f.span = [0, 1, 2].map(m => (s.high[m] - s.low[m]) / 65535).concat(s.big / 65535)
      }
      f.bytes = data.byteLength + (s ? s.spots.byteLength + s.lists.byteLength + s.shift.byteLength : 0)
      if (thrift.on) { for (const k of ['fit', 'spots', 'lists', 'shift']) if (f[k]) sent(f[k]); body.data = body.scales = null }
      fits.set(body0, f)
    }
    if (worn !== body0) {
      worn = body0; uniforms.skinFit.value = f.fit
      if (f.spots) { uniforms.scaleSpots.value = f.spots; uniforms.scaleLists.value = f.lists; uniforms.scaleShift.value = f.shift; uniforms.scaleGrid.value.fromArray(f.grid); uniforms.scaleDims.value = f.dims; uniforms.scaleSpan.value.fromArray(f.span) }
    }
    return f
  }
  material.onBeforeRender = (r, scene, camera, geometry, object) => {
    if (!uniforms.skinMap.value) uniforms.skinMap.value = reliefMap(r, map)
    fit(geometry)
    if (!object.customDepthMaterial) object.customDepthMaterial = depth
  }

  const eye = createEye({plan, uniforms: {...world, eyeClosure: closure}, noise}), target = new T.Vector3()
  return {
    material, eye, depth, fit, fits, kind, laid, face: face.set, scan: uniforms.skinScan.value,
    // Hands the layout of a body to the graphics card before anybody looks at it.
    ready(geometry) { const f = fit(geometry); if (renderer) for (const k of ['fit', 'spots', 'lists', 'shift']) if (f[k]) renderer.initTexture(f[k]) },
    update(dt, {jiggle, blink = 0} = {}) {
      uniforms.skinJiggle.value.copy(jiggle ?? target)
      closure.value = Math.sin(Math.PI * Math.min(1, blink)) ** 1.5
    },
    dispose() { material.dispose(); depth.dispose(); eye.dispose(); worn = null; if (!twin) { for (const f of fits.values()) for (const k of ['fit', 'spots', 'lists', 'shift']) f[k]?.dispose(); fits.clear() } }
  }
}
// Before anything else is there: the shaders of the pictures all skins share.
createSkin.ahead = ({renderer}) => askReliefs(renderer)
