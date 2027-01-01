import * as T from 'three';
import type { IUniform } from 'three';
import { grain } from '../pod/grain.ts';
import type { Quality, World, WorldLight } from '../world/types.ts';
import { HULL, K } from './plan.ts';
import { KIND, type Behaviour } from './model.ts';

const is = (...k: Behaviour[]) => k.map((n) => `kind == ${KIND[n]}`).join(' || ');
const BONES = `
mat4 boneX = getBoneMatrix(skinIndex.x), boneY = skinWeight.y > 0. ? getBoneMatrix(skinIndex.y) : boneX;`;
const PLACE = `
transformed = (boneX * vec4(transformed, 1.)).xyz * skinWeight.x + (boneY * vec4(transformed, 1.)).xyz * skinWeight.y;
if (skinIndex.w > .5) { // A tyre: flat where it stands, and its cheeks bulge there.
  mat4 press = getBoneMatrix(skinIndex.z); vec3 up = press[0].xyz, off = transformed - press[1].xyz; float R = press[1].w, squash = press[0].w, h = dot(off, up), deep = -(R - squash) - h, side = dot(off, press[2].xyz), far = length(off - press[2].xyz * side) / R;
  if (far > .6) { transformed += up * max(deep, 0.) * smoothstep(.6, .8, far); transformed += press[2].xyz * clamp(side / press[2].w, -1., 1.) * smoothstep(-.25 * R, -R + squash, h) * smoothstep(.58, .8, far) * smoothstep(1.02, .86, far) * squash * .9; }
}`;

