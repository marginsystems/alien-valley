// Sand pushed out of a hole banks up around the animal, then slumps into
// the opening and settles. Match the land's height grid, scans, light and
// haze without writing to it or changing the colliders under the herds.
import * as T from 'three'
import {SKY, HAZE, HEIGHT, NOISE} from '../world/glsl.js'
import {SOIL} from '../world/terrain.js'
import {smooth} from './random.js'

const varying = 'varying vec3 vLand, vBerm; varying vec2 vSlope;'
const vertex = /* glsl */`
  vec3 transformed = position;
  vec2 q = position.xz, p = q + modelMatrix[3].xz;
  float s = length(q), t = uPile.x, wide = uPile.y;
  float rubble = noise1(p * .59) - .5, lump = noise1(p * 1.53 + 17.) - .5;
  float ripple = noise1(q * .3 + vec2(0., t * .97)) - .5;
  float r = s + rubble * 1.06 + lump * .51 + .74 * ripple;
  float k = r - wide;
  float inner = smoothstep(-2.6, -.16, k), outer = 1. - smoothstep(-.2, 5.1, k);
  float bank = inner * outer * outer;
  float height = bank * (.94 + .72 * rubble + .58 * lump + .38 * ripple);
  transformed.y = landHeight(p) - modelMatrix[3].y + .124 + uPile.z * (height + lump * .18);
  vLand = transformed + modelMatrix[3].xyz;
  float dark = .25 + .75 * smoothstep(-1.85, .8, k + .68 * rubble);
  vBerm = vec3(dark, bank, outer * uPile.z);
  vSlope = q / max(s, .01) * (outer * (1.3 * bank - 1.65 * (1. - inner) * inner) - .53 * bank);
`

export function createScree(world, scene) {
  const geometry = new T.PlaneGeometry(28, 28, 52, 52).rotateX(-Math.PI * .5)
  const heaps = [0, 1].map(() => {
    const material = new T.MeshStandardMaterial({roughness: .94, transparent: true, depthWrite: false})
    const pile = new T.Vector3()
    material.name = 'displaced sand'
    material.customProgramCacheKey = () => 'displaced sand'
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, world.uniforms, {uPile: {value: pile}})
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\n' + HEIGHT + NOISE + varying + ' uniform vec3 uPile;')
        .replace('#include <begin_vertex>', vertex)
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\n' + SKY + HAZE + SOIL + NOISE + varying)
        .replace('#include <color_fragment>', /* glsl */`
          vec2 p = vLand.xz;
          vec2 dx = dFdx(p), dy = dFdy(p);
          if (vBerm.z < .002) discard;
          float swap = noise1(p * .31) * .7 + noise1(p * 1.3 + 9.) * .3;
          Soil sand = scan(p, dx, dy, 2.9, 1.9, 1., 1. - swap);
          float chip = smoothstep(.22, .8, sand.high);
          diffuseColor.rgb = sand.colour * vBerm.x * (.74 + .24 * chip + .2 * vBerm.y);
          diffuseColor.a = vBerm.z;
          vec2 tilt = sand.slope * .72 + vSlope;
          vec3 raised = normalize(vec3(tilt.x, 1., tilt.y));`)
        .replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(viewMatrix) * raised);')
        .replace('#include <opaque_fragment>', 'outgoingLight = inHaze(outgoingLight, vLand);\n#include <opaque_fragment>')
    }
    const mesh = new T.Mesh(geometry, material)
    mesh.name = 'displaced sand'
    mesh.receiveShadow = true
    mesh.visible = false
    mesh.renderOrder = 948
    mesh.onBeforeRender = (r, s, c, g, m) => g.setDrawRange(0, m === material ? Infinity : 0)
    scene.add(mesh)
    function at(point, time, scale, duration) {
      const phase = time / duration
      mesh.visible = time > -.55 && time < duration + 4.6
      if (!mesh.visible) return
      mesh.position.copy(point)
      const rise = smooth(-.55, .28, time), collapse = smooth(.61, 1.37, phase)
      const width = scale * (6.4 + .14 * Math.sin(2 * Math.PI * 30 * phase) - 5.65 * collapse)
      const strength = rise * (1 - smooth(duration + .15, duration + 4.6, time))
      pile.set(time, width, strength)
    }
    return {at, dispose() { mesh.removeFromParent(); material.dispose() }}
  })
  return {
    at({path, age}, scale, duration) {
      heaps[0].at(path.rise, age, scale, duration)
      heaps[1].at(path.dive, age - path.length / path.speed, scale, duration)
    },
    dispose() { for (const h of heaps) h.dispose(); geometry.dispose() }
  }
}
