import * as T from 'three';
import { grain } from '../pod/grain.ts';
import { M } from '../pod/model.ts';
import { looks, splitShadow, type Looks } from '../pod/paint.ts';
import type { OwnShadow } from '../pod/own.ts';
import type { World, WorldLight } from '../world/types.ts';

export interface ToolPaintOptions {
  world: Pick<World, 'light'>;
  bake: T.Texture;
  own: OwnShadow;
  sheet: T.Texture;
  anisotropy?: number;
}

export interface HandUniforms extends Omit<WorldLight, 'hazeColor' | 'hazeDensity'>, Looks {
  uGrain: T.IUniform<T.DataTexture>;
  uBake: T.IUniform<T.Texture>;
  uOwn: OwnShadow['map'];
  uOwnMatrix: OwnShadow['matrix'];
  uOwnTexel: OwnShadow['texel'];
  uHand: T.IUniform<T.Matrix4>;
  uReach: T.IUniform<number>;
  uSheet: T.IUniform<T.Texture>;
  uSunIn: T.IUniform<T.Vector3>;
  uGlow: T.IUniform<number>;
  uDust: T.IUniform<number>;
  uLit: T.IUniform<number>;
  uLampK: T.IUniform<number>;
  uWin: T.IUniform<T.Color>;
  uWinAt: T.IUniform<T.Vector3>;
  uRoom: T.IUniform<T.Color>;
  uBulbIn: T.IUniform<T.Color>;
  uBulbAt: T.IUniform<T.Vector3>;
}

export interface ToolPaint {
  body: T.MeshStandardMaterial;
  cloth: T.MeshStandardMaterial;
  lcd: T.MeshStandardMaterial;
  uniforms: HandUniforms;
  dispose(): void;
}

