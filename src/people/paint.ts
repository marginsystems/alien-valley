import * as T from 'three';
import type { Quality, WorldLight } from '../world/types.ts';
import { grain } from '../pod/grain.ts';
import { patches } from './patches.ts';
import { COUNT } from './plan.ts';
import { mirror, mirrorPars, range } from './mirror.ts';

const LOOKS: [color: string, rough: number, metal: number, wear: number][] = [
  ['#b3a890', 0.93, 0, 0],
  ['#ffffff', 0.5, 0, 1],
  ['#34363a', 0.6, 0, 0.7],
  ['#1f2022', 0.8, 0, 0],
  ['#a3a19c', 0.4, 1, 0],
  ['#0b0c0e', 0.06, 0, 0],
  ['#57483a', 0.88, 0, 0],
  ['#d9d6cc', 0.3, 0, 0],
  ['#1b2a25', 0.18, 0, 0],
  ['#4d5138', 0.58, 0, 0.5],
  ['#7d7365', 0.92, 0, 0],
];
const vertexPars = `
// mark: material, edge, half the width of the stripe | shade: open sky, the emblem's place | line: metres to stripe and seam
attribute vec4 mark, shade; attribute vec2 line;
varying vec3 vRest, vRestN; varying vec4 vMark; varying vec3 vShade; flat varying mat4 vWho; flat varying float vStuff;
`;
const vertex = `
  vRest = position; vRestN = normal; vMark = vec4(line * .25, mark.y / 255., mark.z / 5000.); vStuff = mark.x; vShade = vec3(shade.x, shade.yz * 4.); vWho = getBoneMatrix(${COUNT}.);
`;
const thin = `if (vWho[0].w < .995 && fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))) >= vWho[0].w) discard;`;
const pars = `
uniform sampler2D uGrain, uPatches; uniform vec4 uLook[${LOOKS.length}]; uniform vec2 uLook2[${LOOKS.length}]; uniform vec3 hazeColor; uniform float hazeDensity, uAlone;
varying vec3 vRest, vRestN; varying vec4 vMark; varying vec3 vShade; flat varying mat4 vWho; flat varying float vStuff;
float ppRough, ppMetal, ppHigh, ppDust; vec3 ppGlow = vec3(0.);
bool ppIs(int a) { return int(vStuff + .5) == a; }
${mirrorPars}vec4 ppTri(vec3 p, vec3 n) { return texture(uGrain, p.zy) * n.x + texture(uGrain, p.xz) * n.y + texture(uGrain, p.xy) * n.z; }
`;
const surface = `
{
  int k = int(vStuff + .5); vec4 look = uLook[k]; float wear = uLook2[k].y; vec3 n = abs(normalize(vRestN)); n = pow(n, vec3(4.)); n /= n.x + n.y + n.z;
  float px = length(fwidth(vRest)), paint = abs(vMark.x) - vMark.w, seam = abs(vMark.y), edge = vMark.z - .5; vec3 suit = vWho[0].rgb, trim = vWho[1].rgb;
  vec4 g1 = ppTri(vRest * 1.7, n), g2 = ppTri(vRest * 6.3 + .37, n), g3 = ppTri(vRest * 23., n); vec3 c = look.rgb; ppRough = look.a; ppMetal = uLook2[k].x; ppHigh = 0.;
  float line = 1. - smoothstep(.0011, .0011 + max(.0012, px * 1.1), seam), soft = 1. - smoothstep(.0, .010, seam), band = vMark.w > .0005 ? 1. - smoothstep(-px * .6, px * .6, paint) : 0.;
  if (k == 0 || k == 10 || k == 6) { // cloth: the suit's colour, greyer and darker, trim on the sleeves
    if (k == 0) c = mix(c, suit, .45) * .60; if (k == 0) c = mix(c, trim * .9, band * .95);
    c *= .80 + .40 * g1.r; c *= .92 + .16 * g3.g; float rub = smoothstep(.02, .22, edge); c = mix(c, c * 1.22 + .012, rub * .55); c *= 1. - .30 * smoothstep(.0, -.22, edge);
    ppHigh = (g3.g - .5) * .0007 + (g2.r - .5) * .0016 - .0013 * soft + .0007 * smoothstep(.004, .0055, seam) * (1. - smoothstep(.0055, .009, seam)); c *= 1. - .35 * line;
  } else if (k == 1 || k == 2 || k == 9) { // painted: rubbed at the edges down to primer and metal
    if (k == 1) c = mix(suit, trim, band); c *= .90 + .20 * g1.r; ppRough += .16 * (g1.r - .4) + .12 * (g2.g - .5);
    float hard = -edge * 2.6 + .42 * (g2.r - .5) + .55 * (g3.g - .5) + .22 * (g1.r - .5), much = -.36 * wear - (1. - wear) * .6, chip = 1. - smoothstep(much - .04, much + .04, hard), prime = 1. - smoothstep(much + .03, much + .12, hard);
    float scratch = smoothstep(.45, .85, g2.b) * smoothstep(.35, .8, g1.r) * wear; chip = max(chip, scratch * .6);
    c = mix(c, c * 1.12 + .012, smoothstep(.0, .2, edge) * .5); c = mix(c, vec3(.30, .27, .22), prime * .7); c = mix(c, vec3(.46, .44, .41) * (.75 + .4 * g3.g), chip); ppMetal = chip * .85; ppRough = mix(ppRough, .45, chip);
    c *= 1. - .72 * line; c *= 1. - .22 * soft * g2.r; ppHigh = -.0011 * line + (g3.g - .5) * .00012;
  } else if (k == 3) { c *= .75 + .6 * g1.r; ppHigh = (g3.g - .5) * .0004; c = mix(c, c * 1.8 + .01, smoothstep(.05, .25, edge) * .5); }
  else if (k == 4) { ppRough += .18 * (g1.r - .5) + .15 * g2.b; c *= .8 + .3 * g1.r; float dull = smoothstep(.45, .8, g2.r) * .5; c = mix(c, c * vec3(.6, .53, .45), dull); ppRough = mix(ppRough, .7, dull); ppMetal -= .4 * dull; }
  else if (k == 5) { ppMirror = vWho[2].rgb * .24 + .03; c = ppMirror; ppMetal = 1.; ppRough = .045 + .05 * smoothstep(.5, .9, g1.r) + .25 * smoothstep(.55, .9, g2.b) * smoothstep(.4, .8, g1.r); }
  else if (k == 7) ppGlow = vec3(1., .86, .62) * .9; else if (k == 8) ppGlow = vec3(.10, .30, .20) * .5;
  // The emblem, sewn on.
  if (k == 1) { vec2 q = vShade.yz; float r = length(q); if (r < 1.02) { float cell = floor(vWho[1].w + .5); vec3 ink = textureGrad(uPatches, (vec2(mod(cell, 4.), 1. - floor(cell * .25)) + clamp(q * .47 + .5, .01, .99)) * vec2(.25, .5), dFdx(q) * vec2(.1175, .235), dFdy(q) * vec2(.1175, .235)).rgb;
    float on = 1. - smoothstep(.93, .96, r); vec3 sewn = mix(vec3(.030, .034, .042), vec3(.60, .56, .47), ink.r); sewn = mix(sewn, trim, ink.g); sewn *= .82 + .3 * g3.g; float gone = smoothstep(.60, .85, g3.g * .6 + g2.r * .45) * .35; c = mix(c, sewn, on * (1. - gone)); ppRough = mix(ppRough, .88, on); ppMetal *= 1. - on; ppHigh += .0006 * on; } }
  // Dust of the valley: up to the knees, on everything that looks up, in every fold.
  float low = smoothstep(.62, .04, vRest.y + .22 * (g1.r - .5) + .10 * (g2.r - .5)), lies = smoothstep(.35, .95, vRestN.y) * (k == 5 ? .12 : .34) * smoothstep(.3, .75, g2.r + .2 * g1.r), kept = smoothstep(.0, -.2, edge) * .30 + .3 * soft * (k == 1 ? 1. : .4);
  ppDust = clamp(low * (.06 + .80 * smoothstep(.30, .80, g2.r * .6 + g1.r * .5)) * (k == 3 || k == 2 || k == 6 ? .62 : 1.) + lies * (k == 3 ? .6 : 1.) + kept * smoothstep(1.7, .3, vRest.y) + .10 * smoothstep(.55, .8, g1.r) * (k == 5 ? .2 : 1.), 0., .93) * (k == 7 || k == 8 ? .15 : 1.);
  vec3 dust = mix(vec3(.27, .155, .083), vec3(.38, .245, .145), g2.g); c = mix(c, dust * (.75 + .35 * g3.g), ppDust * .86); ppRough = mix(ppRough, .96, ppDust); ppMetal *= 1. - ppDust; ppGlow *= 1. - ppDust;
  diffuseColor.rgb = c;
}
`;
const bump = `{ float near = 1. - smoothstep(.002, .007, length(fwidth(vRest))); vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), a = cross(sy, normal), b = cross(normal, sx); float det = dot(sx, a) * faceDirection; vec3 g = sign(det) * (dFdx(ppHigh) * a + dFdy(ppHigh) * b) * near; normal = normalize(max(abs(det), 1e-9) * normal - g); }`;

