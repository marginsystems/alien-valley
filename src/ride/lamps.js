// The lamps of the crawler. Two real lights belong to whichever machine with its lamps on is nearest: the nose throws a beam, the
// bar on the roof floods what lies around. In thick dust each lamp also has a ball of light, laid over the storm like the pod's.
import * as T from 'three'
import {HULL, K} from './plan.js'

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
const WARM = new T.Color(1, .84, .62), RED = new T.Color(1, .10, .04)
const BALLS = [[-1.12, .97, 8.0, 1.5, 1, 0], [1.12, .97, 8.0, 1.5, 1, 0], [-.72, 2.55, 5.4, 1.3, 1, 0], [.72, 2.55, 5.4, 1.3, 1, 0], [-1.24, 1.12, -7.9, .8, -1, 1], [1.24, 1.12, -7.9, .8, -1, 1], [0, -.6, 14, 6, 0, 0]] // place (C), size in metres, which way it looks (0: the lit dust ahead, seen from behind), red
const BEAMS = [[-1.12, .97, 8.1, -1.9, -1.0, 24, 2.6], [1.12, .97, 8.1, 1.9, -1.0, 24, 2.6]] // from, to, how wide in metres there
const ONE = BALLS.length + BEAMS.length, MOST = 4              // glows of one machine, and how many machines glow: the nearest

// A light more means new shaders for everything. So a page may ask for the lamps before it compiles anything; the crawler comes later.
let early = null
export function lampsAhead({scene, quality}) { const nose = new T.SpotLight(WARM, 0, 60, .46, .85, 1.7), roof = quality ? new T.SpotLight(WARM, 0, 40, 1.0, .9, 1.7) : null, all = roof ? [nose, roof] : [nose]; for (const l of all) { l.castShadow = false; scene.add(l, l.target) } return early = {scene, nose, roof, all} }

