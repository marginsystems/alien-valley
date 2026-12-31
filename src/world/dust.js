// Dust thrown up by feet: soft low clouds that the sun shines through, and a few grains that fly and fall.
// Every speck is worked out in the shader from when and how it left the ground.
import * as THREE from 'three';
import { HAZE, HEIGHT, SKY } from './glsl.js';
import { surface } from './load.js';

const MOST = 1400;

// Billowing noise that tiles, made once.
function billow() {
  const S = 256, data = new Uint8Array(S * S * 4);
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const field = (cells) => {
    const g = Float32Array.from({ length: cells * cells }, random);
    return (x, y) => {
      const fx = x / S * cells, fy = y / S * cells, i = Math.floor(fx), j = Math.floor(fy);
      let u = fx - i, v = fy - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const at = (a, b) => g[(b % cells) * cells + a % cells];
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
  };
  const make = () => [4, 8, 16, 32, 64].map(field), sets = [make(), make()];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) sets.forEach((octaves, c) => {
    let v = 0, a = .5;
    for (const f of octaves) { v += a * (c ? Math.abs(f(x, y) * 2 - 1) : f(x, y)); a *= .55; }
    data[(y * S + x) * 4 + c] = Math.min(255, v * 255);
  });
  return surface(new THREE.DataTexture(data, S, S), { repeat: true });
}