const pars = `
uniform sampler2D uGrain, uBake, uSheet; uniform vec3 uSunIn; uniform float uGlow; uniform highp sampler2DShadow uOwn; uniform mat4 uOwnMatrix, uHand; uniform float uOwnTexel, uReach, uDust, uLit, uLampK; uniform vec4 uLook[18]; uniform float uWear[18];
uniform vec3 sunDirection, sunColor, skyColor, groundColor, uWin, uWinAt, uRoom, uBulbIn, uBulbAt; varying vec3 vPod, vPodN, vLand; varying vec2 vGrainUv, vBakeUv; varying vec4 vTag;
#ifndef GLOVE
  flat varying float vMat;
#endif
vec2 tlOpen; float pdRough, pdMetal, pdShade = 1., tlRubber, tlStrap; vec3 tlGlow = vec3(0.);
float pdOwn(vec3 at, vec3 n) {
  vec3 c = (uOwnMatrix * vec4(vPod + vPodN * uOwnTexel * 2.4 + uSunIn * uOwnTexel * 1.6, 1.)).xyz; if (any(lessThan(c.xy, vec2(0.))) || any(greaterThan(c.xy, vec2(1.)))) return 1.;
  float t = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), s = 0.; mat2 m = mat2(cos(t), sin(t), -sin(t), cos(t)); vec2 e = vec2(1.9 / float(textureSize(uOwn, 0).x));
  s += texture(uOwn, vec3(c.xy + m * vec2(.72, .28) * e, c.z)); s += texture(uOwn, vec3(c.xy + m * vec2(-.32, .81) * e, c.z)); s += texture(uOwn, vec3(c.xy + m * vec2(-.86, -.30) * e, c.z)); s += texture(uOwn, vec3(c.xy + m * vec2(.36, -.88) * e, c.z)); s += texture(uOwn, c); return s / 5.;
}
#ifndef GLOVE
bool tlIs(int m) { return int(vMat + .5) == m; }
#endif
// Woven cloth: warp over weft, u in threads.
float tlWeave(vec2 q) { vec2 c = floor(q), f = fract(q) - .5; float over = step(.5, fract((c.x + c.y) * .5)); return mix((1. - 3.4 * f.x * f.x) * (.8 + .2 * cos(6.2832 * f.y)), (1. - 3.4 * f.y * f.y) * (.8 + .2 * cos(6.2832 * f.x)), over); }
vec2 tlFlat(vec3 p) { vec3 n = abs(vPodN); return n.z > n.x && n.z > n.y ? p.xy : n.x > n.y ? p.zy : p.xz; }
float tlHeight(vec3 p, vec2 u) {
  float h = 0.;
  #ifdef GLOVE
    vec2 q = tlFlat(p); vec4 g = texture(uGrain, q * 11.); float cloth = .00016 * tlWeave(q * vec2(1150., 1150.)) + g.r * .0011 + g.g * .00022, rubber = .00010 * texture(uGrain, q * 34.).g + .00012 * smoothstep(.3, .6, cos(q.x * 1800.) * cos(q.y * 1800.)), strap = .00022 * tlWeave(q * vec2(620., 900.));
    h = mix(mix(cloth, rubber, tlRubber), strap, tlStrap);
  #elif !defined(LCD)
    if (tlIs(${M.rubber})) h = .00006 * texture(uGrain, u * 40.).g + .00005 * texture(uGrain, u * 9.).r;
    else if (tlIs(${M.plastic})) h = .000045 * texture(uGrain, u * 60.).g; // the fine grain of moulded plastic
    else if (tlIs(${M.metal})) h = -.00004 * texture(uGrain, u * 9.).b;
    else h = .000028 * texture(uGrain, u * 46.).g + .00006 * texture(uGrain, u * 12.).r - .00003 * texture(uGrain, u * 6.).b;
  #endif
  return h;
}
`;
const surface = `
{
  vec3 c; float d, thin;
  #ifdef GLOVE
    tlStrap = smoothstep(.35, .65, vTag.y); tlRubber = smoothstep(.35, .65, vTag.x) * (1. - tlStrap); tlOpen = vTag.zw * vTag.zw * vTag.zw; vec2 q = tlFlat(vPod);
    vec4 g1 = texture(uGrain, q * 5.), g2 = texture(uGrain, q * 23.); float ao = clamp(tlOpen.x + tlOpen.y, 0., 1.), w = tlWeave(q * 1150.), near = 1. - smoothstep(.0004, .0016, length(fwidth(q)) * 2.);
    vec3 cloth = vec3(.255, .235, .195) * (.80 + .36 * g1.r) * (.92 + .16 * g2.g); cloth *= mix(1., .72 + .34 * w, near);
    // Worn where it bends and rubs: paler threads; soiled where hands touch things.
    cloth = mix(cloth, vec3(.34, .30, .24), .35 * smoothstep(.45, .8, g2.r) * smoothstep(.6, .95, ao)); cloth = mix(cloth, vec3(.20, .125, .075), .60 * smoothstep(.35, .8, g1.r + .3 * (1. - ao)));
    vec3 rubber = vec3(.030, .030, .032) * (.8 + .5 * g1.r); rubber = mix(rubber, vec3(.15, .10, .065), .45 * smoothstep(.4, .8, g2.r)); vec3 strap = vec3(.17, .045, .022) * (.75 + .5 * g1.r) * (.75 + .4 * tlWeave(q * vec2(620., 900.)));
    c = mix(mix(cloth, rubber, tlRubber), strap, tlStrap); pdRough = mix(mix(.96, .68 + .2 * g2.g, tlRubber), .9, tlStrap); pdMetal = 0.; thin = .5 * g1.r + .5 * g2.r; d = .16 * smoothstep(.2, .9, vPodN.y) + .5 * (1. - smoothstep(.15, .6, ao)) + .06;
  #elif defined(LCD)
    // Liquid crystal under a scratched window, with a weak lamp behind.
    vec4 g1 = texture(uGrain, vBakeUv * vec2(.33, .22)), g2 = texture(uGrain, vBakeUv * vec2(1.4, .93) + .3); vec3 sheet = texture(uSheet, vBakeUv).rgb; tlOpen = vec2(.40, .26); float ao = .66; c = sheet * .62; tlGlow = sheet * uGlow; pdRough = .16 + .20 * smoothstep(.3, .8, g1.r) + .3 * g2.b; pdMetal = 0.; thin = .5 * g1.r + .5 * g2.r; vec2 e = min(vBakeUv, 1. - vBakeUv); d = .07 + .35 * (1. - smoothstep(0., .07, min(e.x * 1.5, e.y))) + .12 * g2.b;
  #else
    int m = int(vMat + .5); vec4 look = uLook[m]; float wear = uWear[m], edge = vTag.x; tlOpen = texture(uBake, vBakeUv).rg; tlOpen *= tlOpen * tlOpen; float ao = clamp(tlOpen.x + tlOpen.y, 0., 1.); vec2 u = vGrainUv;
    vec4 g1 = texture(uGrain, u * 5.), g2 = texture(uGrain, u * 21. + .3), g3 = texture(uGrain, u * 70.); c = look.rgb * (.86 + .28 * vTag.y); pdRough = look.a; pdMetal = 0.; thin = .5 * g1.r + .5 * g2.r;
    if (tlIs(${M.metal})) { pdMetal = 1.; pdRough = .34 + .2 * g1.r + .2 * g2.g; c *= .8 + .3 * g2.r; float dull = smoothstep(.4, .8, g2.r); c = mix(c, c * vec3(.55, .48, .40), dull * .5); pdMetal -= .4 * dull; }
    else if (tlIs(${M.olive}) || tlIs(${M.signal})) {
      c *= .92 + .16 * g1.r; pdRough += .12 * (g2.g - .5) + .10 * (g1.r - .5);
      float hard = edge * 1.15 + .55 * (g2.r - .5) + .30 * (g3.g - .5) + .40 * (g1.r - .5) + .06, chip = 1. - smoothstep(-.02, .03, hard), prime = 1. - smoothstep(.03, .12, hard), line = smoothstep(.45, .85, texture(uGrain, u * 7. + .4).b) * smoothstep(.35, .7, g1.r);
      float knock = smoothstep(.5, .9, g2.a) * smoothstep(.62, .72, g1.r); chip = max(chip, knock); c = mix(c, c * 1.18 + .006, (1. - smoothstep(0., .7, edge)) * .4); pdRough -= .10 * (1. - smoothstep(0., .8, edge)); // rubbed smooth by the glove
      c = mix(c, c * 1.5 + .02, line * .6); c = mix(c, vec3(.27, .24, .19), prime * .7); c = mix(c, vec3(.34, .325, .30) * (.7 + .4 * g3.g), chip); pdMetal = chip * .75; pdRough = mix(pdRough, .46 + .25 * g3.g, chip);
    }
    else if (tlIs(${M.plastic})) { c *= .8 + .5 * g1.r; c = mix(c, c * 2.3 + .012, (1. - smoothstep(.0, .7, edge + .5 * (g2.r - .5))) * .55); pdRough = .46 + .22 * g2.g - .14 * (1. - edge) + .1 * g1.r; float line = smoothstep(.4, .8, texture(uGrain, u * 8.).b); c = mix(c, vec3(.075), line * .5); }
    else if (tlIs(${M.rubber}) || tlIs(${M.cable})) { c *= .8 + .5 * g1.r; pdRough = .72 + .2 * g2.g; c = mix(c, vec3(.13, .095, .066), smoothstep(.4, .85, g2.r) * .5); }
    else if (tlIs(${M.lamp})) { c = vec3(.45, .12, .03); tlGlow = vec3(1., .30, .06) * uLampK; pdRough = .25; }
    else if (tlIs(${M.gas})) { c = vec3(.004); pdRough = .06; } // glass of the lens
    d = .20 * smoothstep(.55, 1., vPodN.y) + .55 * (1. - smoothstep(.10, .62, ao)) + .05; if (tlIs(${M.gas})) d *= .3;
  #endif
  d = clamp((d + .18 * uDust) * (.3 + 1.35 * thin) - .07, 0., .9); vec3 soil = mix(vec3(.27, .155, .083), vec3(.38, .245, .145), thin); c = mix(c, soil, d * .85); pdRough = mix(pdRough, .96, d); pdMetal *= 1. - d;
  diffuseColor.rgb = c;
}
`;
const readable = `
#ifdef LCD
{
  const vec3 Y = vec3(.2126, .7152, .0722); float falls = dot(totalDiffuse, Y) / max(dot(diffuseColor.rgb, Y), .004), paper = max(falls * .30, 1e-4), most = .62, k = most * (1. - exp(-paper / most)) / paper;
  totalDiffuse *= k; float hint = .15 * (paper * k + uGlow * .4) + .003, shine = max(dot(totalSpecular, Y), 1e-5); totalSpecular *= hint * (1. - exp(-shine / hint)) / shine;
}
#endif
`;
const lights = `
{
  vec3 wn = transformNormalByInverseViewMatrix(normal, viewMatrix), wv = transformDirectionByInverseViewMatrix(geometryViewDir, viewMatrix), wr = reflect(-wv, wn); float ao = clamp(tlOpen.x + tlOpen.y, 0., 1.), nv = saturate(dot(geometryNormal, geometryViewDir)), so = computeSpecularOcclusion(nv, ao, material.roughness);
  iblIrradiance += getIBLIrradiance(geometryNormal) * ao * uLit; radiance += getIBLRadiance(geometryViewDir, geometryNormal, material.roughness) * so * uLit;
  // In the pod: a window on one side, a lamp above, the dim room around.
  float w = saturate(dot(wn, uWinAt) * .62 + .38), up = saturate(wn.y * .6 + .4); vec3 E = uWin * w * w + uRoom * up; E += uBulbIn * saturate(dot(wn, uBulbAt) * .8 + .2); iblIrradiance += PI * E * ao;
  float k = material.roughness * material.roughness, sharp = 2. / max(k * k, .002); radiance += (uWin * 5. * exp((dot(wr, uWinAt) - .86) * min(sharp, 24.)) * step(.0, dot(wr, uWinAt)) / (1. + k * 6.) + uRoom * (.5 + 5. * smoothstep(.93, .99, wr.y) * (1. - k)) + uBulbIn * .5 * min(sharp, 90.) * exp((dot(wr, uBulbAt) - 1.) * min(sharp, 90.))) * so; // the bulb at the window glints along the edges
}
`;
export function createToolPaint({ world, bake, own, sheet, anisotropy = 8 }: ToolPaintOptions): ToolPaint {
  const light = world.light,
    given = <K extends keyof WorldLight>(n: K, v: WorldLight[K]['value']) =>
      light[n] ?? ({ value: v } as WorldLight[K]);
  const uniforms: HandUniforms = {
    sunDirection: given('sunDirection', new T.Vector3(0, 1, 0)),
    sunColor: given('sunColor', new T.Color(3, 3, 3)),
    skyColor: given('skyColor', new T.Color(0.4, 0.5, 0.6)),
    groundColor: given('groundColor', new T.Color(0.3, 0.2, 0.1)),
    uGrain: { value: grain(anisotropy) },
    uBake: { value: bake },
    uOwn: own.map,
    uOwnMatrix: own.matrix,
    uOwnTexel: own.texel,
    uHand: { value: new T.Matrix4() },
    uReach: { value: 0 },
    uSheet: { value: sheet },
    uSunIn: { value: new T.Vector3(0, 1, 0) },
    uGlow: { value: 0.3 },
    uDust: { value: 0 },
    uLit: { value: 1 },
    uLampK: { value: 0.3 },
    uWin: { value: new T.Color(0, 0, 0) },
    uWinAt: { value: new T.Vector3(0, 0, 1) },
    uRoom: { value: new T.Color(0, 0, 0) },
    uBulbIn: { value: new T.Color(0, 0, 0) },
    uBulbAt: { value: new T.Vector3(0, 1, 0) },
    ...looks(),
  };
  uniforms.uLook.value[M.olive].set(0.235, 0.225, 0.155, 0.5);
  uniforms.uLook.value[M.plastic].set(0.034, 0.035, 0.037, 0.5);
  const squeeze = 'gl_Position.z = mix(-gl_Position.w, gl_Position.z, .08);';
  function dress(material: T.MeshStandardMaterial, glove: boolean, extra: Record<string, number> = {}) {
    material.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms);
      s.vertexShader = s.vertexShader
        .replace(
          '#include <common>',
          `#include <common>
        attribute vec4 tag; uniform mat4 uHand; varying vec3 vPod, vPodN, vLand; varying vec2 vGrainUv, vBakeUv; varying vec4 vTag;\n${glove ? '' : 'attribute vec2 bakeUv; flat varying float vMat;'}`,
        )
        .replace(
          '#include <project_vertex>',
          `#include <project_vertex>\n${squeeze}\nvTag = ${glove ? 'tag' : 'vec4(tag.yzw, 0.); vMat = tag.x * 255.; vBakeUv = bakeUv; vGrainUv = uv'}; vPod = transformed; vPodN = normal; vLand = (modelMatrix * vec4(transformed, 1.)).xyz;`,
        );
      s.fragmentShader = splitShadow(s.fragmentShader, T.ShaderChunk)
        .replace('#include <common>', '#include <common>\n' + pars)
        .replace('#include <color_fragment>', surface)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(pdRough, .05, 1.);')
        .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(pdMetal, 0., 1.);')
        .replace(
          '#include <normal_fragment_maps>',
          `{ vec3 px = dFdx(vPod), py = dFdy(vPod); vec2 ux = ${glove ? 'vec2(0.)' : 'dFdx(vGrainUv)'}, uy = ${glove ? 'vec2(0.)' : 'dFdy(vGrainUv)'}, u0 = ${glove ? 'vec2(0.)' : 'vGrainUv'}; float near = 1. - smoothstep(.0005, .0022, length(px) + length(py)), h = tlHeight(vPod, u0); vec2 d = vec2(tlHeight(vPod + px, u0 + ux) - h, tlHeight(vPod + py, u0 + uy) - h) * mix(.35, 1., near);
          vec3 sx = dFdx(vLand), sy = dFdy(vLand), wn = transformNormalByInverseViewMatrix(normal, viewMatrix), r1 = cross(sy, wn), r2 = cross(wn, sx); float det = dot(sx, r1); normal = normalize((viewMatrix * vec4(normalize(abs(det) * wn - sign(det) * (d.x * r1 + d.y * r2)), 0.)).xyz); }`,
        )
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += tlGlow;')
        .replace('#include <lights_fragment_maps>', lights)
        .replace('#include <transmission_fragment>', readable);
    };
    material.customProgramCacheKey = () => 'pod hand ' + Object.keys(extra).join();
    material.defines = { ...material.defines, ...extra };
    return material;
  }
  const body = dress(new T.MeshStandardMaterial({ color: 0xffffff }), false),
    cloth = dress(new T.MeshStandardMaterial({ color: 0xffffff }), true, { GLOVE: 1 }),
    lcd = dress(new T.MeshStandardMaterial({ color: 0xffffff }), false, { LCD: 1 });
  lcd.name = 'scanner display';
  body.name = 'scanner';
  cloth.name = 'glove';
  return {
    body,
    cloth,
    lcd,
    uniforms,
    dispose() {
      body.dispose();
      cloth.dispose();
      lcd.dispose();
    },
  };
}
