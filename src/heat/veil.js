// A see-through animal in the plain picture. Nothing of it is painted: what lies behind it is looked up a little to the side, as through
// a body of clear jelly. Standing still it is a slight bend along its outline; moving, the bend flows. Close by one finds legs, head
// and a wet glint.
//
// It is drawn after everything solid and after the sky, so the copy of the picture it looks into holds all of that and never itself.
import * as T from 'three'
import {LAND} from '../world/glsl.js'
import {clamp, smooth} from '../animal/random.js'

// How strong each part is. `amount` in the page of tools/heat tries others.
export const LOOK = {
  bend: .060,        // metres of shift at the rim of a body one metre high that stands still
  stir: .17,         // the same added when it runs
  rim: .18,          // light lost along the outline
  sky: .34,          // sky mirrored at a flat angle
  wet: .50,          // the glint of the sun
  milk: .12,         // how much of a body there is from close by
  near: [3.2, 7.5],  // metres between which that comes
  still: .52         // what is left of outline and body further off, where one has to look for it; gone at 34 metres
}
// 0 at rest, 1 in a run. A body that breathes is never quite still.
export const stirred = (speed, turn, plan, breath = 0) => clamp(.07 + .03 * breath + .40 * smooth(0, 1, speed / plan.walk) + .50 * smooth(1, 1 + .6 * (plan.top / plan.walk - 1), speed / plan.walk) + .16 * smooth(.1, 1.2, Math.abs(turn)), 0, 1)