export function createDust(uniforms, light) {
  const born = new Float32Array(MOST * 4).fill(-1e4), move = new Float32Array(MOST * 4), look = new Float32Array(MOST * 4);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const parts = [['born', born], ['move', move], ['look', look]].map(([name, array]) => {
    const a = new THREE.InstancedBufferAttribute(array, 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  });
  geometry.instanceCount = MOST;
  const material = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, premultipliedAlpha: true,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: { ...uniforms, uBillow: { value: billow() }, uSunLight: light.sunColor, uSkyLight: light.skyColor, uGroundLight: light.groundColor },
    vertexShader: /* glsl */`
      #include <common>
      ${HEIGHT}
      attribute vec4 born, move, look;
      uniform float uNow;
      uniform sampler2D uLandNear;
      varying vec2 vAt; varying vec3 vWorld; varying vec4 vLook; varying vec2 vAge; varying vec3 vSide, vTop; varying float vSun;
      void main() {
        float age = uNow - born.w, life = move.w;
        vAge = vec2(age, age / life);
        vAt = position.xy; vLook = look;
        if (age < 0. || age > life) { gl_Position = vec4(2., 2., 2., 1.); return; }
        vec3 c;
        float size;
        bool grain = look.w > 1.;
        if (grain) {
          c = born.xyz + move.xyz * age - vec3(0., 4.9 * age * age, 0.);
          size = look.x;
        } else {
          // The air stops it quickly, then it only spreads, drifts and slowly rises.
          float drag = 3.2 / sqrt(max(look.y, .05));
          c = born.xyz + move.xyz * (1. - exp(-drag * age)) / drag + vec3(.16, .02, -.09) * age * smoothstep(0., 1.5, age);
          size = look.x + (look.y - look.x) * (1. - exp(-2.6 * vAge.y));
          c.y = max(c.y, landHeight(c.xz) + size * .22);
        }
        vSide = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
        vTop = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        float a = look.w * 17. + (grain ? age * 9. : age * .12 * sign(look.w - .5));
        vec2 q = mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy;
        // Clouds lie flatter than they are wide.
        vWorld = c + (vSide * q.x + vTop * q.y * (grain ? 1. : .78)) * size;
        vSun = textureLod(uLandNear, c.xz / 128. + .5, 1.).b;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.);
      }`,
    fragmentShader: /* glsl */`
      #include <common>
      ${SKY}${HAZE}${HEIGHT}
      uniform sampler2D uBillow;
      uniform vec3 uSunLight, uSkyLight, uGroundLight, uSoil;
      varying vec2 vAt; varying vec3 vWorld; varying vec4 vLook; varying vec2 vAge; varying vec3 vSide, vTop; varying float vSun;
      void main() {
        float r = length(vAt);
        vec3 eye = normalize(vWorld - cameraPosition);
        float toSun = max(dot(eye, uSunDirection), 0.);
        if (vLook.w > 1.) {
          float edge = .55 + .4 * texture2D(uBillow, vAt * .11 + vLook.w * 3.7).r;
          if (r > edge) discard;
          vec3 c = uSoil * .7 * (uSunLight * RECIPROCAL_PI * (.35 + .5 * vAt.y) * vSun + uSkyLight * .8);
          gl_FragColor = vec4(inHaze(c, vWorld), 1.) * (1. - smoothstep(.85, 1., vAge.y));
        } else {
          vec2 q = vAt * .19 + vLook.w * vec2(3.1, 7.7);
          float slow = vAge.x * .035;
          float n = texture2D(uBillow, q + slow).r * .62 + texture2D(uBillow, q * 2.3 - slow * 1.7).g * .55;
          float thick = (1. - smoothstep(.12, 1., r + (n - .5) * .95)) * smoothstep(.12, .62, n);
          // Thinner and more torn the older it gets.
          float gone = smoothstep(0., .07, vAge.y) * pow(1. - vAge.y, 1.6);
          float above = vWorld.y - landHeight(vWorld.xz);
          float soft = vLook.y * .3;
          float a = thick * gone * vLook.z * smoothstep(0., soft, above) * smoothstep(.15, .9, distance(vWorld, cameraPosition));
          if (a < .002) discard;
          // Lit from the sun's side, glowing when the sun stands behind it.
          vec3 body = normalize(vSide * vAt.x + vTop * vAt.y - eye * sqrt(max(0., 1. - r * r)) + (n - .5) * .8);
          float day = .5 + .5 * dot(body, uSunDirection);
          float phase = .30 + .55 * day * day + 2.3 * pow(toSun, 7.) * (1. - .5 * a);
          vec3 c = mix(uSoil, vec3(dot(uSoil, vec3(.4))), .12) * 1.55 * (uSunLight * RECIPROCAL_PI * phase * mix(.25, 1., vSun) + uSkyLight * (.6 + .4 * body.y) + uGroundLight * .25);
          c = inHaze(c, vWorld);
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          gl_FragColor = vec4(gl_FragColor.rgb * a, a);
          return;
        }
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'dust';
  mesh.frustumCulled = false;
  mesh.renderOrder = 950;
  mesh.visible = false;
  let next = 0, last = -1, seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const put = (x, y, z, t, vx, vy, vz, life, s0, s1, alpha, kind) => {
    const o = next * 4;
    born[o] = x; born[o + 1] = y; born[o + 2] = z; born[o + 3] = t;
    move[o] = vx; move[o + 1] = vy; move[o + 2] = vz; move[o + 3] = life;
    look[o] = s0; look[o + 1] = s1; look[o + 2] = alpha; look[o + 3] = kind;
    for (const p of parts) { p.addUpdateRange(o, 4); p.needsUpdate = true; }
    next = (next + 1) % MOST;
    last = Math.max(last, t + life);
  };
  return {
    mesh,
    // radius of the foot in metres, force 0..1, loose 0..1: how much there is to throw up.
    add(x, y, z, heading, radius, force, loose, now) {
      const r = radius, big = Math.min(1, Math.max(0, (r - .04) / .5));
      // A foot that comes down fast throws more, higher and further back.
      const amount = force * loose, fast = Math.max(0, (force - .55) / .45);
      if (amount < .03) return;
      const puffs = Math.round((6 + 5 * fast + 52 * big ** .7) * (.4 + .6 * amount));
      for (let i = 0; i < puffs; i++) {
        const a = random() * 6.2832, ring = r * (.75 + .5 * random());
        // Air pressed out from under the sole runs along the ground, a little more to the back.
        const out = (.35 + 1.9 * Math.sqrt(r)) * (.4 + .9 * random()) * (.5 + .5 * force);
        const back = -(.25 + .9 * fast) * out, up = (.22 + .62 * Math.sqrt(r)) * random() * (1 + .8 * fast);
        const s1 = (.10 + .10 * fast + r * (1.5 + 2.4 * random() ** 1.6)) * (.75 + .5 * force);
        put(x + Math.sin(a) * ring, y + s1 * .12, z + Math.cos(a) * ring, now + random() * .05,
          Math.sin(a) * out + Math.sin(heading) * back, up, Math.cos(a) * out + Math.cos(heading) * back,
          (1. + 4.4 * Math.sqrt(r)) * (.65 + .7 * random()), s1 * .28, s1, (.30 + .24 * big) * (.4 + .6 * amount) * (.6 + .8 * random()), random() * .98);
      }
      const grains = Math.round((2 + 22 * big) * amount);
      for (let i = 0; i < grains; i++) {
        const a = random() * 6.2832, v = (.35 + 1.5 * Math.sqrt(r)) * (.3 + random()), up = (.5 + 1.7 * Math.sqrt(r)) * (.4 + .8 * random());
        put(x + Math.sin(a) * r, y + .01, z + Math.cos(a) * r, now, Math.sin(a) * v, up, Math.cos(a) * v, up / 4.9, (.0016 + .012 * r) * (.5 + random()), 1, 1, 1.01 + random() * .9);
      }
    },
    update(now) { mesh.visible = now < last; },
    clear() { born.fill(-1e4); for (const p of parts) { p.clearUpdateRanges(); p.addUpdateRange(0, MOST * 4); p.needsUpdate = true; } last = -1; mesh.visible = false; },
    dispose() { geometry.dispose(); material.uniforms.uBillow.value.dispose(); material.dispose(); },
  };
}
