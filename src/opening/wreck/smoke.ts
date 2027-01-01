import * as THREE from 'three';
import { grain } from '../../pod/grain.ts';
import { HAZE, SKY } from '../../world/glsl.ts';
import { toWorld } from './frames.ts';
import { clamp, dice, mix, noise, smooth } from './noise.ts';
import { whileNotCast } from './scorch.ts';
import type { ValleyWorld } from './world.ts';

interface Puff {
  at: THREE.Vector3;
  size: number;
  thick: number;
  pale: number;
  seed: number;
  roll: number;
  distance: number;
}

const SMOKE_LIFE = 30;
const STEAM_LIFE = 3.2;
const SMOKE_FROM = toWorld(1.3, 0.72, -4.45);
const SMOKE_OUT = toWorld(1.92, 1.5, -4.5);
const YOUNG = 7;
const STEAM_FROM = toWorld(1.62, 0.52, -4.5);

const VERTEX = /* glsl */ `
attribute vec4 puff, look;
varying vec2 vAt;
varying vec3 vWorld, vSide, vTop;
varying vec4 vLook;
void main() {
  float c = cos(look.w), s = sin(look.w);
  vAt = mat2(c, s, -s, c) * position.xy;
  vLook = look;
  vec3 toEye = normalize(cameraPosition - puff.xyz);
  vSide = normalize(cross(vec3(0., 1., 0.), toEye));
  vTop = cross(toEye, vSide);
  vec2 q = position.xy * puff.w;
  vWorld = puff.xyz + vSide * q.x + vTop * q.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(vWorld + toEye * puff.w * .45, 1.);
}
`;

const FRAGMENT = /* glsl */ `
#include <common>
${SKY as string}${HAZE as string}
uniform sampler2D uGrain;
uniform vec3 uSunLight, uSkyLight, uGroundLight;
varying vec2 vAt;
varying vec3 vWorld, vSide, vTop;
varying vec4 vLook;
float cloud(vec2 p) {
  vec2 q = p * .085 + vLook.z * vec2(3.1, 7.7);
  q += (texture(uGrain, q * .7 + .2).rg - .5) * .05;
  return texture(uGrain, q).r * .62 + texture(uGrain, q * 2.1 + .4).r * .27 + texture(uGrain, q * 4.3 + .7).r * .11;
}
void main() {
  float r = length(vAt);
  if (r > 1.) discard;
  float n = cloud(vAt), e = .11;
  vec2 lean = vec2(cloud(vAt + vec2(e, 0.)) - n, cloud(vAt + vec2(0., e)) - n) / e;
  float body = 1. - r * r, dense = smoothstep(.02, .95, body * 1.05 + (n - .5) * 1.5);
  float a = vLook.x * dense * smoothstep(1., .45, r) * smoothstep(.5, 2.5, distance(vWorld, cameraPosition));
  if (a < .002) discard;
  float c = cos(vLook.w), s = sin(vLook.w);
  vec2 shape = (vAt * .85 - lean * .85) * mat2(c, s, -s, c);
  vec3 toEye = normalize(cameraPosition - vWorld);
  vec3 out_ = normalize(vSide * shape.x + vTop * shape.y + toEye * sqrt(max(1. - dot(shape, shape) * .8, .12)));
  float wrap = pow(clamp(dot(out_, uSunDirection) * .5 + .5, 0., 1.), 1.6), toSun = max(-dot(toEye, uSunDirection), 0.);
  vec3 light = uSunLight * RECIPROCAL_PI * wrap * (1. - .45 * dense) + mix(uGroundLight, uSkyLight, .55 + .35 * out_.y) * .85;
  light += uSunLight * RECIPROCAL_PI * (.25 + 1.3 * pow(toSun, 8.)) * (1. - dense) * .8;
  gl_FragColor = vec4(inHaze(vec3(vLook.y) * vec3(1., .97, .93) * light, vWorld), 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a);
}
`;

