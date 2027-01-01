import * as T from 'three';
import { clamp, smooth } from './curve.ts';
import type { ValleyLight } from './light.ts';

const PUFFS = 72;
const RISE = 1.5;
const BURNS = 42;
const FADES = 16;
const TOP = 52;
const SINK = 0.75;
const WIND = new T.Vector3(0.5, 0, -0.28);
const AWAY = -1e4;

const VERTEX = `
  attribute vec4 aPuff;
  varying vec2 vAlpha;
  varying vec3 vSeen;
  uniform float uTall;
  void main() {
    vec4 seen = modelViewMatrix * vec4(position, 1.);
    gl_Position = projectionMatrix * seen;
    float dots = uTall * aPuff.x / max(.1, -seen.z);
    vAlpha = vec2(aPuff.y * min(1., dots / 1.5), aPuff.z);
    vSeen = vec3(-seen.z, aPuff.w, 0.);
    gl_PointSize = clamp(dots, 1.5, 420.);
  }`;

const FRAGMENT = `
  varying vec2 vAlpha;
  varying vec3 vSeen;
  uniform vec3 uSun, uSky, uHaze;
  uniform float uThin;
  float dice(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
    return mix(mix(dice(i), dice(i + vec2(1., 0.)), f.x), mix(dice(i + vec2(0., 1.)), dice(i + 1.), f.x), f.y);
  }
  void main() {
    vec2 p = gl_PointCoord * 2. - 1.;
    float r = length(p);
    if (vAlpha.y > .5) {
      float core = exp(-r * r * 46.), glow = exp(-r * 5.2) * (1. - smoothstep(.7, 1., r));
      vec3 burn = vec3(3.4, 1.9, .8) * core * 3. + vec3(1.5, .52, .14) * glow;
      float alpha = clamp(core * 2. + glow * .85, 0., 1.) * vAlpha.x;
      gl_FragColor = vec4(burn / max(alpha / max(vAlpha.x, 1e-3), .2), alpha);
    } else {
      float torn = noise(p * 2.1 + vSeen.y * 37.) * .6 + noise(p * 4.7 + vSeen.y * 91.) * .4;
      float body = smoothstep(1., .2, r + torn * .55 - .12);
      vec3 colour = uSun * (.26 + .2 * (p.x * .5 + .5) + .12 * torn) + uSky * .75;
      colour = mix(uHaze, colour, exp(-vSeen.x * uThin));
      gl_FragColor = vec4(colour, body * vAlpha.x);
    }
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Flare {
  declare readonly points: T.Points<T.BufferGeometry, T.ShaderMaterial>;
  declare private readonly place: T.BufferAttribute;
  declare private readonly puff: T.BufferAttribute;
  private readonly born = new Float32Array(PUFFS).fill(AWAY);
  private readonly start = new T.Vector3();
  declare private readonly light: ValleyLight;
  private time = AWAY;
  private next = 0;
  private untilPuff = 0;

  constructor(light: ValleyLight) {
    this.light = light;
    const geometry = new T.BufferGeometry();
    this.place = new T.BufferAttribute(new Float32Array((PUFFS + 1) * 3), 3).setUsage(T.DynamicDrawUsage);
    this.puff = new T.BufferAttribute(new Float32Array((PUFFS + 1) * 4), 4).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position', this.place);
    geometry.setAttribute('aPuff', this.puff);
    const material = new T.ShaderMaterial({
      name: 'opening flare',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: {
        uTall: { value: 800 },
        uSun: { value: new T.Color() },
        uSky: light.skyColor,
        uHaze: light.hazeColor,
        uThin: light.hazeDensity,
      },
      transparent: true,
      depthWrite: false,
    });
    this.points = new T.Points(geometry, material);
    this.points.frustumCulled = false;
    this.points.visible = false;
    this.points.renderOrder = 4;
  }

  launch(from: T.Vector3): void {
    this.start.copy(from);
    this.time = 0;
    this.untilPuff = 0;
  }

  height(time: number): number {
    const k = clamp(time / RISE, 0, 1);
    return TOP * (1 - (1 - k) ** 2) - Math.max(0, time - RISE) * SINK;
  }

  update(dt: number, tall: number): void {
    if (this.time < 0) return;
    this.time += dt;
    const { time, place, puff } = this;
    this.points.visible = time < BURNS + FADES;
    if (!this.points.visible) return;
    const { uniforms } = this.points.material;
    uniforms.uTall.value = tall;
    (uniforms.uSun.value as T.Color).copy(this.light.sunColor.value).multiplyScalar(1 / Math.PI);
    const x = this.start.x + WIND.x * time;
    const y = this.start.y + this.height(time);
    const z = this.start.z + WIND.z * time;
    const lit = smooth(0, 0.15, time) * (1 - smooth(BURNS - 3, BURNS, time));
    const flicker = 0.88 + 0.12 * Math.sin(time * 31) * Math.sin(time * 17.3);
    place.setXYZ(PUFFS, x, y, z);
    puff.setXYZW(PUFFS, (time < RISE ? 3.5 : 9) * flicker, lit, 1, 0);
    this.untilPuff -= dt;
    while (this.untilPuff <= 0 && time < BURNS) {
      const i = this.next;
      this.next = (i + 1) % PUFFS;
      this.born[i] = time;
      place.setXYZ(i, x, y - 0.4, z);
      puff.setW(i, ((i * 7.13) % 1) + i * 0.01);
      this.untilPuff += time < RISE ? 0.05 : 1;
    }
    for (let i = 0; i < PUFFS; i++) {
      const age = time - this.born[i];
      if (age > 1e3) {
        puff.setXYZ(i, 0, 0, 0);
        continue;
      }
      place.setXYZ(i, place.getX(i) + WIND.x * dt, place.getY(i) + 0.12 * dt, place.getZ(i) + WIND.z * dt);
      const fade = smooth(0, 0.3, age) * (1 - smooth(6, 30, age)) * (1 - smooth(BURNS, BURNS + FADES, time));
      puff.setXYZ(i, 0.8 + 1.5 * Math.sqrt(age) + age * 0.1, 0.5 * fade, 0);
    }
    place.needsUpdate = true;
    puff.needsUpdate = true;
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.points.material.dispose();
    this.points.removeFromParent();
  }
}

const PULSE = 3.6;

export class Beacon {
  declare readonly sprite: T.Points<T.BufferGeometry, T.ShaderMaterial>;
  declare private readonly puff: T.BufferAttribute;
  private since = PULSE;
  private level = 0;

  constructor(at: T.Vector3) {
    const geometry = new T.BufferGeometry();
    this.puff = new T.BufferAttribute(new Float32Array([0.5, 0, 1, 0]), 4).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position', new T.BufferAttribute(new Float32Array([at.x, at.y, at.z]), 3));
    geometry.setAttribute('aPuff', this.puff);
    const nothing = { value: new T.Color(0) };
    const material = new T.ShaderMaterial({
      name: 'opening beacon',
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      uniforms: { uTall: { value: 800 }, uSun: nothing, uSky: nothing, uHaze: nothing, uThin: { value: 0 } },
      transparent: true,
      depthWrite: false,
    });
    this.sprite = new T.Points(geometry, material);
    this.sprite.frustumCulled = false;
    this.sprite.visible = false;
    this.sprite.renderOrder = 4;
  }

  pulse(): void {
    this.since = 0;
  }

  update(dt: number, tall: number, far: number): void {
    this.since += dt;
    const goal = this.since < 0.3 || (this.since > 0.52 && this.since < 0.82) ? 1 : 0;
    this.level += (goal - this.level) * (1 - Math.exp(-dt * (goal ? 26 : 9)));
    this.sprite.visible = this.level > 0.004;
    this.sprite.material.uniforms.uTall.value = tall;
    this.puff.setXYZW(0, 0.7 + far * 0.055, this.level, 1, 0);
    this.puff.needsUpdate = true;
  }

  dispose(): void {
    this.sprite.geometry.dispose();
    this.sprite.material.dispose();
    this.sprite.removeFromParent();
  }
}
