import * as THREE from 'three';
import { HAZE, HEIGHT, LAND_ROUGH, SKY } from './glsl.ts';
import { surface } from './load.ts';
import type { Shaded, WorldLight, WorldUniforms } from './types.ts';

const MOST = 2400;

function billow() {
  const S = 256,
    data = new Uint8Array(S * S * 4);
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const field = (cells: number) => {
    const g = Float32Array.from({ length: cells * cells }, random);
    return (x: number, y: number) => {
      const fx = (x / S) * cells,
        fy = (y / S) * cells,
        i = Math.floor(fx),
        j = Math.floor(fy);
      let u = fx - i,
        v = fy - j;
      u = u * u * (3 - 2 * u);
      v = v * v * (3 - 2 * v);
      const at = (a: number, b: number) => g[(b % cells) * cells + (a % cells)];
      return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v;
    };
  };
  const make = () => [4, 8, 16, 32, 64].map(field),
    sets = [make(), make()];
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++)
      sets.forEach((octaves, c) => {
        let v = 0,
          a = 0.5;
        for (const f of octaves) {
          v += a * (c ? Math.abs(f(x, y) * 2 - 1) : f(x, y));
          a *= 0.55;
        }
        data[(y * S + x) * 4 + c] = Math.min(255, v * 255);
      });
  return surface(new THREE.DataTexture(data, S, S), { repeat: true });
}

export interface Dust {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  add(
    x: number,
    y: number,
    z: number,
    heading: number,
    radius: number,
    force: number,
    loose: number,
    now: number,
  ): void;
  splash(x: number, y: number, z: number, heading: number, radius: number, force: number, now: number): void;
  update(now: number): void;
  clear(): void;
  dispose(): void;
}

