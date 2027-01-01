import * as THREE from 'three';
import { toWorld } from './frames.ts';
import { dice, noise, smooth } from './noise.ts';
import { whileNotCast } from './scorch.ts';

const EMBERS = 16;
const PER_BURST = 22;
const SLOT = 3.7;
const FALL = -7.5;
const EMBER_LIFE = 2.6;
const EMBER_FROM = toWorld(1.15, 0.95, -4.45);
const SPARK_FROM = [toWorld(1.52, 0.5, -4.25), toWorld(1.3, 1.1, -4.85), toWorld(1.45, 0.42, -4.7)];

const VERTEX = /* glsl */ `
attribute vec4 from, to;
varying vec2 vAt;
varying float vBright;
void main() {
  vec4 a = viewMatrix * vec4(from.xyz, 1.), b = viewMatrix * vec4(to.xyz, 1.);
  vec2 along = b.xy - a.xy;
  float l = length(along);
  along = l > 1e-5 ? along / l : vec2(0., 1.);
  float wide = max(from.w, -a.z * .0009);
  vec4 at = mix(a, b, position.y * .5 + .5);
  at.xy += along * position.y * wide + vec2(along.y, -along.x) * position.x * wide;
  vAt = position.xy;
  vBright = to.w * from.w / wide;
  gl_Position = projectionMatrix * at;
}
`;

const FRAGMENT = /* glsl */ `
#include <common>
varying vec2 vAt;
varying float vBright;
void main() {
  float a = smoothstep(1., .1, abs(vAt.x)) * smoothstep(1., .5, abs(vAt.y));
  vec3 hot = mix(vec3(1., .20, .03), vec3(1., .62, .24), clamp(vBright * .09, 0., 1.));
  gl_FragColor = vec4(hot * vBright, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, 0.);
}
`;

export interface Sparks {
  mesh: THREE.Mesh;
  flash: number;
  update(dt: number, much: number): void;
  dispose(): void;
}

export function createSparks(scene: THREE.Scene): Sparks {
  const count = EMBERS + PER_BURST;
  const from = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const to = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('from', from);
  geometry.setAttribute('to', to);
  geometry.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    name: 'wreck sparks',
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
  });
  const mesh = whileNotCast(new THREE.Mesh(geometry, material), scene);
  mesh.name = 'wreck sparks';
  mesh.frustumCulled = false;
  mesh.renderOrder = 952;

  function ember(now: number, i: number, much: number): void {
    const turns = now / EMBER_LIFE + i / EMBERS;
    const round = Math.floor(turns);
    const age = (turns - round) * EMBER_LIFE;
    const luck = dice(i * 57 + round * 13 + 9);
    const luckX = luck();
    const lift = luck();
    const luckZ = luck();
    const place = (t: number): [number, number, number] => [
      EMBER_FROM[0] + (luckX - 0.3) * 0.5 + 0.25 * noise(t * 1.7, i, 41) * t,
      EMBER_FROM[1] + (0.5 + 0.7 * lift) * t,
      EMBER_FROM[2] + (luckZ - 0.5) * 0.9 + 0.25 * noise(t * 1.7, i, 42) * t,
    ];
    const bright =
      5 * much * smooth(0, 0.15, age) * (1 - smooth(0.5, EMBER_LIFE, age)) * (0.6 + 0.4 * noise(age * 9, i, 43));
    from.setXYZW(i, ...place(age), 0.0028 + 0.002 * luck());
    to.setXYZW(i, ...place(age + 0.02), luck() < 0.6 * much + 0.1 ? Math.max(0, bright) : 0);
  }

  function burst(now: number, much: number): number {
    const slot = Math.floor(now / SLOT);
    const luck = dice(slot * 211 + 17);
    const strikes = luck() < 0.75 * much;
    const since = now - slot * SLOT - luck() * (SLOT - 1.2);
    const origin = SPARK_FROM[Math.floor(luck() * SPARK_FROM.length)];
    for (let i = 0; i < PER_BURST; i++) {
      const turn = luck() * Math.PI - 0.3;
      const speed = 0.7 + 2.6 * luck() ** 2;
      const rise = 0.4 + 2.2 * luck();
      const life = 0.25 + 0.55 * luck();
      const late = luck() * 0.22;
      const t = since - late;
      const alive = strikes && t > 0 && t < life;
      const place = (s: number): [number, number, number] => [
        origin[0] + Math.cos(turn) * speed * s,
        origin[1] + rise * s + 0.5 * FALL * s * s,
        origin[2] + Math.sin(turn) * speed * s,
      ];
      from.setXYZW(EMBERS + i, ...place(Math.max(0, t - 0.022)), 0.0022);
      to.setXYZW(EMBERS + i, ...place(Math.max(0, t)), alive ? 16 * (1 - t / life) ** 1.5 * much : 0);
    }
    return strikes && since > 0 && since < 0.35 ? 1 - since / 0.35 : 0;
  }

  let now = 90;
  const sparks: Sparks = {
    mesh,
    flash: 0,
    update(dt, much) {
      now += dt;
      for (let i = 0; i < EMBERS; i++) ember(now, i, much);
      sparks.flash = burst(now, much);
      from.needsUpdate = to.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
  return sparks;
}
