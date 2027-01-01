import * as T from 'three';
import { seeded } from './fit.ts';
import { worldPars, skyPars, haze, splitShadow } from './shader.ts';
import type { Uniforms } from '../world/types.ts';
import type { Wearer } from './types.ts';

interface EyeOptions {
  plan: Wearer;
  uniforms: Uniforms;
  noise: T.Data3DTexture;
}

const pars = `
varying vec3 vBall, vInto; varying mat3 vBallTurn;
uniform float eyeClosure;
uniform vec3 eyeColor; uniform vec4 eyeShape; // kind of pupil, how open, seed, ring
float eyLid = 1., eyWhite = 0.; vec2 eyAt = vec2(0.);
`;
const surface = `
{
  vec3 n = normalize(vBall), into = normalize(vInto); const float disc = .66, wide = .7;
  vec3 bent = refract(into, normalize(vec3(n.xy * 1.12, n.z)), 1. / 1.376); float t = (disc - n.z) / min(bent.z, -.08); vec2 p = n.xy + bent.xy * max(t, 0.); float r = length(p), side = length(n.xy); eyAt = p / wide;
  vec2 round1 = p / max(r, 1e-4);
  vec4 a = texture(skinNoise, vec3(round1 * .62, r * .16 + eyeShape.z)) * 2. - 1., b = texture(skinNoise, vec3(round1 * 1.9, r * .3 + eyeShape.z)) * 2. - 1., c = texture(skinNoise, vec3(p * .8, eyeShape.z)) * 2. - 1.;
  // Pupil: round, an upright slit, or a bar.
  // Dilate on the shaded side of the head and under the low evening sun.
  vec3 forward = transformDirectionByInverseViewMatrix(normalize(vBallTurn[2]), viewMatrix);
  float daylight = smoothstep(-.31, .79, dot(forward, sunDirection)) * smoothstep(.07, .52, sunDirection.y);
  float open1 = eyeShape.y * mix(1.19, .76, daylight), hole; int kind = int(eyeShape.x + .5);
  if (kind == 0) hole = r - .33 * open1;
  else if (kind == 1) { vec2 q = vec2(abs(p.x), p.y); float k = .56; float bow = (k * k + (.13 * open1) * (.13 * open1)) / (.26 * open1); hole = length(vec2(q.x + bow - .13 * open1, q.y)) - bow; }
  else { float h = .1 + .06 * open1; vec2 q = vec2(p.x, p.y + .10 * p.x * p.x); q.y += .022 * sin(p.x * 17. + 6.28 * eyeShape.z) * smoothstep(-.02, .1, q.y); hole = length(q - vec2(clamp(q.x, -.26, .26), 0.)) - h; }
  float px = .65 * fwidth(hole) + .0025;
  hole += .009 * b.r;
  // The iris is seen through the cornea. Bundles of radial fibres split around
  // dark pits and cross an irregular ring near the pupil (the collarette).
  vec2 thread = round1 + vec2(-round1.y, round1.x) * (.047 * c.a + .024 * a.g);
  vec4 fine = texture(skinNoise, vec3(thread * 2.6, r * 1.9 + eyeShape.z)) * 2. - 1.;
  float fibre = .5 + .48 * a.r + .34 * b.a + .32 * fine.a;
  float crypt = smoothstep(.19, .67, a.g + .51 * b.g + .43 * c.a);
  float band = hole - (.067 + .062 * eyeShape.w + .061 * a.r + .043 * b.g + .023 * fine.g);
  float collar = 1. - smoothstep(.009, .045 + px, abs(band));
  vec3 iris = eyeColor * mix(.34, 1.53, clamp(fibre, 0., 1.));
  iris *= mix(vec3(1.29, .82, .45), vec3(.91, 1.04, 1.17), smoothstep(-.05, .08, band));
  iris *= 1. - .63 * crypt;
  // Fine amber spokes and pale flecks where the outer fibres meet the rim.
  float rays = smoothstep(.38, .77, fine.g + .43 * b.r) * smoothstep(.26, .53, r);
  iris += rays * vec3(.23, .12, .033);
  iris += (eyeColor * vec3(.86, .66, .41) + vec3(.055, .03, .012)) * collar * (.68 + .46 * fine.r);
  float rim = r + .033 * c.r + .022 * a.g;
  iris *= mix(1., .045, smoothstep(wide * .71, wide * .96, rim)) * (1. + .33 * c.g);
  iris *= .18 + .82 * smoothstep(0., .046 + px, hole);
  iris = mix(vec3(.0018, .0015, .0014), iris, smoothstep(-px, px, hole));
  float outside = smoothstep(wide - .02, wide + .05, max(r, side * .97));
  vec3 white = mix(vec3(.16, .1, .07), eyeColor * .25, .5) * (1. + .3 * c.a);
  eyWhite = outside; diffuseColor.rgb = mix(min(iris, vec3(.92)), white * .6, outside);
  // Lids stand around the ball: dark towards the rim, darkest below the upper lid.
  float cover = smoothstep(.27 - 1.24 * eyeClosure, .82 - 1.24 * eyeClosure, n.y);
  eyLid = (1. - .85 * smoothstep(.5, .95, side)) * mix(1., .20, cover);
  // A film gathers under the lid as it crosses the cornea.
  diffuseColor.rgb *= 1. - cover * eyeClosure * .83;
}
`;
const lights = `
void RE_Direct_Eye(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float shade = skShade; skShade = 1.; vec3 l = normalize(directLight.direction * vBallTurn); // into the frame of the ball
  float nl = saturate(dot(geometryNormal, directLight.direction));
  reflectedLight.directSpecular += nl * shade * mix(.3, 1., eyLid) * directLight.color * BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material);
  // The catch light. It is spread over at least a pixel, so it stays when the animal is far away, and the
  // bright sky around the sun keeps a little of it even below a brow.
  vec3 bounceDir = reflect(-geometryViewDir, geometryNormal); vec3 step1 = fwidth(geometryNormal); float glint = saturate(dot(bounceDir, directLight.direction)), wide1 = .0017 + 1.5 * dot(step1, step1);
  reflectedLight.directSpecular += directLight.color * .063 * mix(.11, 1., eyLid) * (mix(.25, 1., shade) * exp(-2. * (1. - glint) / wide1) * min(8., .03 / wide1) + .05 * pow(glint, 14.));
  // The cornea gathers the sun and throws it on the far side of the iris.
  float falls = saturate(l.z + .25) / 1.25, far = saturate(.5 - .5 * dot(eyAt, l.xy / max(.05, length(l.xy))) * 1.1);
  float gather = falls * mix(.35, 2.1, far * far) * mix(1., .6, length(eyAt));
  reflectedLight.directDiffuse += shade * directLight.color * RECIPROCAL_PI * material.diffuseContribution * mix(gather, nl, eyWhite) * mix(.22, 1., eyLid);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Eye
`;
const sky = `
{
  vec3 n = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix), front = transformDirectionByInverseViewMatrix(normalize(vBallTurn[2]), viewMatrix); vec3 m = normalize(mix(front, n, eyWhite)); float open = .5 + .5 * m.y;
  iblIrradiance += (skAbove(m) * open + PI * groundColor * (1. - open)) * eyLid * .8;
  radiance += skMirror(geometryViewDir, geometryNormal, material.roughness) * mix(.12, 1., eyLid);
}
`;

