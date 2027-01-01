import * as T from 'three';
import { WHITE } from './light.ts';

const VERTEX = `
  varying vec3 vWay;
  void main() {
    vWay = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

const FRAGMENT = `
  varying vec3 vWay;
  uniform float uThick;
  uniform float uRun;
  uniform vec3 uWhite;
  float dice(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
  float noise(vec3 p) {
    vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    vec4 a = vec4(dice(i), dice(i + vec3(1., 0., 0.)), dice(i + vec3(0., 1., 0.)), dice(i + vec3(1., 1., 0.)));
    vec4 b = vec4(dice(i + vec3(0., 0., 1.)), dice(i + vec3(1., 0., 1.)), dice(i + vec3(0., 1., 1.)), dice(i + 1.));
    vec4 c = mix(a, b, f.z); vec2 d = mix(c.xy, c.zw, f.y); return mix(d.x, d.y, f.x);
  }
  void main() {
    vec3 way = normalize(vWay);
    float ahead = max(way.z, -.2) + .35;
    vec3 p = vec3(way.xy / ahead * 2.2, uRun + log(ahead) * 3.);
    float torn = noise(p) * .6 + noise(p * 2.3 + 7.) * .28 + noise(p * 5.1 + 19.) * .12;
    float alpha = smoothstep(torn - .18, torn + .3, uThick * 1.5 - .2) * smoothstep(0., .06, uThick);
    gl_FragColor = vec4(uWhite, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class CloudVeil {
  declare readonly mesh: T.Mesh<T.SphereGeometry, T.ShaderMaterial>;
  private readonly uniforms = { uThick: { value: 0 }, uRun: { value: 0 }, uWhite: { value: WHITE } };

  constructor() {
    const material = new T.ShaderMaterial({
      name: 'opening cloud',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: this.uniforms,
      side: T.BackSide,
      transparent: true,
      depthWrite: false,
    });
    this.mesh = new T.Mesh(new T.SphereGeometry(9, 24, 16), material);
    this.mesh.renderOrder = 1;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  update(dt: number, thick: number): void {
    this.uniforms.uRun.value += dt * 9;
    this.uniforms.uThick.value = thick;
    this.mesh.visible = thick > 0.001;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.removeFromParent();
  }
}
