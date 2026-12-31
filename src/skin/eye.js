// A living eye on a unit sphere, pupil towards +Z. The cornea is the sphere itself and mirrors sky and
// ground; behind it the look is bent as in water and meets the iris on a flat disc deeper in the eye.
import * as T from 'three'
import {seeded} from './fit.js'
import {worldPars, skyPars, haze, splitShadow} from './shader.js'

const pars = /* glsl */`
varying vec3 vBall, vInto; varying mat3 vBallTurn;
uniform vec3 eyeColor; uniform vec4 eyeShape; // kind of pupil, how open, seed, ring
vec3 eyIris = vec3(0.); float eyLid = 1., eyWhite = 0.; vec2 eyAt = vec2(0.);
`
const surface = /* glsl */`
{
  vec3 n = normalize(vBall), into = normalize(vInto); const float disc = .66, wide = .7;
  vec3 bent = refract(into, normalize(vec3(n.xy * 1.12, n.z)), 1. / 1.376); float t = (disc - n.z) / min(bent.z, -.08); vec2 p = n.xy + bent.xy * max(t, 0.); float r = length(p), side = length(n.xy); eyAt = p / wide;
  vec2 round1 = p / max(r, 1e-4); float px = fwidth(r) + .004;
  vec4 a = texture(skinNoise, vec3(round1 * .62, r * .16 + eyeShape.z)) * 2. - 1., b = texture(skinNoise, vec3(round1 * 1.9, r * .3 + eyeShape.z)) * 2. - 1., c = texture(skinNoise, vec3(p * .8, eyeShape.z)) * 2. - 1.;
  // Pupil: round, an upright slit, or a bar.
  float open1 = eyeShape.y, hole; int kind = int(eyeShape.x + .5);
  if (kind == 0) hole = r - .33 * open1;
  else if (kind == 1) { vec2 q = vec2(abs(p.x), p.y); float k = .56; float bow = (k * k + (.13 * open1) * (.13 * open1)) / (.26 * open1); hole = length(vec2(q.x + bow - .13 * open1, q.y)) - bow; }
  else { float h = .1 + .06 * open1; vec2 q = vec2(p.x, p.y + .10 * p.x * p.x); q.y += .022 * sin(p.x * 17. + 6.28 * eyeShape.z) * smoothstep(-.02, .1, q.y); hole = length(q - vec2(clamp(q.x, -.26, .26), 0.)) - h; }
  hole += .012 * b.r;
  float fibre = .5 + .5 * a.r + .35 * b.a, crypt = smoothstep(.2, .75, a.g + .4 * b.g), collar = exp(-pow((hole - .07) / .05, 2.));
  vec3 iris = eyeColor * mix(.3, 1.45, clamp(fibre, 0., 1.)); iris = mix(iris, eyeColor * vec3(1.45, 1.2, .8) + .015, .45 * collar); iris *= 1. - .55 * crypt * (1. - collar);
  iris *= mix(1., .1, smoothstep(wide * .62, wide * .98, r + .03 * c.r)) * (1. + .35 * c.g); // the dark ring around it
  iris *= smoothstep(-.02, .09, hole) * .6 + .4; iris = mix(iris, vec3(.0025, .002, .002), 1. - smoothstep(-px, px, hole));
  float outside = smoothstep(wide - .02, wide + .05, max(r, side * .97));
  vec3 white = mix(vec3(.16, .1, .07), eyeColor * .25, .5) * (1. + .3 * c.a);
  eyWhite = outside; eyIris = iris; diffuseColor.rgb = mix(iris, white * .6, outside);
  // Lids stand around the ball: dark towards the rim, darkest below the upper lid.
  eyLid = (1. - .85 * smoothstep(.5, .95, side)) * mix(1., .3, smoothstep(.05, .62, n.y));
}
`
const lights = /* glsl */`
void RE_Direct_Eye(const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
  float shade = skShade; skShade = 1.; vec3 l = normalize(directLight.direction * vBallTurn); // into the frame of the ball
  float nl = saturate(dot(geometryNormal, directLight.direction));
  reflectedLight.directSpecular += nl * shade * mix(.3, 1., eyLid) * directLight.color * BRDF_GGX(directLight.direction, geometryViewDir, geometryNormal, material);
  // The catch light. It is spread over at least a pixel, so it stays when the animal is far away, and the
  // bright sky around the sun keeps a little of it even below a brow.
  vec3 bounceDir = reflect(-geometryViewDir, geometryNormal); vec3 step1 = fwidth(geometryNormal); float glint = saturate(dot(bounceDir, directLight.direction)), wide1 = .004 + 1.6 * dot(step1, step1);
  reflectedLight.directSpecular += directLight.color * .045 * (mix(.25, 1., shade) * exp(-2. * (1. - glint) / wide1) * min(6., .03 / wide1) + .05 * pow(glint, 14.));
  // The cornea gathers the sun and throws it on the far side of the iris.
  vec3 in1 = refract(-l, vec3(0., 0., 1.), 1. / 1.376); float falls = saturate(l.z + .25) / 1.25, far = saturate(.5 - .5 * dot(eyAt, normalize(l.xy + 1e-4)) * 1.1);
  float gather = falls * mix(.35, 2.1, far * far) * mix(1., .6, length(eyAt));
  reflectedLight.directDiffuse += shade * directLight.color * RECIPROCAL_PI * material.diffuseContribution * mix(gather, nl, eyWhite) * mix(.22, 1., eyLid);
}
#undef RE_Direct
#define RE_Direct RE_Direct_Eye
`
const sky = /* glsl */`
{
  vec3 n = transformNormalByInverseViewMatrix(geometryNormal, viewMatrix), front = transformDirectionByInverseViewMatrix(normalize(vBallTurn[2]), viewMatrix); vec3 m = normalize(mix(front, n, eyWhite)); float open = .5 + .5 * m.y;
  iblIrradiance += (skAbove(m) * open + PI * groundColor * (1. - open)) * eyLid * .8;
  radiance += skMirror(geometryViewDir, geometryNormal, material.roughness) * mix(.12, 1., eyLid);
}
`

