import * as T from 'three';

export class Pass {
  declare readonly material: T.RawShaderMaterial;
  private readonly scene = new T.Scene();
  private readonly camera = new T.Camera();
  private readonly triangle = new T.BufferGeometry();

  constructor(fragmentShader: string, uniforms: Record<string, T.IUniform>) {
    this.material = new T.RawShaderMaterial({
      glslVersion: T.GLSL3,
      uniforms,
      depthTest: false,
      depthWrite: false,
      blending: T.NoBlending,
      vertexShader: `
        in vec3 position;
        out vec2 vUv;
        void main() {
          vUv = position.xy * .5 + .5;
          gl_Position = vec4(position.xy, 0., 1.);
        }`,
      fragmentShader: `precision highp float; precision highp sampler2D; in vec2 vUv; ${fragmentShader}`,
    });
    this.triangle.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    const mesh = new T.Mesh(this.triangle, this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
  }

  render(renderer: T.WebGLRenderer, target: T.WebGLRenderTarget, layer = 0): void {
    const before = renderer.getRenderTarget();
    const tone = renderer.toneMapping;
    const shadows = renderer.shadowMap.autoUpdate;
    const reset = renderer.info.autoReset;
    renderer.toneMapping = T.NoToneMapping;
    renderer.shadowMap.autoUpdate = false;
    renderer.info.autoReset = false;
    renderer.setRenderTarget(target, layer);
    renderer.render(this.scene, this.camera);
    renderer.setRenderTarget(before);
    renderer.toneMapping = tone;
    renderer.shadowMap.autoUpdate = shadows;
    renderer.info.autoReset = reset;
  }

  dispose(): void {
    this.material.dispose();
    this.triangle.dispose();
  }
}
