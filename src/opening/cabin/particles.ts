import * as T from 'three';
import type { SharedUniforms } from './material.ts';

const MOTES = 420;
const SPARKS = 90;
const SPARK_LIFE = 1.1;

export function seeded(seed: number): () => number {
  let state = seed % 2147483647 || 1;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

const MOTE_VERTEX = `
  uniform float uTime;
  uniform float uSize;
  uniform vec3 uSun;
  uniform vec3 uSunWay;
  uniform vec3 uEye;
  uniform highp sampler2DShadow uShade;
  uniform mat4 uShadeMatrix;
  attribute vec4 seed;
  varying float vBright;
  void main() {
    vec3 drift = vec3(sin(uTime * .21 + seed.x * 40.), sin(uTime * .17 + seed.y * 40.), cos(uTime * .19 + seed.z * 40.)) * .09;
    vec3 p = position + drift + vec3(0., -.012 * mod(uTime + seed.w * 60., 60.) + .36, 0.);
    vec4 at = uShadeMatrix * vec4(p, 1.);
    float lit = texture(uShade, at.xyz);
    float ahead = max(dot(normalize(p - uEye), uSunWay), 0.);
    float turning = .55 + .45 * sin(uTime * (1.5 + seed.w * 3.) + seed.x * 60.);
    vBright = lit * turning * (.35 + 2.2 * pow(ahead, 5.));
    vec4 seen = modelViewMatrix * vec4(p, 1.);
    gl_Position = projectionMatrix * seen;
    float size = uSize * (.6 + seed.w) / max(-seen.z, .15);
    vBright *= min(size, 1.) * smoothstep(.12, .4, -seen.z);
    gl_PointSize = clamp(size, 1., 7.);
  }`;

const MOTE_FRAGMENT = `
  uniform vec3 uSun;
  varying float vBright;
  void main() {
    float r = length(gl_PointCoord - .5) * 2.;
    gl_FragColor = vec4(uSun * vBright * .5 * smoothstep(1., .2, r), 1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

export class Motes {
  declare readonly points: T.Points;
  private readonly time = { value: 0 };
  private readonly size = { value: 1 };
  declare private readonly material: T.ShaderMaterial;

  constructor(shared: SharedUniforms) {
    const roll = seeded(4711);
    const at = new Float32Array(MOTES * 3);
    const seed = new Float32Array(MOTES * 4);
    for (let i = 0; i < MOTES; i++) {
      at.set([(roll() - 0.5) * 2.6, 0.1 + roll() * 1.9, -2.2 + roll() * 4.2], i * 3);
      seed.set([roll(), roll(), roll(), roll()], i * 4);
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(at, 3));
    geometry.setAttribute('seed', new T.BufferAttribute(seed, 4));
    this.material = new T.ShaderMaterial({
      name: 'cabin motes',
      uniforms: { ...shared, uTime: this.time, uSize: this.size },
      vertexShader: MOTE_VERTEX,
      fragmentShader: MOTE_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
    });
    this.points = new T.Points(geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 6;
  }

  update(dt: number, height: number, amount: number): void {
    this.time.value += dt;
    this.size.value = height * 0.0026;
    this.points.visible = amount > 0.01;
    this.points.geometry.setDrawRange(0, Math.round(MOTES * Math.min(amount, 1)));
  }

  dispose(): void {
    this.points.geometry.dispose();
    this.material.dispose();
  }
}

const SPARK_VERTEX = `
  attribute float heat;
  varying float vHeat;
  void main() {
    vHeat = heat;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }`;

const SPARK_FRAGMENT = `
  varying float vHeat;
  void main() {
    vec3 c = mix(vec3(2.2, .42, .06), vec3(9., 5.2, 2.4), vHeat) * vHeat * 1.6;
    gl_FragColor = vec4(c, 0.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;

interface Spark {
  at: T.Vector3;
  speed: T.Vector3;
  life: number;
}

export class Sparks {
  declare readonly lines: T.LineSegments;
  private readonly sparks: Spark[] = [];
  private readonly roll = seeded(90210);
  private readonly at = new Float32Array(SPARKS * 6);
  private readonly heat = new Float32Array(SPARKS * 2);
  declare private readonly material: T.ShaderMaterial;

  constructor() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.BufferAttribute(this.at, 3).setUsage(T.DynamicDrawUsage));
    geometry.setAttribute('heat', new T.BufferAttribute(this.heat, 1).setUsage(T.DynamicDrawUsage));
    this.material = new T.ShaderMaterial({
      name: 'cabin sparks',
      vertexShader: SPARK_VERTEX,
      fragmentShader: SPARK_FRAGMENT,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.OneFactor,
      blendDst: T.OneFactor,
    });
    this.lines = new T.LineSegments(geometry, this.material);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    this.lines.renderOrder = 6;
  }

  burst(from: T.Vector3, way: T.Vector3, count: number): void {
    for (let i = 0; i < count && this.sparks.length < SPARKS; i++) {
      const spread = new T.Vector3(this.roll() - 0.5, this.roll() - 0.5, this.roll() - 0.5).multiplyScalar(2.6);
      const speed = way
        .clone()
        .multiplyScalar(0.8 + this.roll() * 2)
        .add(spread);
      this.sparks.push({ at: from.clone(), speed, life: SPARK_LIFE * (0.3 + 0.7 * this.roll()) });
    }
  }

  update(dt: number, weight: T.Vector3): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const spark = this.sparks[i];
      spark.life -= dt;
      if (spark.life <= 0) {
        this.sparks.splice(i, 1);
        continue;
      }
      spark.speed.addScaledVector(weight, dt).multiplyScalar(1 - 0.9 * dt);
      spark.at.addScaledVector(spark.speed, dt);
      if (spark.at.y < 0.01 && spark.speed.y < 0) {
        spark.at.y = 0.01;
        spark.speed.y *= -0.38;
      }
    }
    this.lines.visible = this.sparks.length > 0;
    if (this.lines.visible) this.write();
  }

  dispose(): void {
    this.lines.geometry.dispose();
    this.material.dispose();
  }

  private write(): void {
    this.sparks.forEach((spark, i) => {
      const tail = spark.at.clone().addScaledVector(spark.speed, -0.018);
      this.at.set([spark.at.x, spark.at.y, spark.at.z, tail.x, tail.y, tail.z], i * 6);
      const heat = Math.min(1, spark.life / (SPARK_LIFE * 0.6));
      this.heat.set([heat, heat * 0.15], i * 2);
    });
    const { geometry } = this.lines;
    geometry.setDrawRange(0, this.sparks.length * 2);
    geometry.attributes.position.needsUpdate = true;
    geometry.attributes.heat.needsUpdate = true;
  }
}
