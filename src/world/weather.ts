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

export const CLOUD = `
uniform vec4 uCloud;                                 // the wall: height, depth, how thick its dust is, how low the sun stands
uniform vec3 uCloudSky, uCloudGlow;
float lobe(float c, float g) { return (1. - g * g) * .0795775 / pow(max(1. + g * g - 2. * g * c, 1e-4), 1.5); }
float heaps(vec2 p) { p = p * mat2(.8, .6, -.6, .8); return abs(noise1(p / 96.) * 2. - 1.) * .52 + abs(noise1(p.yx / 41. + 7.3) * 2. - 1.) * .30 + abs(noise1(p / 17. + 3.1) * 2. - 1.) * .18; }
// The light of the dust along a ray, and in w how much of what lies behind is left. end: metres to that.
vec4 stormOver(vec3 p, vec3 d, float end) {
  if (uCloud.z <= 0.) return vec4(0., 0., 0., 1.);
  const vec3 REDDEN = vec3(1., 1.26, 1.70), TINT = vec3(.47, .305, .183), POWDER = vec3(.76, .555, .355);
  float toward = dot(d.xz, uFront.xy), s = dot(p.xz, uFront.xy) - uFront.z, sunny = dot(d, uSunDirection), inner = smoothstep(-80., 90., s);
  vec3 sky = mix(uCloudSky, vec3(dot(uCloudSky, vec3(.3, .5, .2))) * vec3(1.16, 1., .78), .65);
  // Fine dust runs ahead of the wall.
  float fine = exp(-.0017 * uCloud.z * exp(min(s, 0.) / 320.) * min(min(900., end), 1. / max(d.y / 150. - toward / 320., 1e-3)));
  vec4 c = vec4((uFullSun * (.55 * lobe(sunny, .62) + .035) * POWDER + sky * TINT * 1.1) * (1. - fine), fine);
  // Where the ray comes closest to the middle of the wall, in parts of its depth and height, and where it goes in.
  vec2 a = vec2(max(uCloud.y - s, 0.) / uCloud.y, 0.), b = vec2(-toward / uCloud.y, d.y / uCloud.x);
  float bb = max(dot(b, b), 1e-9), t = max(-dot(a, b) / bb, 0.); vec2 q = a + b * t; float l = dot(q, q);
  float enter = clamp(t - sqrt(max(1. - l, 0.) / bb), 0., 4000.); if (enter > end) return c; vec3 face = p + d * enter;
  float h = clamp(face.y - p.y, 0., uCloud.x), heap = heaps(vec2(dot(face.xz, vec2(uFront.y, -uFront.x)), h * 1.2 - uNow * 4.));
  float cover = smoothstep(-6., 34., (1. - sqrt(l)) * uCloud.y * .95 + 92. * (heap - .36)) * (1. - exp(-7. * uCloud.z));
  if (cover <= 0.) return c;
  float rest = clamp((uCloud.y - 16. - dot(face.xz, uFront.xy) + uFront.z) / uCloud.y, 0., 1.), over = max(uCloud.x * sqrt(1. - rest * rest) - h, 0.), dust = .062 * uCloud.z, up = over * dust;
  float along = dot(uSunDirection.xz, uFront.xy), sunk = over / max(uSunDirection.y, .08); if (along < 0.) sunk = min(sunk, 16. / max(-along, .05)); sunk *= dust;
  float fold = mix(.62, 1.22, smoothstep(.12, .58, heap)) * mix(.62, 1., smoothstep(0., 70., h)), deep = max(up, sunk * .30 * uCloud.w);
  vec3 lit = uFullSun * (.52 * (lobe(sunny, .70) * .62 + lobe(sunny, -.22) * .38) * POWDER * exp(-sunk * REDDEN) + .16 * TINT * exp(-sunk * uCloud.w * REDDEN * .36) * fold)
    + sky * TINT * (.58 * exp(-up * .34) + .20) * fold
    + uCloudGlow * TINT * (1. - exp(-.55 * up)) / (1. + .11 * deep) * exp(-vec3(.06, .086, .124) * deep) * mix(.34 * fold, 1., inner);
  return mix(c, vec4(lit * 2.1, 0.), cover);             // flat heaps hide more of the sun than round ones
}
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
    uCloud: { value: new THREE.Vector4(1, 1, 0, 0) },
    uCloudSky: { value: full.sky.clone() },
    uCloudGlow: { value: new THREE.Color() },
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
      uniforms.uCloud.value.set(front.high, front.deep, front.thick, front.lean);
      uniforms.uCloudGlow.value.copy(front.glow);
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
      uniforms.uCloud.value.z = 0;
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
      uniforms.uCloudSky.value.copy(full.sky);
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