function rising(now: number, slot: number, count: number, wind: THREE.Vector3, much: number, puff: Puff): void {
  const young = slot % 5 < 2;
  const life = young ? YOUNG : SMOKE_LIFE;
  const turns = now / life + slot / count;
  const round = Math.floor(turns);
  const age = (turns - round) * life;
  const luck = dice(slot * 131 + round * 7 + 3);
  const high = 1.75 * age - 0.7 * (1 - Math.exp(-age / 0.9));
  const free = 1 - Math.exp(-age * 1.1);
  const carried = 2.1 * age + 0.11 * age * age;
  const bend = 0.05 * high + 0.04;
  const size = (0.2 + 0.24 * high ** 0.76) * (0.75 + 0.5 * luck()) * (0.58 + 0.42 * much);
  const sway = high * 0.13 - now * 0.1;
  puff.at.set(
    mix(SMOKE_FROM[0], SMOKE_OUT[0], free) + wind.x * carried + bend * noise(sway, 2, 21) + (luck() - 0.5) * 0.4,
    SMOKE_FROM[1] + high + (luck() - 0.5) * 0.3,
    mix(SMOKE_FROM[2], SMOKE_OUT[2], free) + wind.z * carried + bend * noise(sway, 9, 22) + (luck() - 0.5) * 0.4,
  );
  puff.size = size;
  const spread = (0.5 / size) ** 1.05;
  const ends = young
    ? smooth(0, 0.3, age) * (1 - smooth(YOUNG * 0.5, YOUNG, age))
    : smooth(1.5, YOUNG * 0.8, age) * (1 - smooth(SMOKE_LIFE * 0.5, SMOKE_LIFE, age));
  const gusts = 0.75 + 0.4 * noise(high * 0.22 - now * 0.35, 4, 23);
  puff.thick = clamp(0.66 * spread * gusts, 0, 0.7) * ends * much ** 0.7;
  puff.pale = 0.05 + 0.13 * smooth(0, 16, high) + 0.04 * luck();
  puff.seed = luck();
  puff.roll = luck() * 6.28 + age * (luck() - 0.5) * 0.35;
}

function steaming(now: number, slot: number, count: number, wind: THREE.Vector3, much: number, puff: Puff): void {
  const turns = now / STEAM_LIFE + slot / count;
  const round = Math.floor(turns);
  const age = (turns - round) * STEAM_LIFE;
  const luck = dice(slot * 97 + round * 11 + 5);
  const out = 0.55 * (1 - Math.exp(-age * 1.6));
  const gust = 0.5 + 0.5 * noise(now * 0.6, 3, 31);
  puff.at.set(
    STEAM_FROM[0] + wind.x * age * 1.4 + (luck() - 0.5) * 0.12 * (1 + age),
    STEAM_FROM[1] + 0.42 * age + 0.1 * luck(),
    STEAM_FROM[2] + out + wind.z * age * 1.4 + (luck() - 0.5) * 0.12 * (1 + age),
  );
  puff.size = 0.07 + 0.2 * age * (0.7 + 0.6 * luck());
  puff.thick = 0.3 * gust * much * smooth(0, 0.3, age) * (1 - smooth(0.9, STEAM_LIFE, age));
  puff.pale = 0.62;
  puff.seed = luck();
  puff.roll = luck() * 6.28;
}

export interface Smoke {
  mesh: THREE.Mesh;
  update(dt: number, eye: THREE.Vector3, much: number): void;
  dispose(): void;
}

export function createSmoke(world: ValleyWorld, scene: THREE.Scene, quality: number): Smoke {
  const smokeCount = [90, 110, 150][quality] ?? 110;
  const steamCount = [6, 14, 18][quality] ?? 14;
  const count = smokeCount + steamCount;
  const places = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const looks = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  geometry.setAttribute('puff', places);
  geometry.setAttribute('look', looks);
  geometry.instanceCount = count;
  const material = new THREE.ShaderMaterial({
    name: 'wreck smoke',
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      ...world.uniforms,
      uGrain: { value: grain() },
      uSunLight: world.light.sunColor,
      uSkyLight: world.light.skyColor,
      uGroundLight: world.light.groundColor,
    },
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
  });
  const mesh = whileNotCast(new THREE.Mesh(geometry, material), scene);
  mesh.name = 'wreck smoke';
  mesh.frustumCulled = false;
  mesh.renderOrder = 951;
  const wind = world.uniforms.uWind as THREE.IUniform<THREE.Vector3>;
  const puffs: Puff[] = Array.from({ length: count }, () => ({
    at: new THREE.Vector3(),
    size: 0,
    thick: 0,
    pale: 0,
    seed: 0,
    roll: 0,
    distance: 0,
  }));
  const order = [...puffs];
  let now = 400;
  return {
    mesh,
    update(dt, eye, much) {
      now += dt;
      for (let i = 0; i < count; i++) {
        if (i < smokeCount) rising(now, i, smokeCount, wind.value, much, puffs[i]);
        else steaming(now, i - smokeCount, steamCount, wind.value, much, puffs[i]);
        puffs[i].distance = puffs[i].at.distanceToSquared(eye);
      }
      order.sort((a, b) => b.distance - a.distance);
      order.forEach((puff, i) => {
        places.setXYZW(i, puff.at.x, puff.at.y, puff.at.z, puff.size);
        looks.setXYZW(i, puff.thick, puff.pale, puff.seed, puff.roll);
      });
      places.needsUpdate = looks.needsUpdate = true;
    },
    dispose() {
      geometry.dispose();
      material.dispose();
    },
  };
}