export function createEye({ plan, uniforms, noise }: EyeOptions): T.MeshPhysicalMaterial {
  const skin = plan.skin,
    random = seeded((skin.seed! | 0) * 13 + 3);
  const pick = seeded(((skin.eyeSeed ?? skin.seed)! | 0) * 13 + 3)(),
    shape = plan.form === 'sandworm' ? 1 : pick < 0.4 ? 0 : pick < 0.75 ? 1 : 2;
  const material = new T.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.05, metalness: 0, ior: 1.376 });
  material.name = 'eye';
  const iris = new T.Color(skin.eye || '#8a5a1e');
  const own = {
    ...uniforms,
    skinNoise: { value: noise },
    eyeColor: { value: iris },
    eyeShape: { value: new T.Vector4(shape, 0.7 + 0.5 * random(), random(), random()) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vBall, vInto; varying mat3 vBallTurn;')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n vBall = position; vInto = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; vBallTurn = mat3(normalize(normalMatrix[0]), normalize(normalMatrix[1]), normalize(normalMatrix[2]));',
      );
    shader.fragmentShader = splitShadow(shader.fragmentShader, T.ShaderChunk)
      .replace('#include <common>', '#include <common>\n' + worldPars + pars)
      .replace('#include <color_fragment>', surface)
      .replace(
        '#include <normal_fragment_maps>',
        'normal = normalize(vBallTurn * normalize(vec3(vBall.xy * mix(1.18, 1., smoothstep(.6, .85, length(vBall.xy))), vBall.z)));',
      )
      .replace(
        '#include <lights_physical_pars_fragment>',
        '#include <lights_physical_pars_fragment>\n' + skyPars + lights,
      )
      .replace('#include <lights_fragment_maps>', sky)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + haze);
  };
  material.customProgramCacheKey = () => 'alien eye';
  return material;
}
