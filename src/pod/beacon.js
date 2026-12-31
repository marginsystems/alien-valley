// Lamps in thick dust: a soft ball of light around the lamp on the mast, the one over the door and the open doorway. The
// storm is laid over the finished picture and takes every lamp with it after a few metres, so these are laid over the
// storm, with a reach of their own: clear at 10 m, a hint at 25, gone at 40. In clean air there is nothing to see here.
import * as T from 'three'
import {LAMPS} from './model.js'
import {DOOR} from './plan.js'

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export function createBeacon({renderer, scene, group, lamps}) {
  // Where, how wide the ball is in metres, how it is seen from behind (1 not at all), its colour now.
  const list = [{at: LAMPS.mast, wide: 1.7, back: 0, k: 1}, {at: {x: LAMPS.door.x, y: LAMPS.door.y, z: LAMPS.door.z + .1}, wide: 1.9, back: 1, k: .85}, {at: {x: 0, y: (DOOR.low + DOOR.high) / 2, z: 1.7}, wide: 2.6, back: 1, k: .42}]
  const g = new T.InstancedBufferGeometry(), shine = new T.InstancedBufferAttribute(new Float32Array(12), 4), where = new T.InstancedBufferAttribute(new Float32Array(9), 3); g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('shine', shine); g.setAttribute('at', where); g.instanceCount = 3
  const material = new T.ShaderMaterial({toneMapped: false, transparent: true, depthTest: false, depthWrite: false, blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneMinusSrcColorFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    vertexShader: 'attribute vec3 at; attribute vec4 shine; varying vec2 vAt; varying vec3 vShine; varying float vCore; void main() { vec4 e = viewMatrix * vec4(at, 1.); vAt = position.xy; vShine = shine.rgb; vCore = shine.w / .07; e.xy += position.xy * shine.w; gl_Position = projectionMatrix * e; if (dot(shine.rgb, vec3(1.)) < .004) gl_Position = vec4(2., 2., 2., 1.); }',
    fragmentShader: 'varying vec2 vAt; varying vec3 vShine; varying float vCore; void main() { float r = length(vAt), edge = max(0., 1. - r); float soft = .34 * edge * edge * edge + .30 * exp(-r * r * 26.) * edge + .5 * exp(-r * r * vCore * vCore * .16); vec3 c = vShine * soft; float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); gl_FragColor = vec4(max(vec3(0.), c + (n - .5) / 255. * step(.002, c.r)), 1.); }'})
  const ball = new T.Mesh(g, material), mini = new T.Scene(), p = new T.Vector3(), way = new T.Vector3(), peak = new T.Color(); ball.frustumCulled = false; mini.add(ball); mini.matrixWorldAutoUpdate = false
  let on = false, now = 0, hung = null, before = null; const ready = renderer.compileAsync?.(mini, new T.PerspectiveCamera()).catch(() => {})
  function after(r, s, camera) { before.apply(this, arguments); if (!on || !camera.isPerspectiveCamera || r.getRenderTarget()) return; const tidy = r.autoClear, reset = r.info.autoReset; r.autoClear = false; r.info.autoReset = false; r.render(mini, camera); r.autoClear = tidy; r.info.autoReset = reset }
  return {
    ready,
    update(dt, {eye, storm, within, open}) {
      now += dt; const much = smooth(.3, .85, storm) * (1 - within); on = much > .004 && !!eye; if (!on) return
      if (!hung) { hung = true; before = scene.onAfterRender; scene.onAfterRender = after } // after the storm's own, which hangs there by now
      for (const [i, l] of list.entries()) {
        p.set(l.at.x, l.at.y, l.at.z).applyMatrix4(group.matrixWorld); where.setXYZ(i, p.x, p.y, p.z); way.copy(eye).sub(p); const far = way.length(), e = group.matrixWorld.elements, face = (way.x * e[8] + way.z * e[10]) / (far || 1)
        const gust = .80 + .20 * Math.sin(now * 1.3 + i * 2) * Math.sin(now * .47 + i), seen = l.back ? smooth(-.15, .45, face) : 1; let k = l.k * much * gust * seen * 1.25 * Math.exp(-Math.pow(far / 20, 1.8)) * smooth(.6, 2.4, far); if (i === 2) k *= open
        lamps[i](peak); shine.setXYZW(i, Math.min(1, peak.r) * k, Math.min(1, peak.g) * k, Math.min(1, peak.b) * k, l.wide * (1 + far * .03))
      }
      where.needsUpdate = shine.needsUpdate = true
    },
    dispose() { if (hung && scene.onAfterRender === after) scene.onAfterRender = before; on = false; g.dispose(); material.dispose() }
  }
}
