import * as THREE from 'three';
import { HAZE, LAND_ROUGH, NOISE, SKY } from './glsl.ts';
import { surface } from './load.ts';
import { CLOUD, UNDER } from './weather.ts';
import { STAND } from './stand.ts';
import type { createPicture } from './picture.ts';
import type { Ground, WorldLight, Look, Stream, Uniforms } from './types.ts';

interface RiverOptions {
  ground: Ground;
  uniforms: Uniforms;
  light: WorldLight;
  look: Look;
  picture: ReturnType<typeof createPicture>;
  dome: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
}
interface Still {
  x: number;
  z: number;
  y: number;
  ends: (x: number, z: number) => boolean;
}

const RINGS = 16,
  MAP = 256;

function waves() {
  const S = 256,
    data = new Uint8Array(S * S * 4),
    sin = Float32Array.from({ length: S }, (_, i) => Math.sin((i / S) * 2 * Math.PI));
  let seed = 91;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647,
    list: [number, number, number, number, number][] = [];
  while (list.length < 46) {
    const x = Math.round((random() - 0.5) * 44),
      y = Math.round((random() - 0.5) * 44),
      k = Math.hypot(x, y);
    if (k < 2.5 || k > 22) continue;
    list.push([x, y, Math.floor(random() * S), k ** -1.35, list.length % 2]);
  }
  const sx = new Float32Array(S * S),
    sy = new Float32Array(S * S),
    h = [new Float32Array(S * S), new Float32Array(S * S)];
  for (const [kx, ky, at, a, set] of list)
    for (let j = 0, o = 0; j < S; j++)
      for (let i = 0; i < S; i++, o++) {
        const p = (kx * i + ky * j + at) & (S - 1),
          c = sin[(p + S / 4) & (S - 1)] * a;
        h[set][o] += sin[p] * a;
        sx[o] += c * kx;
        sy[o] += c * ky;
      }
  const most = (v: Float32Array) => {
      let m = 0;
      for (const a of v) m = Math.max(m, Math.abs(a));
      return m;
    },
    lean = Math.max(most(sx), most(sy)),
    high = h.map(most);
  for (let o = 0; o < S * S; o++) {
    data[o * 4] = 127.5 + (sx[o] / lean) * 127;
    data[o * 4 + 1] = 127.5 + (sy[o] / lean) * 127;
    data[o * 4 + 2] = 127.5 + (h[0][o] / high[0]) * 127;
    data[o * 4 + 3] = 127.5 + (h[1][o] / high[1]) * 127;
  }
  return surface(new THREE.DataTexture(data, S, S), { repeat: true, anisotropy: 8 });
}

interface River {
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  water(out: Float32Array, n: number): void;
  ring(x: number, z: number, now: number, strength: number): void;
  dispose(): void;
}