const VERTEX = /* glsl */`
#include <common>
#include <skinning_pars_vertex>
attribute vec4 tone, part;
uniform float uStir, uTall;
varying vec3 vView, vNormal_, vRest; varying vec4 vTone, vPart;
void main() {
  #include <beginnormal_vertex>
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <defaultnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.);
  vNormal_ = normalize(transformedNormal); vRest = position; vTone = tone; vPart = part;
  mvPosition.xyz += vNormal_ * uTall * .012 * uStir;
  vView = mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;
}`
const SHARED = /* glsl */`
#include <common>
#include <dithering_pars_fragment>
uniform highp sampler3D uHum; uniform sampler2D uBehind; uniform mat4 uCam; uniform vec4 uStorm;
uniform vec3 sunDirection, sunColor, skyColor, groundColor;
uniform vec2 uDots, uNear; uniform float uTall, uStir, uTime, uFocal, uStrong, uDusty;
uniform float uBend, uStirred, uRim, uSky, uWet, uMilk, uStill, uFoot;
${LAND}
vec3 behind(vec2 at) { at = 1. - abs(1. - abs(at)); return sRGBTransferEOTF(vec4(textureLod(uBehind, at, 0.).rgb, 1.)).rgb; }
// Light that the body adds, brought into the picture the way the camera brings everything else.
vec3 seen(vec3 c) {
#ifdef TONE_MAPPING
  return toneMapping(c);
#else
  return c;
#endif
}
`
const FRAGMENT = /* glsl */`${SHARED}
varying vec3 vView, vNormal_, vRest; varying vec4 vTone, vPart;
void main() {
  float far = length(vView); vec3 v = -vView / far, n = normalize(vNormal_); if (dot(n, v) < 0.) n = -n;
  vec3 q = vRest / uTall, world = (uCam * vec4(vView, 1.)).xyz; float near = 1. - smoothstep(uNear.x, uNear.y, far), faint = (1. - near) * (1. - smoothstep(9., 34., far)) * uStill * (.75 + 1.1 * uStir) * mix(1.5, 1., smoothstep(.5, 1.8, uTall));
  // The skin is never smooth. Up close its grain, further off only slow swells that run along the body.
  vec3 flow = vec3(0., -.05, .34) * uTime, slow = texture(uHum, q * .55 + flow * .5).rga - .5, quick = texture(uHum, q * 1.5 + flow * 1.3 + slow * .12).gba - .5;
  vec3 fine = texture(uHum, q * 9.).bab - .5; float dot_ = fwidth(q.x) + fwidth(q.y) + fwidth(q.z);
  vec3 bumps = mat3(viewMatrix) * (fine * .10 * smoothstep(.02, .004, dot_));
  vec3 m = normalize(n + bumps); float nv = clamp(dot(m, v), 0., 1.), flat_ = 1. - nv;
  // Where the body turns away within a dot or two there is no room for an outline: it would be a scratch, and it would crawl.
  float room = 1. / (1. + 7. * fwidth(nv));

  // Where the light comes from: the body bends it most along its outline, the swirl most where one looks straight in.
  float bend = uTall * (uBend + uStirred * uStir) * uStrong, thin = mix(1., .45, vPart.z);
  vec2 lens = -m.xy * (.30 + 1.05 * flat_ * flat_) * thin * mix(.45, 1., room), swirl = (slow.xy * 1.1 + quick.xy * .9) * 2.4 * smoothstep(.0, .45, nv) * (.10 + 1.5 * uStir);
  // It never bends less than two dots or so while one could still find it, however far it is.
  float dots = max(bend * uFocal / far, uDots.y * (.005 + .010 * uStir) * smoothstep(55., 25., far) * uStrong); vec2 shift = (lens + swirl * (.35 + uStir)) * dots; float most = .055 * uDots.y; shift *= most / (most + length(shift));
  vec2 at = gl_FragCoord.xy + shift, size = 1. / uDots;
  // Jelly is not window glass: the picture behind it loses its finest grain. On stones and sand that is what gives a small one away.
  float r = clamp(max(uTall * .0065 * (1. + 2. * uStir) * uFocal / far, uDots.y * .0018 * smoothstep(40., 18., far)), .0, 7.) * uStrong; vec2 e = vec2(r, r * .4);
  vec3 c = behind(at * size) * .28 + (behind((at + e.xy) * size) + behind((at - e.xy) * size) + behind((at + vec2(-e.y, e.x)) * size) + behind((at - vec2(-e.y, e.x)) * size)) * .18;

  // Dust between the body and what lies behind it is not in that picture yet: the storm only fills the way up to the body.
  // How long that way is follows from where the look past the body would meet the ground.
  if (uDusty > 0.) {
    vec3 way = (world - uCam[3].xyz) / far; float on = way.y < -.002 ? max((uCam[3].y - uFoot) / -way.y - far, 0.) : 400.;
    c = mix(c, seen(skyColor * vec3(.445, .288, .172)), uDusty * (1. - exp(-.19 * on)));
  }

  Land land = landAt(world.xz, vec2(.05, 0.), vec2(0., .05)); vec3 N = normalize(mat3(uCam) * m); float day = land.sun, open = land.open;
  float rim = pow(flat_, 2.6) * room, thick = mix(rim, .35 * flat_ + .65 * rim, near) + faint * (.22 + 1.1 * pow(flat_, 1.5));
  c *= 1. - vec3(.90, .96, 1.) * uRim * thick * uStrong * thin * (1. + .8 * near);
  // Sky and ground mirrored at a flat angle; weak, because the skin is soft and not polished.
  vec3 R = reflect(-v, m), W = mat3(uCam) * R; float fresnel = .02 + .98 * pow(flat_, 5.);
  vec3 add = mix(groundColor, skyColor, smoothstep(-.15, .35, W.y)) * open * fresnel * uSky * room;
  // The glint.
  vec3 L = normalize((viewMatrix * vec4(sunDirection, 0.)).xyz), H = normalize(L + v); float a = .30 + 1.5 * dot_, a2 = a * a * a * a, nh = clamp(dot(normalize(n + bumps * 1.8), H), 0., 1.), nl = clamp(dot(m, L), 0., 1.), D = a2 / (3.14159 * pow(nh * nh * (a2 - 1.) + 1., 2.));
  add += sunColor * day * nl * min(D, 4.) * .022 * uWet * (.35 + .65 * near) * room * room;
  // Something is there after all: a trace of milk in the thick parts, light that comes through from the far side, darker folds.
  float body = uMilk * (near + .85 * faint) * (.45 + .55 * vTone.w);
  vec3 lit = (sunColor * day * (.20 + .80 * max(dot(N, sunDirection) * .6 + .4, 0.)) * .32 + skyColor * open * (.55 + .45 * N.y)) * vec3(.33, .30, .26) * (1. - .45 * vTone.z);
  c = mix(c, seen(lit), body * uStrong); c *= 1. - near * uStrong * .22 * vTone.z;
  c += seen(add) * uStrong;
  // In a storm sand strikes the side the wind comes from and runs along the outline.
  if (uDusty > 0.) {
    float windward = clamp(-dot(N, vec3(uStorm.x, 0., uStorm.y)) , 0., 1.); vec3 s = vec3(dot(world, vec3(uStorm.x, 0., uStorm.y)) * .22 - uTime * 2.1, world.y * 2.6, dot(world, vec3(uStorm.y, 0., -uStorm.x)) * 1.9);
    float line = smoothstep(.52, .74, texture(uHum, s).b * .6 + texture(uHum, s * 2.3).a * .5), much = line * (.25 + .75 * pow(flat_, 1.3)) + .30 * pow(flat_, 3.);
    c = mix(c, seen(skyColor * vec3(.74, .55, .37)), clamp(much * uDusty * .85, 0., 1.)); c *= 1. - .28 * uDusty * (1. - windward) * pow(flat_, 1.6);
  }
  gl_FragColor = sRGBTransferOETF(vec4(clamp(c, 0., 1.), 1.));
  #include <dithering_fragment>
}`
// Eyes stay the last thing one finds: a darker drop in the head, from a few metres on.
const EYE_VERTEX = 'varying vec3 vView, vNormal_, vBall; void main() { vec4 p = modelViewMatrix * vec4(position, 1.); vNormal_ = normalize(normalMatrix * normal); vBall = position; vView = p.xyz; gl_Position = projectionMatrix * p; }'
const EYE = /* glsl */`${SHARED}
varying vec3 vView, vNormal_, vBall;
void main() {
  float far = length(vView), near = 1. - smoothstep(uNear.x, uNear.y, far); vec3 v = -vView / far, n = normalize(vNormal_), b = normalize(vBall);
  vec3 L = normalize((viewMatrix * vec4(sunDirection, 0.)).xyz); float nv = clamp(dot(n, v), 0., 1.), iris = smoothstep(.66, .80, b.z), pupil = smoothstep(.90, .95, b.z);
  vec3 c = behind((gl_FragCoord.xy - n.xy * uTall * .02 * uFocal / far) / uDots);
  c = mix(c, c * .42 + seen(skyColor * vec3(.20, .13, .06)), iris * near * .75); c = mix(c, c * .12, pupil * near * .85); c *= 1. - .25 * near * pow(1. - nv, 2.);
  c += seen(sunColor) * smoothstep(.985, .996, dot(normalize(L + v), n)) * .55 * near;
  gl_FragColor = sRGBTransferOETF(vec4(clamp(c, 0., 1.), 1.));
}`