export function createLamps({renderer, scene, world, quality}) {
  const {nose, roof, all} = early?.scene === scene ? early : lampsAhead({scene, quality}); early = null
  const g = new T.InstancedBufferGeometry(), at = new T.InstancedBufferAttribute(new Float32Array(MOST * ONE * 3), 3), shine = new T.InstancedBufferAttribute(new Float32Array(MOST * ONE * 4), 4), to = new T.InstancedBufferAttribute(new Float32Array(MOST * ONE * 4), 4); g.setAttribute('position', new T.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('at', at); g.setAttribute('shine', shine); g.setAttribute('to', to); g.instanceCount = 0
  const material = new T.ShaderMaterial({name: 'ride glow', toneMapped: false, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcColorFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    vertexShader: 'attribute vec3 at; attribute vec4 shine, to; varying vec2 vAt; varying vec3 vShine; varying float vCore; void main() { vec4 e = viewMatrix * vec4(at, 1.); vAt = position.xy; vShine = shine.rgb; vCore = to.w < 0. ? 1e3 : shine.w / .09; if (to.w > 0.) { float t = position.y * .5 + .5; vec3 p = mix(at, to.xyz, t), side = normalize(cross(to.xyz - at, cameraPosition - p)); e = viewMatrix * vec4(p + side * position.x * mix(.22, to.w, t), 1.); vCore = -1.; } else e.xy += position.xy * shine.w; gl_Position = projectionMatrix * e; if (dot(shine.rgb, vec3(1.)) < .004 || e.z > -.3) gl_Position = vec4(2., 2., 2., 1.); }',
    fragmentShader: 'varying vec2 vAt; varying vec3 vShine; varying float vCore; void main() { float r = length(vAt), edge = max(0., 1. - r), soft = .30 * edge * edge * edge + .30 * exp(-r * r * 24.) * edge + .6 * exp(-r * r * vCore * vCore * .2); if (vCore < 0.) { float t = vAt.y * .5 + .5; soft = exp(-vAt.x * vAt.x * 5.) * (1. - vAt.x * vAt.x) * smoothstep(0., .05, t) * pow(1. - t, 1.6) * .40; } vec3 c = vShine * soft; float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); gl_FragColor = vec4(max(vec3(0.), c + (n - .5) / 255. * step(.002, c.r)), 1.); }'})
  const ball = new T.Mesh(g, material), mini = new T.Scene(), p = new T.Vector3(), way = new T.Vector3(), C = new T.Color(); ball.frustumCulled = false; mini.add(ball); let on = false, hung = false, before = null
  function after(r, s, camera) { before.apply(this, arguments); if (!on || !camera.isPerspectiveCamera || r.getRenderTarget()) return; const tidy = r.autoClear, reset = r.info.autoReset; r.autoClear = false; r.info.autoReset = false; r.render(mini, camera); r.autoClear = tidy; r.info.autoReset = reset }
  const spot = (light, m, x, y, z, tx, ty, tz) => { light.position.set(x, y, z).multiplyScalar(K).applyMatrix4(m); light.target.position.set(tx, ty, tz).multiplyScalar(K).applyMatrix4(m); light.updateMatrixWorld(); light.target.updateMatrixWorld() }
  return {
    lights: all,
    // rides: [{group, shine 0..1 (its lamps), glow 0..1 (its brake lights)}], eye: where the picture is taken from
    update(rides, eye) {
      let best = null, near = 1e9; for (const r of rides) if (r.shine > .01) { const d = r.group.position.distanceToSquared(eye); if (d < near) { near = d; best = r } }
      if (best) { const m = best.group.matrixWorld; spot(nose, m, 0, 1.05, 8.2, 0, -2.3, 24); nose.intensity = 1500 * best.shine; if (roof) { spot(roof, m, 0, 2.7, 5.6, 0, -4, 15); roof.intensity = 420 * best.shine } } else for (const l of all) l.intensity = 0
      const sun = world.light.sunColor?.value, full = world.weather?.full?.sun, thick = sun && full ? 1 - smooth(.12, .55, sun.r / Math.max(full.r, 1e-4)) : 0; on = false; let n = 0; if (thick > .01) {
        if (!hung) { hung = true; before = scene.onAfterRender; scene.onAfterRender = after }
        const far2 = r => r.group.position.distanceToSquared(eye), those = rides.length > MOST ? [...rides].sort((a, b) => far2(a) - far2(b)).slice(0, MOST) : rides
        for (const r of those) { const e = r.group.matrixWorld.elements; for (const [x, y, z, wide, face, red] of BALLS) { p.set(x * K, y * K, z * K).applyMatrix4(r.group.matrixWorld); way.copy(eye).sub(p); const far = way.length(), ahead = (way.x * e[8] + way.y * e[9] + way.z * e[10]) / (far || 1), much = (red ? .35 * r.shine + .9 * r.glow : r.shine * (face ? 1.15 : .55)) * thick * (face ? smooth(-.25, .55, ahead * face) : smooth(.2, .8, -ahead)) * Math.exp(-Math.pow(far / 26, 1.7)) * smooth(1, 3.5, far); C.copy(red ? RED : WARM); at.setXYZ(n, p.x, p.y, p.z); shine.setXYZW(n, C.r * much, C.g * much, C.b * much, wide * (1 + far * .035)); to.setXYZW(n, 0, 0, 0, face ? 0 : -1); n++; on ||= much > .004 }
          for (const [x, y, z, tx, ty, tz, wide] of BEAMS) { p.set(x * K, y * K, z * K).applyMatrix4(r.group.matrixWorld); way.copy(eye).sub(p); const far = way.length(), look = (way.x * e[8] + way.y * e[9] + way.z * e[10]) / (far || 1), much = r.shine * thick * .8 * Math.exp(-Math.pow(far / 24, 1.7)) * (.45 + .55 * smooth(-.6, .3, look)); at.setXYZ(n, p.x, p.y, p.z); way.set(tx * K, ty * K, tz * K).applyMatrix4(r.group.matrixWorld); to.setXYZW(n, way.x, way.y, way.z, wide); shine.setXYZW(n, WARM.r * much, WARM.g * much, WARM.b * much, 1); n++ } }
        g.instanceCount = n; at.needsUpdate = shine.needsUpdate = to.needsUpdate = true
      }
    },
    dispose() { for (const l of all) { scene.remove(l, l.target); l.dispose() } if (hung && scene.onAfterRender === after) scene.onAfterRender = before; on = false; g.dispose(); material.dispose() }
  }
}
