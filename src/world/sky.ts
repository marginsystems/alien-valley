import * as THREE from 'three';
import type { Shaded, WorldUniforms } from './types.ts';
import { NOISE, SKY } from './glsl.ts';
import { smoothSky, towards, type SkyInfo } from './days.ts';
import { bytes, json, pixels, surface } from './load.ts';

export interface SkyMaps {
  info: SkyInfo;
  smooth: THREE.DataTexture;
  fine: THREE.DataTexture;
  direction: THREE.Vector3;
}

export async function loadSky(at: string): Promise<SkyMaps> {
  const [info, base, detail] = await Promise.all([
    json<SkyInfo>(`${at}sky.json`),
    bytes(`${at}sky_base.bin`),
    pixels(`${at}sky_detail.webp`),
  ]);
  const fine = surface(new THREE.DataTexture(new Uint8Array(detail.data.buffer), detail.width, detail.height), {
    anisotropy: 4,
  });
  fine.wrapS = THREE.RepeatWrapping;
  return { info, smooth: smoothSky(info, base), fine, direction: towards(info.sun) };
}

interface DomeUniforms {
  uDetail: THREE.IUniform<number>;
  uDisc: THREE.IUniform<THREE.Color>;
  uHalo: THREE.IUniform<THREE.Color>;
  uRight: THREE.IUniform<THREE.Vector3>;
  uUp: THREE.IUniform<THREE.Vector3>;
  uAhead: THREE.IUniform<THREE.Vector3>;
}

export type Dome = THREE.Mesh<THREE.BufferGeometry, Shaded<DomeUniforms>>;

export function createDome(sky: SkyMaps, uniforms: WorldUniforms): Dome {
  const moon = new THREE.Vector3(Math.cos(0.235) * Math.cos(-1.93), Math.sin(0.235), Math.cos(0.235) * Math.sin(-1.93));
  const material = new THREE.ShaderMaterial({
    name: 'valley sky',
    depthWrite: false,
    depthTest: true,
    fog: false,
    toneMapped: true,
    uniforms: {
      ...uniforms,
      uSkyDetail: { value: sky.fine },
      uDetail: { value: sky.info.detail },
      uDisc: { value: new THREE.Color() },
      uHalo: { value: new THREE.Color(1, 0.8, 0.52) },
      uMoon: { value: moon },
      uMoonLight: { value: 0.62 },
      uRight: { value: new THREE.Vector3() },
      uUp: { value: new THREE.Vector3() },
      uAhead: { value: new THREE.Vector3() },
    },
    vertexShader: `
      uniform vec3 uRight, uUp, uAhead;
      varying vec3 vRay;
      void main() {
        gl_Position = vec4(position.xy, 1., 1.);
        vRay = uAhead + position.x * uRight + position.y * uUp;
      }`,
    fragmentShader: `
      varying vec3 vRay;
      uniform sampler2D uSkyDetail;
      uniform float uDetail;
      uniform vec3 uDisc, uHalo;
      uniform vec3 uMoon;
      uniform float uMoonLight;
      const float MOON = .031;
      ${SKY}${NOISE}
      #include <common>
      #include <dithering_pars_fragment>
      void main() {
        vec3 d = normalize(vRay);
        vec2 uv = vec2(atan(d.z, d.x) * .15915494 + .5, acos(clamp(d.y, -1., 1.)) * .31830989 / SKY_ROWS);
        vec2 dx = dFdx(uv), dy = dFdy(uv);
        dx.x -= round(dx.x); dy.x -= round(dy.x);
        uv.y = min(uv.y, .996);
        vec3 c = textureLod(uSkyBase, uv, 0.).rgb;
        c *= 1. + (textureGrad(uSkyDetail, uv, dx, dy).rgb - .5) * 2. * uDetail;
        c = onFilm(c, d);
        // A large moon by day: it only ever adds light, so its dark side is the sky itself.
        float m = dot(d, uMoon);
        if (m > .9975) {
          vec3 side = normalize(cross(vec3(0., 1., 0.), uMoon)), top = cross(uMoon, side);
          vec2 q = vec2(dot(d, side), dot(d, top)) / MOON;
          float r = dot(q, q);
          if (r < 1.) {
            vec3 n = normalize(side * q.x + top * q.y - uMoon * sqrt(1. - r));
            vec2 k = q * (1. + .25 * r);
            float seas = smoothstep(.42, .66, noise1(k * 1.7 + 4.) * .62 + noise1(k * 4.3) * .28 + noise1(k * 11.) * .1);
            float marks = noise1(k * 23.) * .5 + noise1(k * 47.) * .3 + noise1(k * 9. + 2.) * .2;
            float lit = pow(max(dot(n, uSunDirection), 0.), .7);
            c += vec3(.50, .47, .41) * uMoonLight * lit * (1. - .42 * seas) * (.8 + .4 * marks) * (1. - smoothstep(.975, 1., sqrt(r)));
          }
        }
        // The sun's disc, as wide as in the photo.
        float a = acos(clamp(dot(d, uSunDirection), -1., 1.));
        // Dust in the air spreads it into a warm halo.
        c += uHalo * (2.6 * exp(-a * 58.) + .75 * exp(-a * 15.) + .22 * exp(-a * 5.));
        c += uDisc * (1. - smoothstep(.0040, .0062, a));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <dithering_fragment>
      }`,
    dithering: true,
  }) as Shaded<DomeUniforms>;
  const mesh = new THREE.Mesh(
    new THREE.BufferGeometry().setAttribute(
      'position',
      new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3),
    ),
    material,
  );
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = 900;
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const u = material.uniforms,
      e = camera.matrixWorld.elements,
      p = camera.projectionMatrix.elements;
    u.uRight.value.set(e[0], e[1], e[2]).multiplyScalar(1 / p[0]);
    u.uUp.value.set(e[4], e[5], e[6]).multiplyScalar(1 / p[5]);
    u.uAhead.value.set(-e[8], -e[9], -e[10]).addScaledVector(u.uRight.value, p[8]).addScaledVector(u.uUp.value, p[9]);
    material.uniformsNeedUpdate = true;
  };
  return mesh;
}

