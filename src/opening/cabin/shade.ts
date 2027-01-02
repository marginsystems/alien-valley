import * as T from 'three';
import { JOINTS } from './glsl.ts';

const TO_TEXTURE = new T.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class SunShade {
  ready = false;
  declare readonly size: number;
  declare readonly map: T.IUniform<T.Texture>;
  readonly matrix: T.IUniform<T.Matrix4> = { value: new T.Matrix4() };
  declare private readonly target: T.WebGLRenderTarget;
  declare private readonly camera: T.OrthographicCamera;
  private readonly scene = new T.Scene();
  declare private readonly material: T.ShaderMaterial;
  declare private readonly reach: number;
  declare private readonly middle: T.Vector3;
  private readonly up = new T.Vector3(0.13, 1, 0.07).normalize();
  private readonly position = new T.Vector3();
  private readonly local = new T.Matrix4();
  private readonly parents: (T.Object3D | null)[] = [];

  constructor(size: number, reach: number, middle: T.Vector3, joints: T.Matrix4[]) {
    this.material = new T.ShaderMaterial({
      side: T.DoubleSide,
      colorWrite: false,
      uniforms: { uJoints: { value: joints } },
      defines: { JOINT_COUNT: joints.length },
      vertexShader: `
        attribute vec4 tag;
        ${JOINTS}
        void main() {
          gl_Position = projectionMatrix * modelViewMatrix * (joint(tag.w) * vec4(position, 1.));
        }`,
      fragmentShader: 'void main() { gl_FragColor = vec4(0.); }',
    });
    this.size = size;
    this.reach = reach;
    this.middle = middle;
    const depth = new T.DepthTexture(size, size, T.UnsignedIntType);
    depth.compareFunction = T.LessEqualCompare;
    depth.minFilter = T.LinearFilter;
    depth.magFilter = T.LinearFilter;
    this.target = new T.WebGLRenderTarget(size, size, {
      format: T.RedFormat,
      type: T.UnsignedByteType,
      depthTexture: depth,
      minFilter: T.NearestFilter,
      magFilter: T.NearestFilter,
      generateMipmaps: false,
    });
    this.map = { value: depth };
    this.camera = new T.OrthographicCamera(-reach, reach, reach, -reach, 0.5, reach * 4);
    this.scene.overrideMaterial = this.material;
    this.scene.matrixWorldAutoUpdate = false;
  }

  draw(renderer: T.WebGLRenderer, ship: T.Object3D, casters: T.Object3D[], sunWay: T.Vector3): void {
    const position = this.position.copy(this.middle).addScaledVector(sunWay, this.reach * 2);
    const local = this.local.lookAt(position, this.middle, this.up).setPosition(position);
    this.camera.matrixAutoUpdate = false;
    this.camera.matrix.multiplyMatrices(ship.matrixWorld, local);
    this.camera.matrixWorld.copy(this.camera.matrix);
    this.camera.matrixWorldInverse.copy(this.camera.matrixWorld).invert();
    this.matrix.value.multiplyMatrices(TO_TEXTURE, this.camera.projectionMatrix).multiply(local.invert());

    this.ready = true;
    const before = renderer.getRenderTarget();
    const { autoClear } = renderer;
    const { autoUpdate } = renderer.shadowMap;
    const { autoReset } = renderer.info;
    const { parents } = this;
    parents.length = casters.length;
    for (let i = 0; i < casters.length; i++) parents[i] = casters[i].parent;
    renderer.autoClear = true;
    renderer.shadowMap.autoUpdate = false;
    renderer.info.autoReset = false;
    this.scene.children = casters;
    renderer.setRenderTarget(this.target);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before);
    this.scene.children = [];
    for (let i = 0; i < casters.length; i++) casters[i].parent = parents[i];
    parents.length = 0;
    renderer.autoClear = autoClear;
    renderer.shadowMap.autoUpdate = autoUpdate;
    renderer.info.autoReset = autoReset;
  }

  dispose(): void {
    this.target.depthTexture?.dispose();
    this.target.dispose();
    this.material.dispose();
  }
}