const pars = `
uniform sampler2D uGrain, uShade; uniform vec3 sunDirection, sunColor, skyColor, groundColor, hazeColor; uniform float hazeDensity, uDust, uFine;
uniform vec4 uLamps;                                 // nose, roof, brake, dashboard
varying vec3 vPart, vPartN, vHull, vHullN, vWorldUp; varying vec2 vShade; varying vec4 vTint, vTag; flat varying float vBone;
float rdRough, rdMetal, rdOpen, rdBump = 0.; vec3 rdGlow = vec3(0.);
vec4 rdGrain(vec2 u, vec2 a, vec2 b, float k, float o) { return textureGrad(uGrain, u * k + o, a * k, b * k); }
// Finer still, turned, so that the tile is not seen: only its fine channels repeat without a pattern.
vec4 rdFine(vec2 u, vec2 a, vec2 b) { const mat2 m = mat2(.809, .588, -.588, .809) * 12.7; return textureGrad(uGrain, m * u + .13, m * a, m * b); }
`;
const surface = `
{
  int kind = int(vTag.x + .5); float edge = vTag.z / 255.;
  // Grain lies on the part, seen along the axis it faces most.
  vec3 an = abs(vPartN), pa = dFdx(vPart), pb = dFdy(vPart); vec2 u, a, b; if (an.y > max(an.x, an.z)) { u = vPart.xz; a = pa.xz; b = pb.xz; } else if (an.x > an.z) { u = vPart.zy; a = pa.zy; b = pb.zy; } else { u = vPart.xy; a = pa.xy; b = pb.xy; }
  u += vBone * vec2(.371, .173); float px = max(length(a), length(b));
  vec4 g1 = rdGrain(u, a, b, .55, 0.), g2 = rdGrain(u, a, b, 2.1, .31), g3 = rdGrain(u, a, b, 7.3, .7);
  vec3 c = vTint.rgb * vTint.rgb; rdRough = vTint.a; rdMetal = vTag.w / 255.;
  float map = textureGrad(uShade, vShade, dFdx(vShade), dFdy(vShade)).r; rdOpen = mix(.30, 1., map) * mix(.12, 1., vTag.y / 255.); float hollow = 1. - rdOpen;
  float up = vWorldUp.y, side = 1. - abs(up); vec3 bare = vec3(.40, .385, .365) * (.7 + .5 * g3.g);
  if (${is('paint')}) {
    c *= .90 + .20 * g1.r; float chalk = smoothstep(.35, .85, g1.r) * smoothstep(-.2, .8, up); c = mix(c, vec3(dot(c, vec3(.3, .55, .15))) * 1.1 + .02, chalk * .30); rdRough += .16 * (g1.r - .45) + .10 * (g2.g - .5);
    float run = textureGrad(uGrain, vec2(dot(vHull.xz, vec2(1.3, 1.1)), vHull.y * .11), vec2(dot(dFdx(vHull.xz), vec2(1.3, 1.1)), 0.), vec2(dot(dFdy(vHull.xz), vec2(1.3, 1.1)), 0.)).g; c *= 1. - .34 * smoothstep(.45, .85, run) * side * (.4 + .6 * g1.r);
    float hard = 1.05 - .62 * edge - .42 * (g2.r - .5) - .34 * (g3.g - .5) - .40 * (g1.r - .5), chip = smoothstep(.50, .42, hard), prime = smoothstep(.62, .52, hard), line = smoothstep(.45, .85, g2.b) * smoothstep(.5, .8, g1.r); chip = max(chip, line * .8 * smoothstep(.02, .006, px)); prime = max(prime, line * .7);
    c = mix(c, vec3(.17, .11, .075), prime * .8); c = mix(c, bare, chip); rdMetal = mix(rdMetal, .85, chip); rdRough = mix(rdRough, .45, chip); rdBump = -.0006 * chip;
  } else if (${is('machine')}) {
    c *= .78 + .40 * g1.r; rdRough += .16 * (g2.r - .5) + .10 * (g3.g - .5); float rub = edge * smoothstep(.30, .62, g2.r + .3 * g3.g); c = mix(c, bare, rub * .75); rdMetal = mix(rdMetal, .9, rub * .75);
    float grease = smoothstep(.55, .85, hollow + .35 * (g1.r - .4)); c = mix(c, vec3(.018, .015, .012), grease * .75); rdRough = mix(rdRough, .42, grease * .6); rdMetal *= 1. - grease * .8;
  } else if (${is('metal', 'bolt', 'cleat')}) {
    c *= .74 + .42 * g1.r; rdRough += .14 * (g2.r - .5) + .12 * g2.b; float rust = smoothstep(.50, .82, g2.r * .6 + g1.r * .35 + hollow * .35); c = mix(c, vec3(.115, .055, .028) * (.6 + .8 * g3.g), rust * (${is('cleat')} ? .75 : .45)); rdMetal *= 1. - rust * .7; rdRough = mix(rdRough, .82, rust * .8);
    if (${is('cleat')}) { float worn = smoothstep(.3, .9, vPartN.y) * step(.02, vPart.y); c = mix(c, vec3(.42, .40, .37), worn * .7); rdRough = mix(rdRough, .32, worn * .7); rdMetal = mix(rdMetal, 1., worn); }
  } else if (${is('rod')}) { rdRough += .08 * g2.b + .06 * (g1.r - .5); c *= .86 + .16 * g1.r; }
  else if (${is('tyre', 'rubber')}) {
    vec4 g4 = rdFine(u, a, b); c *= .62 + .5 * g1.r + .35 * g4.g; rdRough += .08 * (g2.g - .5); rdBump = .0006 * g3.g + .0005 * g4.g - .0012 * smoothstep(.55, .75, g4.a);
    if (${is('tyre')}) { float r = length(vPart.yz); // Words and rings on the cheek, a face polished by stones, dust in all that is deep.
      rdBump += .0012 * smoothstep(.35, .5, abs(fract(r * 46.) - .5)) * smoothstep(.80, .76, r) * smoothstep(.62, .66, r);
      float tread = smoothstep(${(1.4 * K).toFixed(3)}, ${(1.5 * K).toFixed(3)}, r); c = mix(c, vec3(.075, .066, .056), .35 * tread); }
  } else if (${is('spring')}) { c *= .8 + .35 * g1.r; float rub = smoothstep(.62, .78, g2.r); c = mix(c, bare * .8, rub * .7); rdMetal = rub * .7; rdBump = .0003 * g3.g; }
  else if (${is('solar')}) { vec2 q = abs(fract(vPart.xz / vec2(.112, .112)) - .5); float grid = smoothstep(.47, .49, max(q.x, q.y)); c = mix(c * (.8 + .5 * g1.r), vec3(.30, .30, .31), grid * .6); rdMetal = mix(rdMetal, .8, grid); }
  else if (${is('cloth')}) { vec2 q = u * 900.; float weave = step(.5, fract((floor(q.x) + floor(q.y)) * .5)); c *= .80 + .24 * g1.r + .10 * weave * (1. - smoothstep(.0004, .0015, px)); c = mix(c, c * 1.5 + .02, smoothstep(.55, .85, g2.r) * .15); rdBump = .0004 * g3.g; }
  else if (${is('inside')}) { c *= .86 + .28 * g1.r; rdRough += .12 * (g2.r - .5); float chip = smoothstep(.70, .78, g2.r * .55 + g3.g * .25 + g1.r * .25); c = mix(c, vec3(.16, .13, .10), chip * .6); c = mix(c, c * vec3(.62, .54, .44), smoothstep(.5, .85, g1.r) * .5); rdBump = .0003 * g3.g; }
  else if (${is('plain')}) c *= .9 + .2 * g2.r;
  else if (${is('soot')}) { c = mix(c, vec3(.16, .085, .045), smoothstep(.4, .8, g1.r) * smoothstep(2.45 * ${K}, 2.1 * ${K}, vHull.y)); }
  else if (${is('screen')}) { rdGlow = vec3(1., .62, .30) * .5 * uLamps.w; }

  // Dust: on what faces the sky, in what is hollow, thick low down where the wheels throw it, thin on what rubs or slides.
  float low = smoothstep(${(-0.1 * K).toFixed(3)}, ${(-3.2 * K).toFixed(3)}, vHull.y + .5 * (g1.r - .5)), lies = smoothstep(.25, .95, up), thin = .55 * g2.r + .45 * g1.r, back = smoothstep(1., -5., vHull.z);
  float d = lies * .66 + low * .52 + hollow * .42 + .12 + .20 * back * side; d = clamp((d + uDust * .3) * (.30 + 1.30 * thin) - .08, 0., .92);
  if (${is('rod')}) d *= .12; if (${is('lens')}) d = d * .55 + .03; if (${is('solar')}) d *= .75; if (${is('lamp', 'roof', 'tail', 'screen')}) d *= .32; if (${is('cleat')}) d *= .7; if (${is('cloth', 'plain', 'inside')}) d = d * .35 + .10 * lies * thin; if (${is('soot')}) d *= .4;
  if (${is('tyre')}) { float r = length(vPart.yz); vec2 way = vPart.yz / max(r, .01); vec4 g4 = rdFine(u, a, b);
    // On the cheek it lies in clouds with scuffs along the way it turns; between the lugs it is packed, their faces are rubbed bare.
    float scuff = texture(uGrain, vec2(r * 5.3, atan(way.y, way.x) * .55 + vBone * .3)).b, face = smoothstep(.80, .95, dot(way, vPartN.yz)) * smoothstep(${(1.47 * K).toFixed(3)}, ${(1.52 * K).toFixed(3)}, r), tread = smoothstep(${(1.38 * K).toFixed(3)}, ${(1.46 * K).toFixed(3)}, r);
    float cheek = .46 + .60 * (thin - .45) + .40 * (g4.g - .5) + .28 * (g3.r - .5) - .45 * smoothstep(.35, .8, scuff), deep = .80 + .5 * (g3.r - .5), bare = .26 + .9 * (g2.r - .5) + .45 * (g4.g - .5) + .75 * (g3.r - .5);
    d = clamp(mix(mix(cheek, deep, tread), bare, face), .04, .9); }
  vec3 soil = mix(vec3(.235, .132, .072), vec3(.36, .232, .138), g2.r); c = mix(c, soil, d * .86); rdRough = mix(rdRough, .97, d); rdMetal *= 1. - d; rdBump += .0005 * g3.g * d;
  if (${is('lamp', 'roof')}) { float on = ${is('lamp')} ? uLamps.x : uLamps.y, face = smoothstep(.3, .9, vPartN.z), rib = .75 + .25 * cos(vPart.x * 420.); c = mix(c, vec3(.30, .29, .27), .5); rdGlow = vec3(1., .86, .66) * on * 26. * face * rib * (1. - d * .5); }
  if (${is('tail')}) rdGlow = vec3(1., .055, .02) * (uLamps.z * 5. + uLamps.y * .35 + uLamps.x * .35) * (1. - d * .5);
  diffuseColor.rgb = c;
}
`;
const bump = `
{ float near = 1. - smoothstep(.0015, .008, length(fwidth(vPart))); if (near > 0.) { vec2 d = vec2(dFdx(rdBump), dFdy(rdBump)) * near; vec3 p = -vViewPosition, sx = dFdx(p), sy = dFdy(p), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1) * faceDirection; normal = normalize(abs(det) * normal - sign(det) * (d.x * r1 + d.y * r2)); } }`;
const open = `
{
  float under = max(${(HULL.floor * K).toFixed(3)} - vHull.y, 0.), wx = ${(1.55 * K).toFixed(3)}, wz = ${(7.4 * K).toFixed(3)}, soft = .10 + under * .9;
  float roofed = smoothstep(wx + soft, wx - soft, abs(vHull.x)) * smoothstep(wz + soft, wz - soft, abs(vHull.z)) * smoothstep(0., .12, under), out_ = max(0., vHullN.x * sign(vHull.x)) * smoothstep(.2, wx, abs(vHull.x)) + max(0., vHullN.z * sign(vHull.z)) * smoothstep(wz * .7, wz, abs(vHull.z));
  float seen = rdOpen * mix(1., .20 + .5 * min(1., out_), roofed), dotNV = saturate(dot(geometryNormal, geometryViewDir));
  // Low down the ground beside it is in its shadow too, so less comes up from there.
  seen *= 1. - .35 * smoothstep(.2, -1., vHullN.y) * smoothstep(-.4, -1.6, vHull.y);
  reflectedLight.indirectDiffuse *= seen; reflectedLight.indirectSpecular *= computeSpecularOcclusion(dotNV, seen, material.roughness);
}
`;
const haze = `
#ifndef USE_FOG
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, 1. - exp(-hazeDensity * length(vViewPosition)));
#endif
`;
const swap = (text: string, pairs: [string, string][]) => {
  for (const [a, b] of pairs) {
    if (!text.includes(a)) throw new Error(`This Three.js has no ${a}, look at src/ride/paint.js`);
    text = text.replace(a, b);
  }
  return text;
};