export function createRiver({ ground, uniforms, light, look, picture, dome }: RiverOptions): River {
  const { river, pools } = ground,
    quality = look.quality;

  const level_ = new Float32Array(MAP * MAP).fill(-50),
    gap = new Float32Array(MAP * MAP).fill(60);
  const near = (i: number, j: number, level: number, away: number) => {
    if (i < 0 || j < 0 || i >= MAP || j >= MAP) return;
    const k = j * MAP + i;
    if (away < gap[k]) {
      gap[k] = away;
      level_[k] = level;
    }
  };
  for (let k = 0; k < MAP * MAP; k++) {
    const i = k % MAP,
      j = (k - i) / MAP,
      s = ground.stream((i + 0.5) * 2 - 256, (j + 0.5) * 2 - 256, {});
    if (s) near(i, j, s.level, s.away);
  }
  for (const [x, z, y, r] of pools) {
    const a = Math.floor(x / 2) + 128,
      b = Math.floor(z / 2) + 128,
      n = Math.ceil(r / 2) + 2;
    for (let j = b - n; j <= b + n; j++)
      for (let i = a - n; i <= a + n; i++)
        near(i, j, y, Math.hypot((i + 0.5) * 2 - 256 - x, (j + 0.5) * 2 - 256 - z) - r);
  }

  const position: number[] = [],
    flow: number[] = [],
    state: number[] = [],
    index: number[] = [],
    ids = new Map<string, number>(),
    at: Partial<Stream> = {};
  const ashore = (x: number, z: number) => {
    const k = (z + 256) * 512 + x + 256;
    return !(ground.wet[k] && ground.wet[k - 1] && ground.wet[k - 512] && ground.wet[k - 513]);
  };
  function corner(x: number, z: number, still?: Still) {
    const key = still ? `${still.x},${still.z},${x},${z}` : `${x},${z}`;
    let id = ids.get(key);
    if (id !== undefined) return id;
    ids.set(key, (id = position.length / 3));
    const s = still ? null : ground.stream(x, z, at),
      level = still?.y ?? s?.level ?? 0,
      bed = ground.base(x, z),
      away = bed < level && (still?.ends ?? ashore)(x, z);
    position.push(x, away ? bed - 0.05 : level, z);
    flow.push(s ? s.dx * s.speed : 0, s ? s.dz * s.speed : 0);
    state.push(away ? 0 : level - bed, s?.rough ?? 0, s?.still ?? 1, s?.away ?? 0);
    return id;
  }
  const square = (x: number, z: number, d: number, still?: Still) => {
    const a = corner(x, z, still),
      b = corner(x + d, z, still),
      c = corner(x, z + d, still),
      e = corner(x + d, z + d, still);
    index.push(a, c, b, b, c, e);
  };
  function under(x: number, z: number, d: number, level: number) {
    for (let j = 0; j <= 2; j++)
      for (let i = 0; i <= 2; i++) if (ground.base(x + (i * d) / 2, z + (j * d) / 2) < level + 0.03) return true;
    return false;
  }
  const end = river.at(-1);
  ground.wet.forEach((kind, k) => {
    if (!kind) return;
    const x = (k % 512) - 256,
      z = Math.floor(k / 512) - 256;
    if (kind === 1) square(x, z, 1);
    else if (end) {
      square(x, z, 1, { x: 0, z: 0, y: end[2], ends: ashore });
      near(Math.floor(x / 2) + 128, Math.floor(z / 2) + 128, end[2], -1);
    }
  });
  pools.forEach(([x, z, y, r], k) => {
    const d = r > 2.6 ? 0.5 : 0.3,
      n = Math.ceil((r * 1.6) / d),
      still = { x, z, y, ends: (a: number, b: number) => !ground.within(k, a, b, 1) };
    for (let j = -n; j < n; j++)
      for (let i = -n; i < n; i++) {
        const a = x + i * d,
          b = z + j * d;
        if (ground.within(k, a + d / 2, b + d / 2, 2) && under(a, b, d, y)) square(a, b, d, still);
      }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('flow', new THREE.BufferAttribute(new Float32Array(flow), 2));
  geometry.setAttribute('state', new THREE.BufferAttribute(new Float32Array(state), 4));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
  geometry.computeBoundingSphere();

  const rings = Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -100, 0));
  let next = 0;
  const own = {
    uWaves: { value: waves() },
    uRings: { value: rings },
    uSunLight: light.sunColor,
    uSkyLight: light.skyColor,
    uSee: { value: new THREE.Matrix4() },
    uNearFar: { value: new THREE.Vector2() },
    uSkyDetail: dome.material.uniforms.uSkyDetail,
    uDetail: dome.material.uniforms.uDetail,
    uSwallow: { value: new THREE.Vector3(4.4, 1.45, 1.75) },
    uBody: { value: new THREE.Vector3(0.003, 0.0165, 0.013) },
  };
  const material = new THREE.ShaderMaterial({
    name: 'valley water',
    transparent: true,
    depthWrite: true,
    uniforms: { ...uniforms, ...picture.share, ...own },
    defines: { STEPS: [0, 20, 32][quality], ...(quality ? {} : { PLAIN: 1 }) },
    vertexShader: `
      attribute vec2 flow; attribute vec4 state;
      varying vec3 vWorld; varying vec2 vFlow; varying vec4 vState;
      void main() { vWorld = (modelMatrix * vec4(position, 1.)).xyz; vFlow = flow; vState = state; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }`,
    fragmentShader: `
      varying vec3 vWorld; varying vec2 vFlow; varying vec4 vState;
      uniform sampler2D uWaves, uScreen, uSkyDetail; uniform highp sampler2D uScreenDepth;
      uniform vec3 uScreenSize, uSunLight, uSkyLight, uSwallow, uBody; uniform float uNow, uDetail; uniform mat4 uSee; uniform vec2 uNearFar; uniform vec4 uRings[${RINGS}]; uniform vec3 uWind;
      ${NOISE}${SKY}${HAZE}${LAND_ROUGH}${UNDER}${CLOUD}${STAND}
      #include <common>
      #include <dithering_pars_fragment>
      vec3 bright(vec3 c) { return c * (c * (c * .305306011 + .682171111) + .012522878); }
      #ifdef TONE_MAPPING
      vec3 shown(vec3 c) { return toneMapping(c); }
      #else
      vec3 shown(vec3 c) { return c; }
      #endif
      float farOf(float d) { return uNearFar.x * uNearFar.y / (uNearFar.y - d * (uNearFar.y - uNearFar.x)); }
      float seenAt(vec2 uv) { return farOf(textureLod(uScreenDepth, uv, 0.).r); }
      vec3 skyAt(vec3 d) {
        d.y = max(d.y, .012); vec2 uv = vec2(atan(d.z, d.x) * .15915494 + .5, acos(clamp(d.y, -1., 1.)) * .31830989 / SKY_ROWS); uv.y = min(uv.y, .996);
        vec3 c = textureLod(uSkyBase, uv, 0.).rgb * (1. + (textureLod(uSkyDetail, uv, 1.5).rgb - .5) * 2. * uDetail);
        c = onFilm(c, d) * uAir; float l = dot(c, vec3(.2126, .7152, .0722)); return c * (l > .55 ? (.55 + .45 * (1. - exp(-(l - .55) / .8))) / l : 1.);   // the glare itself is left to the sparks
      }
      // Leaning of the waves, carried along by the water: two copies that take turns, so that nobody sees one start again.
      vec4 carried(vec2 p, float size, float phase) {
        float a = fract(phase), b = fract(phase + .5); vec2 f = vFlow * 2.6;
        vec4 u = texture(uWaves, (p - f * (a - .5)) / size + floor(phase) * vec2(.37, .61)), v = texture(uWaves, (p - f * (b - .5)) / size + floor(phase + .5) * vec2(.37, .61) + .5);
        return mix(u, v, abs(a * 2. - 1.)) * 2. - 1.;
      }
      void main() {
        vec3 toEye = cameraPosition - vWorld; float away = length(toEye); vec3 V = toEye / away; vec2 p = vWorld.xz;
        float rough = vState.y, still = vState.z, speed = length(vFlow), phase = uNow / 2.6 + noise1(p * .11) * 1.7;
        // ---- waves ----
        float wind = length(uWind.xz) * 2.;
        vec4 large = carried(p, 5.3, phase), little = carried(p * mat2(.8, .6, -.6, .8), 1.45, phase * 1.31 + .3);
        vec4 breeze = texture(uWaves, p / 9.1 + uWind.xz * uNow * .11) + texture(uWaves, p.yx / 3.7 - uWind.xz * uNow * .16) - 1.;
        float lively = mix(.022 + .055 * smoothstep(.1, .9, speed) + .16 * rough, .010, still);
        vec2 lean = large.xy * lively + little.xy * lively * (.55 + .7 * rough) + breeze.xy * (.011 + .03 * min(wind, 2.)) * mix(1., .55, still);
        for (int i = 0; i < ${RINGS}; i++) {
          vec4 r = uRings[i]; float age = uNow - r.z; if (age > 3.2 || age < 0.) continue;
          vec2 d = p - r.xy; float l = length(d), edge = l - age * .95; if (abs(edge) > .55) continue;
          lean += d / max(l, .05) * cos(edge * 21.) * exp(-edge * edge * 16.) * exp(-age * 1.5) * r.w * smoothstep(0., .12, l);
        }
        vec3 N = normalize(vec3(-lean.x, 1., -lean.y));
        float facing = clamp(dot(N, V), .015, 1.);
        // ---- light ----
        vec4 land = landRough(p, 1.); float sun = land.z * standing(vWorld); vec3 sunlight = sunUnder(p, uSunLight), sky = uSkyLight * land.w * skyUnder(p);
        vec3 body = uBody * (sunlight * sun * max(uSunDirection.y, .1) * .95 + sky * 3.1);
        vec3 R = reflect(-V, N); R.y = abs(R.y); float clear = clearTo(vWorld, away); vec3 veil = shown(hazeLight(-V) * uAir), mirror; { vec4 storm = stormOver(vWorld, R, 9000.); mirror = shown(skyAt(R) * storm.w + storm.rgb); }
        float F = .02 + .98 * pow(1. - facing, 5.) / (1. + 1.2 * rough + 6. * dot(lean, lean));
        float glow = 0., through; vec3 below;
      #ifndef PLAIN
        vec2 uv = gl_FragCoord.xy / uScreenSize.xy; float here = farOf(gl_FragCoord.z);
        float behind = seenAt(uv) - here, slope = away / max(here, 1e-3);
        // Its bed, bent by the waves. Whatever stands before the water is not drawn into it.
        vec2 bent = uv + (viewMatrix * vec4(lean.x, 0., lean.y, 0.)).xy * min(behind, 1.2) * .30 / max(here, 1.);
        float deeper = seenAt(bent) - here; if (deeper < .02) { bent = uv; deeper = behind; }
        float path = max(deeper, 0.) * slope; vec3 gone = exp(-uSwallow * path);
        below = bright(textureLod(uScreen, bent, 0.).rgb);
        // Sun through the waves draws a net on the bed.
        float bed = path * V.y; vec4 net = carried(p + V.xz * path * .8, 1.9, phase * .8);
        below *= 1. + sun * smoothstep(.02, .12, bed) * exp(-bed * 2.2) * (pow(1. - min(abs(net.z), 1.), 5.) * 1.5 - .22) * (1. - smoothstep(8., 30., away));
        below = below * gone + mix(veil, shown(body), clear) * (1. - gone);
        float shore = smoothstep(.0, .035, behind * slope * max(V.y, .06)); through = max(gone.y, 0.);
        if (uScreenSize.z < .5) { below = shown(body); shore = 1.; }
        // ---- the mirror: along the ray through what has been drawn ----
        if (uScreenSize.z > .5) {
          // In even steps across the picture, closer together at the start; what a step has passed through is then found by halving.
          float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), hit = 0., last = 0., reach = min(90., 12. + 2.2 * away);
          vec4 from = uSee * vec4(vWorld + R * (.02 + .002 * away), 1.), to = uSee * vec4(vWorld + R * reach, 1.); if (to.w < .2) to = mix(from, to, (from.w - .2) / (from.w - to.w));
          vec3 q0 = vec3(from.xy / from.w * .5 + .5, 1. / from.w), q1 = vec3(to.xy / to.w * .5 + .5, 1. / to.w); vec2 q = uv; float before = from.w;
          vec2 span = q1.xy - q0.xy; float leave = min(span.x > 0. ? (1.02 - q0.x) / span.x : (q0.x + .02) / max(-span.x, 1e-5), span.y > 0. ? (1. - q0.y) / span.y : q0.y / max(-span.y, 1e-5)); leave = clamp(leave, 0., 1.);
          for (int i = 0; i < STEPS; i++) {
            float f = (float(i) + .35 + .65 * grain) / float(STEPS); f = f * mix(f, 1., .35) * leave; vec3 at = mix(q0, q1, f); float w = 1. / at.z, seen = seenAt(at.xy), gap = w - seen;
            if (gap > 0. && gap < abs(w - before) * 1.6 + .25 + .012 * w) {
              float lo = last, hi = f; for (int k = 0; k < 5; k++) { float m = (lo + hi) * .5; at = mix(q0, q1, m); if (1. / at.z > seenAt(at.xy)) hi = m; else lo = m; }
              q = mix(q0, q1, hi).xy; hit = 1.; break;
            }
            last = f; before = w;
          }
          // Cliffs far behind: seen as if they stood endlessly far off, then once more from where they really are.
          if (hit <= 0.) {
            vec4 far = uSee * vec4(vWorld + R * 2000., 1.); vec2 f = far.xy / far.w * .5 + .5; float stands = far.w > 1. ? seenAt(f) : 1e5;
            far = uSee * vec4(vWorld + R * stands, 1.); f = far.xy / far.w * .5 + .5; stands = seenAt(f);
            if (stands > reach * .7 && stands < uNearFar.y * .9) {
              vec2 rim = smoothstep(vec2(0.), vec2(.03, .04), f) * smoothstep(vec2(0.), vec2(.03, .09), 1. - f);
              vec4 storm = stormOver(vWorld, R, stands);
              mirror = mix(mirror, bright(textureLod(uScreen, f, 0.).rgb) * storm.w + shown(storm.rgb), rim.x * rim.y);
            }
          }
          if (hit > 0.) {
            vec4 found = textureLod(uScreen, clamp(q, vec2(.002), vec2(.998)), 0.); vec2 rim = smoothstep(vec2(0.), vec2(.06, .04), q) * smoothstep(vec2(0.), vec2(.06, .09), 1. - q);
            float sure = rim.x * rim.y; mirror = mix(mirror, bright(found.rgb), sure); glow = (1. - found.a) * sure * .8;
          }
        }
      #else
        float deep = max(vState.x, 0.), path = deep / max(V.y, .12); vec3 gone = exp(-uSwallow * path * .8); below = shown(body); through = gone.y; float shore = smoothstep(0., .05, deep), behind = deep / max(V.y, .1);
      #endif
        // ---- foam: where it runs fast over stones, and a thin line along the shore ----
        vec4 froth = carried(p * mat2(.6, -.8, .8, .6), 1.02, phase * 1.53 + .7); float cells = little.w * .5 + large.w * .5 + froth.z * .5, edge = 1. - smoothstep(.0, .075 + .05 * large.z, max(behind, 0.) * max(V.y, .1) * (1. + 2. * still));
        float lace = (1. - abs(little.z)) * .42 + (1. - abs(froth.w)) * .38 + large.w * .16 + .12, rapid = smoothstep(.40, 1.25, rough + .55 * large.w + .22 * little.w);
        float foam = smoothstep(.92 - .34 * rapid, 1.40 - .36 * rapid, lace) * smoothstep(.0, .25, rapid) * .9; foam = mix(foam, .34 * smoothstep(.45, 1., rough), smoothstep(14., 45., away)) + edge * smoothstep(.1, .8, speed + rough) * smoothstep(.1, .6, cells + .35) * .5; foam = clamp(foam, 0., .85) * (1. - still);
        vec3 white = shown((sunlight * sun * .30 * max(uSunDirection.y, .15) * 1.6 + sky * .9) * (.44 + .30 * smoothstep(.5, 1.1, lace) + .10 * froth.z));
        // ---- sun on the waves ----
        vec3 H = normalize(V + uSunDirection); float nh = max(dot(N, H), 0.), wide = mix(.0022, .0009, still) + rough * .010 + .00002 * away, k = nh * nh * (wide - 1.) + 1.;
        float glint = wide / (3.1416 * k * k) * (.02 + .98 * pow(1. - clamp(dot(H, V), 0., 1.), 5.)) * .25 / max(facing, .12) * smoothstep(.35, .95, sun);
        vec3 spark = sunlight * min(glint * max(uSunDirection.y, .1), .9) * (.06 + .94 * smoothstep(.50, .82, little.z * .5 + .5 + .22 * large.z + .10 * breeze.z));
        vec3 c = mix(below, mix(veil, mirror, clear), F); c = mix(c, mix(veil, white, clear), foam); vec3 hot = shown(spark * clear); c = 1. - (1. - min(c, 1.)) * (1. - min(hot, 1.));
        glow = max(glow * F, clamp(max(hot.r, hot.g) - .45, 0., 1.) * .55) * shore;
      #ifdef PLAIN
        gl_FragColor = vec4(c, clamp(1. - through * (1. - F) + foam + max(hot.r, 0.), 0., 1.) * shore);
      #else
        c = mix(bright(textureLod(uScreen, uv, 0.).rgb), c, uScreenSize.z > .5 ? shore : 1.);
        gl_FragColor = vec4(c, 1. - glow);
      #endif
        #include <colorspace_fragment>
        #include <dithering_fragment>
      }`,
  });
  if (quality) {
    material.blending = THREE.NoBlending;
  }
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'water';
  mesh.renderOrder = -10;
  mesh.receiveShadow = mesh.castShadow = false;
  mesh.frustumCulled = true;
  mesh.onBeforeRender = (renderer, scene, camera, _, worn) => {
    if (worn !== material) return;
    own.uSee.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (camera instanceof THREE.PerspectiveCamera) own.uNearFar.value.set(camera.near, camera.far);
    picture.grab();
    material.uniformsNeedUpdate = true;
  };
  return {
    mesh,
    water(out: Float32Array, n: number) {
      if (n !== MAP) throw new Error('The map of the pieces has another size');
      for (let k = 0; k < MAP * MAP; k++) {
        out[k * 4 + 2] = level_[k];
        out[k * 4 + 3] = gap[k];
      }
    },
    ring(x: number, z: number, now: number, strength: number) {
      rings[(next = (next + 1) % RINGS)].set(x, z, now, strength);
    },
    dispose() {
      geometry.dispose();
      material.dispose();
      own.uWaves.value.dispose();
    },
  };
}