export type MakeEnvironment = (
  smooth: THREE.DataTexture,
  direction: THREE.Vector3,
  ground: THREE.Color,
) => THREE.WebGLRenderTarget;

export interface Environment {
  make: MakeEnvironment;
  dispose(): void;
}

export function createEnvironment(renderer: THREE.WebGLRenderer): Environment {
  const scene = new THREE.Scene();
  const material = new THREE.ShaderMaterial({
    name: 'valley light',
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uSkyBase: { value: null }, uSunDirection: { value: null }, uGround: { value: null } },
    vertexShader:
      'varying vec3 vRay; void main() { vRay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      varying vec3 vRay;
      uniform vec3 uGround;
      ${SKY}
      void main() {
        vec3 d = normalize(vRay);
        vec3 up = min(skyLight(atan(d.z, d.x), max(d.y, .02)), vec3(14.));
        vec3 down = mix(uGround, skyLight(atan(d.z, d.x), .06), .35 * exp(min(d.y, 0.) * 9.));
        gl_FragColor = vec4(mix(down, up, smoothstep(-.02, .05, d.y)), 1.);
      }`,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 96, 64), material);
  scene.add(ball);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const make: MakeEnvironment = (smooth, direction, ground) => {
    const u = material.uniforms;
    u.uSkyBase.value = smooth;
    u.uSunDirection.value = direction;
    u.uGround.value = ground;
    return pmrem.fromScene(scene, 0, 0.1, 100);
  };
  const blank = new THREE.DataTexture(new Uint8Array(4), 1, 1);
  blank.needsUpdate = true;
  make(blank, new THREE.Vector3(0, 1, 0), new THREE.Color()).dispose();
  blank.dispose();
  return {
    make,
    dispose() {
      pmrem.dispose();
      ball.geometry.dispose();
      material.dispose();
    },
  };
}
