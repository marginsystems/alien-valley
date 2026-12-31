// How warm an animal is, point by point. Its core glows, legs lose warmth on the way down, horn has none, thin skin gives it away with
// the blood showing through, the head is hot around eyes and mouth. Uses what every body brings, see CONTRACT.md: `tone` and `part`.
import * as T from 'three'
import {COMMON, beacon, fuller} from './glsl.js'

// Skin over bones, for the heat view and for the see-through look alike.
export const BODY_VERTEX = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute vec4 tone, part;
uniform float uGrow, uPixel;
varying vec3 hView, hNormal, hRest; varying vec4 hTone, hPart;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
  hNormal = normalize(transformedNormal); hRest = position; hTone = tone; hPart = part;
  mvPosition.xyz += hNormal * uGrow * uPixel * -mvPosition.z;
  hView = mvPosition.xyz;
  gl_Position = projectionMatrix * mvPosition;
}`

const FRAGMENT = /* glsl */`
#include <common>
${COMMON}
uniform vec3 uSun; uniform vec4 uHead, uScan;         // the middle of the head in the world and its size; the scanner's sheet of light
uniform float uTall, uWarmth, uLuck, uFar, uCool;
varying vec3 hView, hNormal, hRest; varying vec4 hTone, hPart;
void main() {
  vec3 n = normalize(hNormal), v = normalize(-hView), world = (uCam * vec4(hView, 1.)).xyz; float nv = clamp(dot(n, v), 0., 1.);
  vec3 q = hRest / uTall; vec4 a = texture(uHum, q * .42 + uLuck), b = texture(uHum, q * 1.3 + uLuck * 3.1), c = texture(uHum, q * 4.1 + uLuck);
  // Blood near the surface: branching lines, only where the skin is thin.
  float lines = 1. - smoothstep(.0, .07, abs(b.b - .5) * .8 + abs(b.a - .5) * .25), thin = hPart.z;
  float core = smoothstep(.55, 1., hTone.w), limb = smoothstep(0., .9, hTone.w);
  float t = mix(.30, .63, limb) + .10 * core;
  t += .36 * (a.r - .5) + .20 * (b.g - .5) + .08 * (c.b - .5);                      // no two places alike
  t += .20 * hTone.z + .12 * (1. - hTone.x) * core + .06 * hPart.w;                  // folds, armpits, a soft belly
  t += (.20 + .06 * hPart.y) * exp(-dot(world - uHead.xyz, world - uHead.xyz) / (uHead.w * uHead.w));
  t -= .05 * smoothstep(.55, 1., hTone.y);
  t = mix(t, t * (.60 + .42 * lines), thin);
  t = mix(t, .27 + .06 * b.r, hPart.x);                                              // horn, claws, plates
  t *= mix(1., .82, uCool);                                                          // scales keep it in
  // Skin seen at a flat angle gives less: that is what makes a body round in the picture. The side in the sun has a little more.
  t *= mix(.52, 1.06, pow(nv, .65)); t += .045 * max(dot(mat3(uCam) * n, uSun), 0.);
  float hot = clamp(t * uWarmth, 0., 1.);
  hot = max(hot, uFar * .74 * uWarmth);                                              // a few dots far away are all core
  if (uScan.y > 0.) { float at = uScan.x - hRest.z, wide = max(fwidth(hRest.z), 1e-5); hot += uScan.y * (.75 * (1. - smoothstep(0., 1., abs(at) / max(wide * 1.6, uScan.z * .1))) + .22 * step(0., at) * exp(-at / uScan.w)); }
  float cold = 0.; throughAir(cold, hot, world);
  gl_FragColor = vec4(0., min(hot, 1.), .22 + .78 * uFar, 1.);
}`

const EYE_VERTEX = 'varying vec3 hView, hBall; uniform float uGrow, uPixel; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); hBall = position; hView = p.xyz; gl_Position = projectionMatrix * p; }'
const EYE = /* glsl */`
#include <common>
${COMMON}
uniform float uWarmth; varying vec3 hView, hBall;
void main() { vec3 world = (uCam * vec4(hView, 1.)).xyz, b = normalize(hBall); float hot = uWarmth * (.97 - .30 * smoothstep(.72, .9, b.z)), cold = 0.; throughAir(cold, hot, world); gl_FragColor = vec4(0., hot, .3, 1.); }`

const still = {x: 0, y: 0, z: .05, w: .5}
export function createBodies({uniforms}) {
  const worn = new Map(), eye = new T.Vector3(); let spare = null // the first that leaves is kept: with the last material the browser throws the shader away
  // One material for each animal, all of them the same shader.
  function wear(a) {
    let o = worn.get(a); if (o) return o
    const {plan} = a, luck = ((plan.seed ?? 1) * .6180339887) % 1, own = {uHead: {value: new T.Vector4(0, 0, 0, 1)}, uScan: {value: a.skin?.scan ?? new T.Vector4(still.x, still.y, still.z, still.w)}, uTall: {value: plan.height}, uWarmth: {value: .93 + .09 * luck}, uLuck: {value: luck}, uGrow: {value: 0}, uFar: {value: 0}, uCool: {value: plan.skin?.kind === 'scales' ? 1 : plan.skin?.kind === 'smooth' ? .45 : 0}}
    const all = {...uniforms, ...own}, skin = new T.ShaderMaterial({name: 'heat body', uniforms: all, vertexShader: BODY_VERTEX, fragmentShader: FRAGMENT}), ball = new T.ShaderMaterial({name: 'heat eye', uniforms: all, vertexShader: EYE_VERTEX, fragmentShader: EYE})
    worn.set(a, o = {skin, ball, own, dispose() { skin.dispose(); ball.dispose() }}); return o
  }
  return {
    wear,
    // Before a picture: where each head is, and how many dots an animal gets.
    update(animals, camera, lines) {
      eye.setFromMatrixPosition(camera.matrixWorld); const dot = uniforms.uPixel.value
      for (const a of animals) {
        const {own} = wear(a), {head} = a.walker, long = a.plan.head.length, far = Math.max(.5, a.focus.distanceTo(eye)), tall = a.plan.height * 1.25 / (far * dot)
        own.uHead.value.set(head.base.x + head.dir.x * long * .45, head.base.y + head.dir.y * long * .45, head.base.z + head.dir.z * long * .45, long * .62)
        own.uGrow.value = fuller(tall, lines); own.uFar.value = beacon(tall)
      }
      for (const [a, o] of worn) if (!a.group.parent && !animals.includes(a)) { if (spare) o.dispose(); else spare = o; worn.delete(a) }
    },
    dispose() { for (const o of worn.values()) o.dispose(); spare?.dispose(); worn.clear(); spare = null }
  }
}
