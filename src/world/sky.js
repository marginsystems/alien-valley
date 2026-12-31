// The photographed sky, its sun, and the same light as an environment map.
import * as THREE from 'three';
import { SKY, HAZE } from './glsl.js';
import { bytes, json, pixels, surface } from './load.js';


export async function loadSky(at) {
  const [info, base, detail] = await Promise.all([json(`${at}sky.json`), bytes(`${at}sky_base.bin`), pixels(`${at}sky_detail.webp`)]);
  const [w, h] = info.base;
  const rgb = new Uint16Array(base), rgba = new Uint16Array(w * h * 4);
  for (let i = 0; i < w * h; i++) { rgba[i * 4] = rgb[i * 3]; rgba[i * 4 + 1] = rgb[i * 3 + 1]; rgba[i * 4 + 2] = rgb[i * 3 + 2]; rgba[i * 4 + 3] = 0x3c00; }
  const smooth = surface(new THREE.DataTexture(rgba, w, h, THREE.RGBAFormat, THREE.HalfFloatType), { mips: false });
  smooth.wrapS = THREE.RepeatWrapping;
  const fine = surface(new THREE.DataTexture(new Uint8Array(detail.data.buffer), detail.width, detail.height), { anisotropy: 4 });
  fine.wrapS = THREE.RepeatWrapping;
  const { azimuth, elevation } = info.sun;
  const direction = new THREE.Vector3(Math.cos(elevation) * Math.cos(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.sin(azimuth));
  return { info, smooth, fine, direction };
}

export function createDome(sky, uniforms) {
  const material = new THREE.ShaderMaterial({
    depthWrite: false, depthTest: true, fog: false, toneMapped: true,
    uniforms: {
      ...uniforms,
      uSkyDetail: { value: sky.fine }, uDetail: { value: sky.info.detail },
      uDisc: { value: new THREE.Color() },
      uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uAhead: { value: new THREE.Vector3() },
    },
    vertexShader: /* glsl */`
      uniform vec3 uRight, uUp, uAhead;
      varying vec3 vRay;
      void main() {
        gl_Position = vec4(position.xy, 1., 1.);
        vRay = uAhead + position.x * uRight + position.y * uUp;
      }`,
    fragmentShader: /* glsl */`
      varying vec3 vRay;
      uniform sampler2D uSkyDetail;
      uniform float uDetail;
      uniform vec3 uDisc;
      ${SKY}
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
        // The sun's disc, as wide as in the photo.
        float a = acos(clamp(dot(d, uSunDirection), -1., 1.));
        c += uDisc * (1. - smoothstep(.0044, .0056, a));
        gl_FragColor = vec4(c, 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <dithering_fragment>
      }`,
    dithering: true,
  });
  const mesh = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), material);
  mesh.name = 'sky';
  mesh.frustumCulled = false;
  mesh.renderOrder = 900;               // after everything solid: only what is still empty gets drawn
  mesh.onBeforeRender = (renderer, scene, camera) => {
    const u = material.uniforms, e = camera.matrixWorld.elements, p = camera.projectionMatrix.elements;
    // Works for shifted frusta as well.
    u.uRight.value.set(e[0], e[1], e[2]).multiplyScalar(1 / p[0]);
    u.uUp.value.set(e[4], e[5], e[6]).multiplyScalar(1 / p[5]);
    u.uAhead.value.set(-e[8], -e[9], -e[10])
      .addScaledVector(u.uRight.value, p[8]).addScaledVector(u.uUp.value, p[9]);
    material.uniformsNeedUpdate = true;
  };
  return mesh;
}

// Sky above, sunlit ground below, no sun: the sun is a light of its own.
export function environment(renderer, sky, ground) {
  const scene = new THREE.Scene();
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false,
    uniforms: { uSkyBase: { value: sky.smooth }, uSunDirection: { value: sky.direction }, uGround: { value: ground } },
    vertexShader: 'varying vec3 vRay; void main() { vRay = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: /* glsl */`
      varying vec3 vRay;
      uniform vec3 uGround;
      ${SKY}
      void main() {
        vec3 d = normalize(vRay);
        vec3 up = min(skyLight(atan(d.z, d.x), max(d.y, .02)), vec3(14.));
        vec3 down = mix(uGround, hazeLight(d), .35 * exp(min(d.y, 0.) * 9.));
        gl_FragColor = vec4(mix(down, up, smoothstep(-.02, .05, d.y)), 1.);
      }`,
  });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 96, 64), material);
  scene.add(ball);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(scene, 0, .1, 100);
  pmrem.dispose(); ball.geometry.dispose(); material.dispose();
  return target;
}

export { SKY, HAZE };
