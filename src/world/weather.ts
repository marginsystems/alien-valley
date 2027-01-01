import * as THREE from 'three';
import type { DayLight, Shaded, Weather, WeatherView, WorldLight, WorldUniforms } from './types.ts';

const PLACES = 17;

export const UNDER = `
uniform vec4 uFront;                                 // where the storm comes from (x, z), how far off, and 1 while there is one
uniform vec3 uFullSun;
uniform vec2 uUnder[${PLACES}];                       // dust between here and the sun, share of the open sky left
vec4 leftAt(vec2 p) {
  float k = clamp((dot(p, uFront.xy) - uFront.z + 1150.) / 100., 0., ${PLACES - 1}.), i = min(floor(k), ${PLACES - 2}.);
  vec2 a = mix(uUnder[int(i)], uUnder[int(i) + 1], k - i);
  return vec4(exp(-a.x * vec3(1., 1.26, 1.70)), a.y);
}
// Sand a storm has left: how much, its pattern, and where the wind went.
uniform vec4 uDrift;
vec3 sunUnder(vec2 p, vec3 here) { return uFront.w > 0. ? uFullSun * leftAt(p).rgb : here; }
float skyUnder(vec2 p) { return uFront.w > 0. ? leftAt(p).a : 1.; }
`;

interface MixUniforms {
  uFrom: THREE.IUniform<THREE.Texture>;
  uLevel: THREE.IUniform<number>;
  uSky: THREE.IUniform<THREE.Color>;
  uGlow: THREE.IUniform<THREE.Color>;
}

interface WeatherOptions {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  light: WorldLight;
  lamp: THREE.Light;
  target: THREE.WebGLRenderTarget;
  soil: THREE.Color;
  uniforms: WorldUniforms;
  prints: { clear(): void };
}

