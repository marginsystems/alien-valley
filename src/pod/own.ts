import * as T from 'three';
import type { Point3, WorldLight } from '../world/types.ts';

export interface OwnShadowOptions {
  renderer: T.WebGLRenderer;
  world: { light: Pick<WorldLight, 'sunDirection'> };
  size?: number;
  reach?: number;
}

export interface OwnShadow {
  map: T.IUniform<T.DepthTexture>;
  matrix: T.IUniform<T.Matrix4>;
  texel: T.IUniform<number>;
  target: T.WebGLRenderTarget;
  draw(group: T.Object3D, middle: T.Vector3, sun?: Point3): void;
  dispose(): void;
}

export function createOwnShadow({ renderer, world, size = 2048, reach = 3.9 }: OwnShadowOptions): OwnShadow {
  const target = new T.WebGLRenderTarget(size, size, {
    format: T.RedFormat,
    type: T.UnsignedByteType,
    depthTexture: new T.DepthTexture(size, size, T.UnsignedIntType),
    minFilter: T.NearestFilter,
    magFilter: T.NearestFilter,
    generateMipmaps: false,
  });
  const d = target.depthTexture!;
  d.compareFunction = T.LessEqualCompare;
  d.minFilter = d.magFilter = T.LinearFilter;
  const camera = new T.OrthographicCamera(-reach, reach, reach, -reach, 0.5, reach * 4),
    scene = new T.Scene(),
    material = new T.MeshBasicMaterial({ colorWrite: false, side: T.DoubleSide }),
    matrix = { value: new T.Matrix4() },
    half = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
  scene.overrideMaterial = material;
  scene.matrixWorldAutoUpdate = false;
  const at = new T.Vector3();
  return {
    map: { value: d },
    matrix,
    texel: { value: (2 * reach) / size },
    target,
    draw(group, middle, sun = world.light.sunDirection.value) {
      at.copy(middle).addScaledVector(sun, reach * 2);
      camera.position.copy(at);
      camera.up.set(0, 1, 0);
      camera.lookAt(middle);
      camera.updateMatrixWorld();
      matrix.value.multiplyMatrices(half, camera.projectionMatrix).multiply(camera.matrixWorldInverse);
      const before = renderer.getRenderTarget(),
        auto = renderer.autoClear,
        shadows = renderer.shadowMap.autoUpdate,
        parent = group.parent,
        reset = renderer.info.autoReset,
        tone = renderer.toneMapping;
      group.updateWorldMatrix(true, true);
      renderer.shadowMap.autoUpdate = false;
      renderer.info.autoReset = false;
      renderer.autoClear = true;
      scene.children = [group];
      const hidden: T.Object3D[] = [];
      group.traverse((o) => {
        if (((o as T.Mesh).isMesh || (o as T.Points).isPoints) && !o.castShadow && !o.userData.own && o.visible) {
          o.visible = false;
          hidden.push(o);
        }
      });
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
      for (const o of hidden) o.visible = true;
      scene.children = [];
      group.parent = parent;
      renderer.autoClear = auto;
      renderer.shadowMap.autoUpdate = shadows;
      renderer.info.autoReset = reset;
      renderer.toneMapping = tone;
    },
    dispose() {
      target.dispose();
      d.dispose();
      material.dispose();
    },
  };
}