export function createEye({plan, uniforms, noise}) {
  const skin = plan.skin, random = seeded((skin.seed | 0) * 13 + 3), pick = random(), shape = pick < .4 ? 0 : pick < .75 ? 1 : 2
  const material = new T.MeshPhysicalMaterial({color: 0xffffff, roughness: .05, metalness: 0, ior: 1.376})
  material.name = 'eye'
  const iris = new T.Color(skin.eye || '#8a5a1e'), grey = iris.r * .3 + iris.g * .6 + iris.b * .1; iris.lerp(new T.Color(grey, grey, grey), .14)
  const own = {...uniforms, skinNoise: {value: noise}, eyeColor: {value: iris}, eyeShape: {value: new T.Vector4(shape, .7 + .5 * random(), random(), 0)}}
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, own)
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vBall, vInto; varying mat3 vBallTurn;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vBall = position; vInto = position - (inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz; vBallTurn = mat3(normalize(normalMatrix[0]), normalize(normalMatrix[1]), normalize(normalMatrix[2]));')
    shader.fragmentShader = splitShadow(shader.fragmentShader, T.ShaderChunk).replace('#include <common>', '#include <common>\n' + worldPars + pars)
      .replace('#include <color_fragment>', surface)
      .replace('#include <normal_fragment_maps>', 'normal = normalize(vBallTurn * normalize(vec3(vBall.xy * mix(1.18, 1., smoothstep(.6, .85, length(vBall.xy))), vBall.z)));')
      .replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + skyPars + lights)
      .replace('#include <lights_fragment_maps>', sky)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n' + haze)
  }
  material.customProgramCacheKey = () => 'alien eye'
  return material
}