export function createWeather({
  renderer,
  scene,
  light,
  lamp,
  target,
  soil,
  uniforms,
  prints,
}: WeatherOptions): Weather {
  const full = {
    sun: light.sunColor.value.clone(),
    sky: light.skyColor.value.clone(),
    ground: light.groundColor.value.clone(),
    haze: light.hazeColor.value.clone(),
    lamp: lamp.color.clone(),
    strength: lamp.intensity,
    hour: 0,
  };
  const breeze = new THREE.Vector3(0.2, 0, -0.11);
  Object.assign(uniforms, {
    uFront: { value: new THREE.Vector4(0, 0, 0, 0) },
    uFullSun: { value: full.sun.clone() },
    uUnder: { value: Array.from({ length: PLACES }, () => new THREE.Vector2(0, 1)) },
    uAir: { value: new THREE.Color(1, 1, 1) },
    uWind: { value: breeze.clone() },
    uKeep: { value: 1 },
    uDrift: { value: new THREE.Vector4(0, 0, 0, 1) },
  });

  const size = target.width,
    levels = target.texture.mipmaps.length;
  const mixed = new THREE.WebGLCubeRenderTarget(size, {
    type: THREE.HalfFloatType,
    colorSpace: THREE.LinearSRGBColorSpace,
    minFilter: THREE.LinearMipmapLinearFilter,
    generateMipmaps: false,
    depthBuffer: false,
  });
  for (let l = 0; l < levels; l++)
    (mixed.texture.mipmaps as { width: number; height: number }[]).push({ width: size >> l, height: size >> l });
  mixed.texture.name = 'valley light';
  mixed.texture.isPMREMTexture = true;
  const material = new THREE.ShaderMaterial({
    name: 'valley light under dust',
    side: THREE.BackSide,
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      uFrom: { value: target.texture },
      uLevel: { value: 0 },
      uSky: { value: new THREE.Color(1, 1, 1) },
      uGlow: { value: new THREE.Color(0, 0, 0) },
    },
    vertexShader: THREE.ShaderChunk.cube_vert,
    fragmentShader: `
      varying vec3 vWorldDirection;
      uniform samplerCube uFrom; uniform float uLevel; uniform vec3 uSky, uGlow;
      void main() {
        vec3 d = normalize(vWorldDirection);
        gl_FragColor = vec4(textureLod(uFrom, vWorldDirection, uLevel).rgb * uSky + uGlow * (.78 + .42 * d.y), 1.);
      }`,
  }) as Shaded<MixUniforms>;
  const box = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 5), material),
    camera = new THREE.CubeCamera(0.1, 10, mixed);
  function draw(level: number) {
    const tidy = renderer.autoClear,
      reset = renderer.info.autoReset,
      tone = renderer.toneMapping;
    renderer.autoClear = false;
    renderer.info.autoReset = false;
    renderer.toneMapping = THREE.NoToneMapping;
    const s = size >> level;
    material.uniforms.uLevel.value = level;
    camera.activeMipmapLevel = level;
    mixed.viewport.set(0, 0, s, s);
    camera.update(renderer, box);
    mixed.viewport.set(0, 0, size, size);
    renderer.autoClear = tidy;
    renderer.info.autoReset = reset;
    renderer.toneMapping = tone;
  }
  for (let l = 0; l < levels; l++) draw(l);

  function clean() {
    light.sunColor.value.copy(full.sun);
    light.skyColor.value.copy(full.sky);
    light.groundColor.value.copy(full.ground);
    light.hazeColor.value.copy(full.haze);
    lamp.color.copy(full.lamp);
    lamp.intensity = full.strength;
  }

  let calm = true,
    turn = 0;
  const { uSky, uGlow } = material.uniforms,
    was = { sky: new THREE.Color(1, 1, 1), glow: new THREE.Color(0, 0, 0) },
    sky = new THREE.Color(),
    dust = new THREE.Color();
  const apart = (a: THREE.Color, b: THREE.Color) =>
    Math.max(Math.abs(a.r - b.r), Math.abs(a.g - b.g), Math.abs(a.b - b.b));

  return {
    texture: mixed.texture,
    full,
    PLACES,
    get calm() {
      return calm;
    },
    set({ sun, open, glow, air, wind, keep, front, under }: WeatherView) {
      calm = false;
      light.sunColor.value.copy(full.sun).multiply(sun);
      const strongest = Math.max(1e-4, light.sunColor.value.r, light.sunColor.value.g, light.sunColor.value.b);
      lamp.intensity = strongest;
      lamp.color.copy(light.sunColor.value).multiplyScalar(1 / strongest);
      light.skyColor.value.copy(full.sky).multiplyScalar(open).add(sky.copy(glow).multiplyScalar(1.2));
      const { x: _x, y, z: _z } = light.sunDirection.value;
      light.groundColor.value.set(0, 0, 0);
      for (const c of ['r', 'g', 'b'] as const)
        light.groundColor.value[c] =
          soil[c] * ((light.sunColor.value[c] / Math.PI) * y * 0.92 + light.skyColor.value[c]);
      light.hazeColor.value.copy(full.haze).multiply(air);
      uniforms.uAir.value.copy(air);
      uniforms.uWind.value.copy(wind).multiplyScalar(0.16);
      uniforms.uKeep.value = keep;
      uniforms.uFront.value.set(front.x, front.z, front.distance, 1);
      for (let i = 0; i < PLACES; i++) under(i, uniforms.uUnder.value[i]);

      const level = Math.max(0.02, open, glow.r, glow.g, glow.b);
      scene.environmentIntensity = level;
      sky.setRGB(open, open, open).multiplyScalar(1 / level);
      dust.copy(glow).multiplyScalar(1 / level);
      if (apart(sky, was.sky) + apart(dust, was.glow) > 0.002 || turn % levels) {
        uSky.value.copy(sky);
        uGlow.value.copy(dust);
        draw(levels - 1);
        draw(turn % levels);
        turn++;
        if (turn % levels === 0) {
          was.sky.copy(sky);
          was.glow.copy(dust);
        }
      }
    },
    still() {
      if (calm) return;
      calm = true;
      turn = 0;
      clean();
      uniforms.uAir.value.setRGB(1, 1, 1);
      uniforms.uWind.value.copy(breeze);
      uniforms.uKeep.value = 1;
      uniforms.uFront.value.set(0, 0, 0, 0);
      scene.environmentIntensity = 1;
      uSky.value.setRGB(1, 1, 1);
      uGlow.value.setRGB(0, 0, 0);
      was.sky.setRGB(1, 1, 1);
      was.glow.setRGB(0, 0, 0);
      for (let l = 0; l < levels; l++) draw(l);
    },
    day(hour: DayLight) {
      for (const k of ['sun', 'sky', 'ground', 'haze', 'lamp'] as const) full[k].copy(hour[k]);
      full.strength = hour.strength;
      full.hour++;
      uniforms.uFullSun.value.copy(full.sun);
      material.uniforms.uFrom.value = hour.target.texture;
      if (calm) clean();
      for (let l = 0; l < levels; l++) draw(l);
    },
    fill(seed = 0, x = 0, z = 1) {
      prints.clear();
      uniforms.uKeep.value = 1;
      uniforms.uDrift.value.set(0, seed % 61, x, z);
    },
    drift(share: number) {
      uniforms.uDrift.value.x = share;
    },
    dispose() {
      mixed.dispose();
      material.dispose();
      box.geometry.dispose();
    },
  };
}