export function createVeil({renderer, scene, camera, world, uniforms, quality}) {
  const gl = renderer.getContext(), light = world.light, U = world.uniforms, worn = new Map(), size = new T.Vector2(), sphere = new T.Sphere(), frustum = new T.Frustum(), matrix = new T.Matrix4()
  const shared = {
    ...uniforms, uBehind: {value: null}, uDots: {value: new T.Vector2(1, 1)}, uTime: {value: 0}, uFocal: {value: 1000}, uStrong: {value: 1}, uDusty: {value: 0}, uNear: {value: new T.Vector2(...LOOK.near)},
    sunDirection: light.sunDirection, sunColor: light.sunColor, skyColor: light.skyColor, groundColor: light.groundColor, uLandNear: U.uLandNear, uLandFar: U.uLandFar, uCover: U.uCover, uLandFine: U.uLandFine, uFineIn: U.uFineIn, uFineAt: U.uFineAt,
    uBend: {value: LOOK.bend}, uStirred: {value: LOOK.stir}, uRim: {value: LOOK.rim}, uSky: {value: LOOK.sky}, uWet: {value: LOOK.wet}, uMilk: {value: LOOK.milk}, uStill: {value: LOOK.still}
  }
  let copy = null, own = null, done = -1, copies = 0, idle = 0, spare = null // the materials of the first that leaves stay, and with them the shader

  // The picture so far, once for each picture and only while such an animal is in it.
  function take(r) {
    const frame = r.info.render.frame; if (frame === done) return; done = frame; copies++; idle = 0
    const target = r.getRenderTarget(); if (target) size.set(target.width, target.height); else r.getDrawingBufferSize(size)
    if (!copy || copy.image.width !== size.x || copy.image.height !== size.y) {
      copy?.dispose(); copy = new T.FramebufferTexture(size.x, size.y); copy.minFilter = copy.magFilter = T.LinearFilter; copy.generateMipmaps = false; copy.name = 'behind the veil'
      if (own) { gl.deleteFramebuffer(own); own = null } r.initTexture(copy)
    }
    shared.uBehind.value = copy; shared.uDots.value.copy(size)
    const many = target && r.properties.get(target).__webglMultisampledFramebuffer
    if (!many) { r.copyFramebufferToTexture(copy); return }
    // A picture with several samples cannot be copied, only resolved.
    if (!own) { own = gl.createFramebuffer(); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, own); gl.framebufferTexture2D(gl.DRAW_FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.properties.get(copy).__webglTexture, 0) }
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, many); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, own); gl.blitFramebuffer(0, 0, size.x, size.y, 0, 0, size.x, size.y, gl.COLOR_BUFFER_BIT, gl.NEAREST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, many)
  }

  // A shadow with holes, two by two dots: the lookup of the shadow map makes an even half shade of it. Denser at the rim, like glass.
  const depth = new T.MeshDepthMaterial(); depth.name = 'veil shadow'; depth.customProgramCacheKey = () => 'veil shadow'
  depth.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vFacing;').replace('#include <skinning_vertex>', `#include <skinning_vertex>
      vFacing = 0.;
      #ifdef USE_SKINNING
      { mat4 bones = skinWeight.x * boneMatX + skinWeight.y * boneMatY + skinWeight.z * boneMatZ + skinWeight.w * boneMatW; vFacing = abs(normalize(mat3(modelViewMatrix) * (bindMatrixInverse * bones * bindMatrix * vec4(normal, 0.)).xyz).z); }
      #endif`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vFacing;').replace('void main() {', `void main() {
      { ivec2 d = ivec2(gl_FragCoord.xy) & 1; float rank = float((d.x ^ d.y) * 2 + d.y) * .25 + .125; if (rank > mix(.50, .25, smoothstep(.15, .5, vFacing))) discard; }`)
  }

  function wear(a) {
    if (worn.has(a)) return worn.get(a)
    const mine = {uTall: {value: a.plan.height * (a.plan.stance === 'sprawl' ? 1.25 : 1)}, uStir: {value: .1}, uFoot: {value: 0}}, all = {...shared, ...mine}, plain = {depthWrite: true, transparent: true, blending: T.NoBlending, forceSinglePass: true, dithering: true}
    const skin = new T.ShaderMaterial({name: 'veil', uniforms: all, vertexShader: VERTEX, fragmentShader: FRAGMENT, ...plain}), ball = new T.ShaderMaterial({name: 'veil eye', uniforms: all, vertexShader: EYE_VERTEX, fragmentShader: EYE, ...plain})
    const {mesh, shade} = a, before = mesh.onBeforeRender, shadeBefore = shade.onBeforeRender, depthBefore = shade.customDepthMaterial
    const mats = [mesh.material, ...a.eyes.map(e => e.material)], shadows = [mesh.receiveShadow, ...a.eyes.map(e => e.receiveShadow)]
    mesh.material = skin; for (const e of a.eyes) { e.material = ball; e.receiveShadow = false } mesh.receiveShadow = false
    mesh.onBeforeRender = function (r, s, c, g, m) {
      before.apply(this, arguments); if (m !== skin) return
      sphere.set(a.focus, a.size); frustum.setFromProjectionMatrix(matrix.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse), c.coordinateSystem, c.reversedDepth); if (frustum.intersectsSphere(sphere) || !copy) take(r)
      shared.uFocal.value = .5 * shared.uDots.value.y * c.projectionMatrix.elements[5]
    }
    // Nothing of it darkens the ground from above, and its shadow is weak.
    shade.onBeforeRender = (r, s, c, g) => g.setDrawRange(0, 0); shade.customDepthMaterial = depth
    // Back to the animal as it was before: its own materials, shadows and callbacks, and no veil.
    const o = {skin, ball, mine, stir: .1, dispose(keep = false) {
      mesh.material = mats[0]; mesh.receiveShadow = shadows[0]; mesh.onBeforeRender = before
      a.eyes.forEach((e, i) => { e.material = mats[i + 1]; e.receiveShadow = shadows[i + 1] })
      shade.onBeforeRender = shadeBefore; shade.customDepthMaterial = depthBefore; a.veiled = null
      if (!keep) { skin.dispose(); ball.dispose() }
    }}
    worn.set(a, o); a.veiled = o; return o
  }
  return {
    uniforms: shared, wear, get size() { return worn.size }, get copies() { return copies },
    each(f) { for (const [a, o] of worn) f(a, o) },
    update(dt, storm, eye) {
      shared.uTime.value = (shared.uTime.value + dt) % 5000; shared.uDusty.value = storm > .02 ? smooth(.1, .8, storm) : 0
      for (const [a, o] of worn) {
        if (!a.group.parent) { o.dispose(!spare); spare ??= [o.skin, o.ball]; worn.delete(a); continue }
        const w = a.walker, want = stirred(Math.abs(w.v), w.w, a.plan, w.lungs ?? 0), k = 1 - Math.exp(-dt / (want > o.stir ? .28 : 1.5)); o.stir += (want - o.stir) * k; o.mine.uStir.value = o.stir; o.mine.uFoot.value = a.focus.y - a.plan.height * .55
        o.ball.visible = !eye || a.focus.distanceTo(eye) < LOOK.near[1] + 2 + a.size
      }
      if (copy && (idle += dt) > 12) { // none in sight for a while
        copy.dispose(); copy = null; if (own) { gl.deleteFramebuffer(own); own = null } }
    },
    dispose() { for (const o of worn.values()) o.dispose(); spare?.forEach(m => m.dispose()); worn.clear(); depth.dispose(); copy?.dispose(); if (own) gl.deleteFramebuffer(own); copy = own = null }
  }
}
