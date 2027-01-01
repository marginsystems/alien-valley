import * as THREE from 'three';
import type { Stand, StandOptions } from './types.ts';

export const STAND = `
uniform highp sampler2DShadow uStandMap; uniform mat4 uStandAt; uniform vec3 uStandDot;   // one dot of the map, and 1 once it is drawn
// How much sun the growth of the valley leaves a point, 0..1.
float standing(vec3 p) {
  if (uStandDot.z < .5) return 1.;
  vec3 q = (uStandAt * vec4(p, 1.)).xyz; if (min(q.x, q.y) < .001 || max(q.x, max(q.y, q.z)) > .999) return 1.;
  vec2 d = uStandDot.xy;
  return .25 * (texture(uStandMap, q + vec3(d * vec2(.9, .35), 0.)) + texture(uStandMap, q + vec3(d * vec2(-.35, .9), 0.)) + texture(uStandMap, q + vec3(d * vec2(-.9, -.35), 0.)) + texture(uStandMap, q + vec3(d * vec2(.35, -.9), 0.)));
}
`;

export function createStand({ renderer, uniforms, quality, half = 248 }: StandOptions): Stand {
  const W = quality ? 4096 : 2048,
    H = quality ? 1536 : 768,
    map = new THREE.DepthTexture(W, H, quality ? THREE.UnsignedIntType : THREE.UnsignedShortType),
    target = new THREE.WebGLRenderTarget(W, H, {
      format: THREE.RedFormat,
      type: THREE.UnsignedByteType,
      generateMipmaps: false,
      depthTexture: map,
    });
  map.compareFunction = THREE.LessEqualCompare;
  map.minFilter = map.magFilter = THREE.LinearFilter;
  target.texture.name = 'standing shadows';
  const own = {
    uStandMap: { value: map },
    uStandAt: { value: new THREE.Matrix4() },
    uStandDot: { value: new THREE.Vector3(1 / W, 1 / H, 0) },
  };
  Object.assign(uniforms, own);
  const camera = new THREE.OrthographicCamera(),
    scene = new THREE.Scene(),
    q = new THREE.Vector3();
  renderer.initRenderTarget(target);
  return {
    draw(meshes, sun) {
      const right = new THREE.Vector3(0, 1, 0).cross(sun).normalize(),
        up = sun.clone().cross(right),
        box = new THREE.Box3();
      for (let i = 0; i < 8; i++) {
        q.set(i & 1 ? half : -half, i & 2 ? 14 : -9, i & 4 ? half : -half);
        box.expandByPoint(new THREE.Vector3(q.dot(right), q.dot(up), q.dot(sun)));
      }
      camera.left = box.min.x;
      camera.right = box.max.x;
      camera.bottom = box.min.y;
      camera.top = box.max.y;
      camera.near = 0;
      camera.far = box.max.z - box.min.z + 2;
      camera.position.copy(sun).multiplyScalar(box.max.z + 1);
      camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, sun));
      camera.updateMatrixWorld();
      camera.updateProjectionMatrix();
      const held = renderer.getRenderTarget(),
        auto = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      scene.add(...meshes);
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(held);
      renderer.shadowMap.autoUpdate = auto;
      scene.clear();
      own.uStandAt.value
        .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5 - 0.16 / camera.far, 0, 0, 0, 1)
        .multiply(camera.projectionMatrix)
        .multiply(camera.matrixWorldInverse);
      own.uStandDot.value.z = 1;
    },
    dispose() {
      map.dispose();
      target.dispose();
    },
  };
}