export interface PaintUniforms extends WorldLight {
  uGrain: T.IUniform<T.DataTexture>;
  uPatches: T.IUniform<T.CanvasTexture>;
  uLook: T.IUniform<T.Vector4[]>;
  uLook2: T.IUniform<T.Vector2[]>;
  uRange: T.IUniform<T.DataTexture>;
  uRangeOn: T.IUniform<number>;
}
export interface Paint {
  material: T.MeshStandardMaterial;
  depth: T.MeshDepthMaterial;
  uniforms: PaintUniforms;
  dispose(): void;
}
export function createPaint({
  light = {},
  quality: _quality = 1,
}: { light?: Partial<WorldLight>; quality?: Quality } = {}): Paint {
  const color = new T.Color(),
    uniforms: PaintUniforms = {
      uGrain: { value: grain() },
      uPatches: { value: patches() },
      uLook: {
        value: LOOKS.map(([c, r]) => {
          color.set(c);
          return new T.Vector4(color.r, color.g, color.b, r);
        }),
      },
      uLook2: { value: LOOKS.map(([, , m, w]) => new T.Vector2(m, w)) },
      hazeColor: light.hazeColor ?? { value: new T.Color(0.7, 0.7, 0.7) },
      hazeDensity: light.hazeDensity ?? { value: 0 },
      uRange: { value: range() },
      uRangeOn: { value: 0 },
      sunDirection: light.sunDirection ?? { value: new T.Vector3(0, 1, 0) },
      sunColor: light.sunColor ?? { value: new T.Color(2, 2, 2) },
      skyColor: light.skyColor ?? { value: new T.Color(0.5, 0.5, 0.5) },
      groundColor: light.groundColor ?? { value: new T.Color(0.2, 0.2, 0.2) },
    };
  const share = (s: T.WebGLProgramParametersWithUniforms) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\n' + vertexPars)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vertex);
  };
  const material = new T.MeshStandardMaterial({ color: 0xffffff });
  material.name = 'people';
  material.onBeforeCompile = (s) => {
    share(s);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\n' + pars)
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + thin)
      .replace('#include <color_fragment>', surface)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(ppRough, .04, 1.);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = clamp(ppMetal, 0., 1.);')
      .replace('#include <normal_fragment_maps>', bump)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += ppGlow;')
      .replace(
        '#include <aomap_fragment>',
        '{ float ao = mix(.12, 1., vShade.x); reflectedLight.indirectDiffuse *= ao; reflectedLight.directDiffuse *= mix(1., smoothstep(0., .45, ao), .6); reflectedLight.indirectSpecular *= mix(1., ao * ao, ppIs(5) ? .15 : 1.); }' +
          mirror,
      )
      .replace(
        '#include <opaque_fragment>',
        '#include <opaque_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, hazeColor, 1. - exp(-hazeDensity * length(vViewPosition)));',
      );
  };
  material.customProgramCacheKey = () => 'people';
  const depth = new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking });
  depth.name = 'people shadow';
  depth.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nflat varying mat4 vWho;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vWho = getBoneMatrix(${COUNT}.);`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nflat varying mat4 vWho;')
      .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n' + thin);
  };
  depth.customProgramCacheKey = () => 'people shadow';
  return {
    material,
    depth,
    uniforms,
    dispose() {
      uniforms.uRange.value.dispose();
      material.dispose();
      depth.dispose();
    },
  };
}