export function createDust(uniforms: WorldUniforms, light: WorldLight): Dust {
  const born = new Float32Array(MOST * 4).fill(-1e4),
    move = new Float32Array(MOST * 4),
    look = new Float32Array(MOST * 4);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute(
    'position',
    new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3),
  );
  geometry.setIndex([0, 1, 2, 0, 2, 3]);
  const parts = (
    [
      ['born', born],
      ['move', move],
      ['look', look],
    ] as const
  ).map(([name, array]) => {
    const a = new THREE.InstancedBufferAttribute(array, 4).setUsage(THREE.DynamicDrawUsage);
    geometry.setAttribute(name, a);
    return a;
  });
  geometry.instanceCount = MOST;
  const material = new THREE.ShaderMaterial({
    name: 'valley dust',
    transparent: true,
    depthWrite: false,
    premultipliedAlpha: true,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    uniforms: {
      ...uniforms,
      uBillow: { value: billow() },
      uSunLight: light.sunColor,
      uSkyLight: light.skyColor,
      uGroundLight: light.groundColor,
    },
    vertexShader: `
      #include <common>
      ${HEIGHT}${LAND_ROUGH}
      attribute vec4 born, move, look;
      uniform float uNow;
      uniform vec3 uWind;
      uniform vec3 uSunDirection, uSunLight, uSkyLight, uGroundLight;
      uniform highp sampler2DArray uGroundColour;
      varying vec2 vAt, vAge; varying vec3 vWorld, vLit; varying vec4 vLook; varying float vSoft, vSteep;
      void main() {
        float age = uNow - born.w, life = move.w;
        vAge = vec2(age, age / life);
        vAt = position.xy; vLook = look; vWorld = vLit = vec3(0.); vSoft = 1.; vSteep = 0.;
        gl_Position = vec4(2., 2., 2., 1.);
        if (age >= 0. && age <= life) {
          bool grain = look.w > 1.;
          vec3 c, side = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), top = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          float wide = look.x, high = look.x, pull = 0.;
          vec2 q = position.xy;
          if (grain) {
            c = born.xyz + move.xyz * age - vec3(0., 4.9 * age * age, 0.);
            float a = look.w * 17. + age * 9.;
            q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
          } else {
            // The air stops it quickly, then it only spreads, drifts and settles.
            float drag = 3.2 / sqrt(max(look.y, .05));
            c = born.xyz + move.xyz * (1. - exp(-drag * age)) / drag + uWind * age * smoothstep(0., 1.5, age);
            float size = look.x + (look.y - look.x) * (1. - exp(-2.6 * vAge.y));
            // Every one has its own shape: long or short, flat or billowing, a little tilted. From above it is round.
            vSteep = smoothstep(.2, .8, normalize(cameraPosition - c).y);
            wide = size * (.75 + .85 * fract(look.w * 7.31));
            high = size * mix(.32 + .38 * fract(look.w * 13.73), .8, vSteep);
            float a = (fract(look.w * 29.17) - .5) * mix(.35, 6., vSteep);
            q = mat2(cos(a), sin(a), -sin(a), cos(a)) * q;
            c.y = max(c.y, landHeight(c.xz) + high * .62);
            vSoft = high * .75;
            pull = high * vSteep;
          }
          vWorld = c + side * q.x * wide + top * q.y * high;
          // What it is made of and the light it lies in: those of the ground right here.
          vec4 land = landRough(c.xz, 2.);
          vec3 cover = coverRough(c.xz, 1.);
          vec2 lean = (land.xy * 255. - 128.) / 127.;
          vec3 n = vec3(lean.x, sqrt(max(1. - dot(lean, lean), .02)), lean.y);
          vec3 soil = mix(textureLod(uGroundColour, vec3(.5, .5, 0.), 11.).rgb, textureLod(uGroundColour, vec3(.5, .5, 1.), 11.).rgb, smoothstep(.25, .75, cover.r));
          vLit = soil * (uSunLight * RECIPROCAL_PI * max(dot(n, uSunDirection), 0.) * land.b + mix(uGroundLight, uSkyLight, .5 + .5 * n.y) * land.a * .9);
          if (look.w > 3.) vLit = uSkyLight * .50 + uSunLight * (.05 + .22 * pow(max(dot(normalize(c - cameraPosition), uSunDirection), 0.), 6.));   // a drop of water
          vLook.z *= 1. - .75 * cover.g;              // bare rock has little dust to give
          gl_Position = projectionMatrix * viewMatrix * vec4(vWorld + normalize(cameraPosition - vWorld) * pull, 1.);
        }
      }`,
    fragmentShader: `
      #include <common>
      ${SKY}${HAZE}${HEIGHT}
      uniform sampler2D uBillow;
      varying vec2 vAt, vAge; varying vec3 vWorld, vLit; varying vec4 vLook; varying float vSoft, vSteep;
      void main() {
        float r = length(vAt), a;
        vec3 c;
        if (vLook.w > 1.) {
          float edge = .55 + .4 * texture2D(uBillow, vAt * .11 + vLook.w * 3.7).r;
          if (r > edge) discard;
          c = vLit * (.8 + .5 * vAt.y);
          a = 1. - smoothstep(.85, 1., vAge.y);
        } else {
          vec2 q = vAt * (.13 + .07 * vLook.y) + vLook.w * vec2(31.3, 77.7);
          float slow = vAge.x * .03;
          float n = texture2D(uBillow, q + slow).r * .62 + texture2D(uBillow, q * 2.7 - slow * 1.7).g * .55;
          // Dense in the middle at first. The older it gets, the more holes open, until only shreds are left.
          float body = 1. - smoothstep(.05, 1., r), torn = mix(.26, .66, vAge.y);
          float thick = smoothstep(torn, torn + .42, n + body * .55 - .22) * smoothstep(0., .35, body);
          float gone = smoothstep(0., .06, vAge.y) * (1. - vAge.y) * (1. - vAge.y * .5);
          float above = mix(smoothstep(0., 1., (vWorld.y - landHeightAs(vWorld.xz, 1.)) / vSoft), 1., vSteep);
          a = thick * gone * vLook.z * above * smoothstep(.15, .9, distance(vWorld, cameraPosition));
          if (a < .003) discard;
          // As bright as the ground it came from. Only right before the sun it lights up a little.
          float toSun = max(dot(normalize(vWorld - cameraPosition), uSunDirection), 0.);
          // Fine powder is paler than wet or coarse soil, and a cloud is lighter on top than below.
          float grey = dot(vLit, vec3(.2126, .7152, .0722));
          c = mix(vLit, vec3(1.06, 1., .90) * grey, .45) * (1.24 + .6 * (n - .5) + .20 * vAt.y * (1. - vSteep)) * (1. + .6 * pow(toSun, 8.) * (1. - a));
        }
        gl_FragColor = vec4(inHaze(c, vWorld), 1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        gl_FragColor = vec4(gl_FragColor.rgb * a, a);
      }`,
  }) as Shaded<{ uBillow: THREE.IUniform<THREE.DataTexture> }>;
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'dust';
  mesh.frustumCulled = false;
  mesh.renderOrder = 950;
  mesh.visible = false;
  let next = 0,
    last = -1,
    seed = 5;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const put = (
    x: number,
    y: number,
    z: number,
    t: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    s0: number,
    s1: number,
    alpha: number,
    kind: number,
  ) => {
    const o = next * 4;
    born[o] = x;
    born[o + 1] = y;
    born[o + 2] = z;
    born[o + 3] = t;
    move[o] = vx;
    move[o + 1] = vy;
    move[o + 2] = vz;
    move[o + 3] = life;
    look[o] = s0;
    look[o + 1] = s1;
    look[o + 2] = alpha;
    look[o + 3] = kind;
    for (const p of parts) {
      p.addUpdateRange(o, 4);
      p.needsUpdate = true;
    }
    next = (next + 1) % MOST;
    last = Math.max(last, t + life);
  };
  return {
    mesh,
    add(x, y, z, heading, radius, force, loose, now) {
      const r = radius,
        big = Math.min(1, Math.max(0, (r - 0.08) / 0.26)),
        run = Math.min(1, Math.max(0, (force - 0.32) / 0.5));
      const amount = loose * Math.max(run, 0.8 * big, 0.06);
      const sx = Math.sin(heading),
        sz = Math.cos(heading);
      const thrown = Math.round((3 + 5 * run + 16 * big) * amount + random() * 0.6);
      for (let i = 0; i < thrown; i++) {
        const a = random() * 6.2832,
          ring = r * (0.5 + 0.8 * random()),
          out = (0.3 + 1.7 * Math.sqrt(r)) * (0.2 + random()) * (0.4 + 0.6 * amount);
        const back = -(0.2 + 1.6 * run) * out * random(),
          up = (0.12 + 0.5 * Math.sqrt(r)) * random() * (0.6 + 0.6 * run);
        const size = (0.05 + r * (1.1 + 2.2 * random() ** 1.5)) * (0.7 + 0.5 * amount);
        put(
          x + Math.sin(a) * ring,
          y,
          z + Math.cos(a) * ring,
          now + random() * 0.08,
          Math.sin(a) * out + sx * back,
          up,
          Math.cos(a) * out + sz * back,
          (0.6 + 1.8 * Math.sqrt(r)) * (0.6 + 0.8 * random()),
          size * 0.3,
          size,
          (0.7 + 0.1 * big) * (0.45 + 0.55 * amount) * (0.5 + 0.7 * random()),
          random() * 0.98,
        );
      }
      const hanging = r < 0.035 ? 0 : Math.round((7 * run + 10 * big) * loose);
      for (let i = 0; i < hanging; i++) {
        const along = (random() * 2.4 - 1.7) * (0.25 + r * 7) * (0.5 + 0.5 * run),
          across = (random() - 0.5) * (0.3 + r * 4),
          size = (0.28 + r * (4 + 4 * random())) * (0.7 + 0.5 * random());
        put(
          x + sx * along + sz * across,
          y,
          z + sz * along - sx * across,
          now + 0.05 + random() * 0.45,
          sx * run * 0.5 * random(),
          0.05 * random(),
          sz * run * 0.5 * random(),
          (2.2 + 3 * Math.sqrt(r)) * (0.6 + 0.8 * random()),
          size * 0.45,
          size,
          (0.52 + 0.06 * big) * (0.45 + 0.9 * random()) * (0.4 + 0.6 * amount),
          random() * 0.98,
        );
      }
      const grains = Math.round((3 * run + 22 * big) * amount);
      for (let i = 0; i < grains; i++) {
        const a = random() * 6.2832,
          v = (0.35 + 1.5 * Math.sqrt(r)) * (0.3 + random()),
          up = (0.5 + 1.7 * Math.sqrt(r)) * (0.4 + 0.8 * random());
        put(
          x + Math.sin(a) * r,
          y + 0.01,
          z + Math.cos(a) * r,
          now,
          Math.sin(a) * v,
          up,
          Math.cos(a) * v,
          up / 4.9,
          (0.0016 + 0.012 * r) * (0.5 + random()),
          1,
          1,
          1.01 + random() * 0.9,
        );
      }
    },
    splash(x, y, z, heading, radius, force, now) {
      const big = Math.min(1, Math.max(0, (radius - 0.06) / 0.26)),
        many = Math.round(5 + 9 * force + 26 * big),
        sx = Math.sin(heading),
        sz = Math.cos(heading);
      for (let i = 0; i < many; i++) {
        const a = random() * 6.2832,
          v = (0.3 + 1.3 * Math.sqrt(radius)) * (0.3 + random()) * (0.5 + 0.7 * force),
          up = (0.7 + 2.3 * Math.sqrt(radius)) * (0.35 + 0.8 * random()) * (0.5 + 0.6 * force);
        put(
          x + Math.sin(a) * radius,
          y,
          z + Math.cos(a) * radius,
          now + random() * 0.05,
          Math.sin(a) * v + sx * v * 0.7,
          up,
          Math.cos(a) * v + sz * v * 0.7,
          up / 4.9,
          (0.0035 + 0.011 * radius) * (0.4 + random()),
          1,
          1,
          3.01 + random() * 0.9,
        );
      }
    },
    update(now) {
      mesh.visible = now < last;
    },
    clear() {
      born.fill(-1e4);
      for (const p of parts) {
        p.clearUpdateRanges();
        p.addUpdateRange(0, MOST * 4);
        p.needsUpdate = true;
      }
      last = -1;
      mesh.visible = false;
    },
    dispose() {
      geometry.dispose();
      material.uniforms.uBillow.value.dispose();
      material.dispose();
    },
  };
}