export interface PaintOptions {
  world: Pick<World, 'light'>;
  shade: T.Texture;
  quality?: Quality;
  anisotropy?: number;
}
export type PaintUniforms = { [N in keyof WorldLight]: { value: WorldLight[N]['value'] } } & {
  uGrain: IUniform<T.Texture>;
  uShade: IUniform<T.Texture>;
  uDust: IUniform<number>;
  uFine: IUniform<number>;
};
export interface Painted extends T.MeshStandardMaterial {
  userData: { lamps: T.Vector4 };
}
export interface Paint {
  shared: PaintUniforms;
  body(cabin?: boolean): Painted;
  glass: T.MeshStandardMaterial;
  film: T.ShaderMaterial;
  dispose(): void;
}
export function createPaint({ world, shade, quality = 1, anisotropy = 8 }: PaintOptions): Paint {
  const light = world.light,
    given = <N extends keyof WorldLight>(n: N, v: WorldLight[N]['value']) => light[n] ?? { value: v };
  const shared: PaintUniforms = {
    sunDirection: given('sunDirection', new T.Vector3(0, 1, 0)),
    sunColor: given('sunColor', new T.Color(3, 3, 3)),
    skyColor: given('skyColor', new T.Color(0.4, 0.5, 0.6)),
    groundColor: given('groundColor', new T.Color(0.3, 0.2, 0.1)),
    hazeColor: given('hazeColor', new T.Color(0.7, 0.7, 0.7)),
    hazeDensity: given('hazeDensity', 0),
    uGrain: { value: grain(anisotropy) },
    uShade: { value: shade },
    uDust: { value: 0 },
    uFine: { value: quality },
  };
  const body = (cabin = false) => {
    const material = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5, metalness: 0 }),
      lamps = { value: new T.Vector4() };
    material.name = cabin ? 'ride cabin' : 'ride';
    material.shadowSide = T.FrontSide;
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, shared, { uLamps: lamps });
      s.vertexShader = swap(s.vertexShader, [
        [
          '#include <common>',
          `#include <common>
        attribute vec2 shade; attribute vec4 tint, tag; varying vec3 vPart, vPartN, vHull, vHullN, vWorldUp; varying vec2 vShade; varying vec4 vTint, vTag; flat varying float vBone;`,
        ],
        ['#include <skinbase_vertex>', BONES],
        [
          '#include <skinnormal_vertex>',
          'vPartN = objectNormal; objectNormal = normalize(mat3(boneX) * objectNormal * skinWeight.x + mat3(boneY) * objectNormal * skinWeight.y);',
        ],
        ['#include <skinning_vertex>', PLACE],
        [
          '#include <project_vertex>',
          `#include <project_vertex>
        vPart = position * ${K.toFixed(3)}; vHull = transformed; vHullN = objectNormal; vWorldUp = normalize(mat3(modelMatrix) * objectNormal); vShade = shade; vTint = tint; vTag = tag; vBone = skinIndex.x;`,
        ],
      ]);
      s.fragmentShader = swap(s.fragmentShader, [
        ['#include <common>', '#include <common>\n' + pars],
        ['#include <color_fragment>', surface],
        ['#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rdRough, .06, 1.);'],
        ['#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(rdMetal, 0., 1.);'],
        ['#include <normal_fragment_maps>', bump],
        ['#include <emissivemap_fragment>', 'totalEmissiveRadiance += rdGlow;'],
        ['#include <aomap_fragment>', open],
        ['#include <opaque_fragment>', '#include <opaque_fragment>\n' + haze],
      ]);
    };
    material.customProgramCacheKey = () => (cabin ? 'ride cabin' : 'ride paint');
    material.userData.lamps = lamps.value;
    return material as Painted;
  };
  const glass = new T.MeshStandardMaterial({
    color: 0x040506,
    roughness: 0.06,
    metalness: 0,
    transparent: true,
    opacity: 0.93,
  });
  glass.name = 'ride glass';
  glass.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = swap(s.vertexShader, [
      ['#include <common>', '#include <common>\nvarying vec3 vPart; varying float vUp;'],
      [
        '#include <project_vertex>',
        `#include <project_vertex>\nvPart = (boneMatX * vec4(position, 1.)).xyz; vUp = (modelMatrix * vec4(objectNormal, 0.)).y;`,
      ],
    ]);
    s.fragmentShader = swap(s.fragmentShader, [
      [
        '#include <common>',
        '#include <common>\nuniform sampler2D uGrain; uniform vec3 hazeColor; uniform float hazeDensity, uDust; varying vec3 vPart; varying float vUp; float rdVeil;',
      ],
      [
        '#include <color_fragment>',
        `{ vec2 u = vec2(vPart.x + vPart.z * .7, vPart.y * 1.2 + vPart.z * .3); vec4 a = texture(uGrain, u * .8), b = texture(uGrain, u * 3.7 + .3); rdVeil = clamp(.02 + .16 * smoothstep(.45, .95, a.r) * (.3 + b.g) + .10 * smoothstep(.2, .9, vUp) * b.r + uDust * .2, 0., .8); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.33, .215, .13), rdVeil); }`,
      ],
      ['#include <roughnessmap_fragment>', 'float roughnessFactor = mix(.06, .9, rdVeil);'],
      ['#include <opaque_fragment>', '#include <opaque_fragment>\n' + haze],
    ]);
  };
  glass.customProgramCacheKey = () => 'ride glass';
  const film = new T.ShaderMaterial({
    name: 'ride film',
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    side: T.DoubleSide,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcAlphaFactor,
    uniforms: shared,
    vertexShader: `attribute vec3 at; varying vec3 vAt, vWorld; void main() { vAt = at; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      #include <common>
      uniform sampler2D uGrain; uniform vec3 sunDirection, sunColor, skyColor; uniform float uDust; varying vec3 vAt, vWorld;
      void main() {
        vec2 u = vAt.xy * ${K.toFixed(2)}; vec4 a = texture(uGrain, u * .7), b = texture(uGrain, u * 2.9 + .3), e = texture(uGrain, u * 9. + .7); vec2 d = vAt.xy - vec2(.74, -.06); float r = length(d) + .012 * (b.r - .5), turn = atan(d.x, d.y);
        float swept = vAt.z * smoothstep(.20, .25, r) * smoothstep(.93, .90, r) * smoothstep(1.32, 1.27, abs(turn)), rim = vAt.z * exp(-pow((r - .925) / .018, 2.)) * smoothstep(1.32, 1.25, abs(turn));
        float dust = .035 + .13 * smoothstep(.35, .8, a.r) + .10 * smoothstep(.55, .9, b.g) + .10 * smoothstep(.35, 0., vAt.y); dust = mix(dust, .012 + .020 * smoothstep(.5, .9, texture(uGrain, vec2(r * 2.3, turn * .05)).g), swept) + rim * .16 * b.r + .05 * smoothstep(.80, .95, e.g) * (1. - swept * .5); dust *= 1. + uDust;
        vec3 way = normalize(vWorld - cameraPosition); float sun = max(dot(way, sunDirection), 0.); vec3 c = vec3(.40, .28, .185) * (sunColor * RECIPROCAL_PI * (.22 + 1.6 * pow(sun, 8.)) + skyColor * .55); gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        float all = clamp(dust, 0., .8); gl_FragColor = vec4(gl_FragColor.rgb * all, all);
      }`,
  });
  return {
    shared,
    body,
    glass,
    film,
    dispose() {
      glass.dispose();
      film.dispose();
    },
  };
}
