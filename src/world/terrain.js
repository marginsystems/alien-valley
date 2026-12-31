// The ground: a tree of square patches, fine near the eye and near the animal, coarse far away. Every patch slides
// into the next coarser shape before it is swapped, so nothing pops. The light and the look come per pixel from
// maps, not from the mesh, so they do not change with distance either.
import * as THREE from 'three';
import { HAZE, HEIGHT, LAND, NOISE, SKY } from './glsl.js';
import { layers, pixels, surface } from './load.js';
import { PRINTS } from './prints.js';

const SIDE = 32;                                    // cells along a patch
const LEVELS = 10;
const RANGE = Array.from({ length: LEVELS + 1 }, (_, l) => (l < 4 ? 9.5 : l < 5 ? 12 : 15) * 2 ** l);
const NEAR_FOCUS = 4;                               // metres the ring around the animal is smaller than the eye's

export async function loadLand(at, ground, anisotropy) {
  const [near, far, cover, colour, relief] = await Promise.all(
    ['light_near.webp', 'light_far.webp', 'cover.webp', 'ground_colour.avif', 'ground_relief.avif'].map(n => pixels(at + n)));
  const [A, B, C, D] = ground.grids;

  // Normal x and z with a little noise so eight bits do not band, then sun, then open sky.
  function land(g, light, row, out, o) {
    const { n, data, cell } = g, k = 1 / (2 * cell), size = n * n, sun = row * size, open = (row + 1) * size;
    let seed = 1;
    for (let j = 0, i = 0; j < n; j++) {
      const up = j > 0 ? n : 0, down = j < n - 1 ? n : 0;
      for (let c = 0; c < n; c++, i++) {
        const gx = (data[i + (c < n - 1 ? 1 : 0)] - data[i - (c > 0 ? 1 : 0)]) * k, gz = (data[i + down] - data[i - up]) * k;
        const l = 127 / Math.sqrt(gx * gx + gz * gz + 1);
        seed = (seed * 1664525 + 1013904223) | 0;
        const a = (seed >>> 8 & 255) / 256, b = (seed >>> 16 & 255) / 256;
        out[o++] = 128 - gx * l + a; out[o++] = 128 - gz * l + b;
        out[o++] = light.data[(sun + i) * 4]; out[o++] = light.data[(open + i) * 4];
      }
    }
  }
  const nearMap = new Uint8Array(A.n * A.n * 4), farMap = new Uint8Array(B.n * B.n * 4 * 3);
  land(A, near, 0, nearMap, 0);
  [B, C, D].forEach((g, i) => land(g, far, i * 2, farMap, i * B.n * B.n * 4));

  const heightFar = new Float32Array(B.n * B.n * 3);
  [B, C, D].forEach((g, i) => heightFar.set(g.data, i * B.n * B.n));
  const height = (t) => { t.format = THREE.RedFormat; t.type = THREE.FloatType; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
  return {
    uHeightNear: { value: height(new THREE.DataTexture(A.data, A.n, A.n, THREE.RedFormat, THREE.FloatType)) },
    uHeightFar: { value: height(new THREE.DataArrayTexture(heightFar, B.n, B.n, 3)) },
    uLandNear: { value: surface(new THREE.DataTexture(nearMap, A.n, A.n), { anisotropy: Math.min(8, anisotropy) }) },
    uLandFar: { value: surface(new THREE.DataArrayTexture(farMap, B.n, B.n, 3), { anisotropy: Math.min(8, anisotropy) }) },
    uCover: { value: layers(cover, { anisotropy: 4 }) },
    uGroundColour: { value: layers(colour, { srgb: true, repeat: true, anisotropy }) },
    uGroundRelief: { value: layers(relief, { repeat: true, anisotropy }) },
  };
}

// Colours of the tilted layers, light and dark by turns: rust, bone, iron, ochre, a grey green.
export function strata() {
  const S = 512, data = new Uint8Array(S * 4);
  const tones = [[150, 84, 54], [203, 178, 148], [92, 66, 56], [176, 124, 80], [142, 138, 114], [128, 70, 48], [214, 194, 166], [160, 104, 68], [110, 100, 86], [186, 142, 100]];
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const bands = [];
  for (let at = 0, last = -1; at < S;) {
    let t; do t = Math.floor(random() * tones.length); while (t === last);
    const w = 5 + Math.floor(random() ** 2 * 42);
    bands.push([at, Math.min(S, at + w), tones[t], .86 + random() * .28]); at += w; last = t;
  }
  for (const [a, b, c, k] of bands) for (let i = a; i < b; i++) {
    const f = .93 + .14 * random();
    for (let n = 0; n < 3; n++) data[i * 4 + n] = Math.min(255, c[n] * k * f);
    data[i * 4 + 3] = 255;
  }
  const t = surface(new THREE.DataTexture(data, S, 1), { srgb: true });
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

// What the ground is made of at a point. Fills albedo, normal, roughness.
export const SOIL = /* glsl */`
uniform highp sampler2DArray uGroundColour;
uniform highp sampler2DArray uGroundRelief;
uniform sampler2D uStrata;
uniform vec2 uDip;

struct Soil { vec3 colour; vec2 slope; float high; };

// One scan without a visible tile: two shifted copies, swapped by a slow noise, the higher grain winning.
Soil scan(vec2 p, vec2 dx, vec2 dy, float size, float turn, float layer, float swap) {
  float c = cos(turn), s = sin(turn);
  mat2 r = mat2(c, s, -s, c);
  vec2 uv = r * p / size, ux = r * dx / size, uy = r * dy / size;
  float k = swap * 7., i = floor(k), f = k - i;
  vec2 a = uv + sin(vec2(3., 7.) * i) * vec2(1.7, 2.3), b = uv + sin(vec2(3., 7.) * (i + 1.)) * vec2(1.7, 2.3);
  vec4 ca = textureGrad(uGroundColour, vec3(a, layer), ux, uy), cb = textureGrad(uGroundColour, vec3(b, layer), ux, uy);
  vec3 ra = textureGrad(uGroundRelief, vec3(a, layer), ux, uy).rgb, rb = textureGrad(uGroundRelief, vec3(b, layer), ux, uy).rgb;
  float w = smoothstep(.2, .8, f + (rb.z - ra.z) * .5);
  vec3 t = mix(ra, rb, w);
  // The normal's x runs with u, its y against v.
  vec2 g = (t.xy * 2. - 1.) * vec2(1., -1.);
  return Soil(mix(ca.rgb, cb.rgb, w), g * r, t.z);
}
vec3 layersOfRock(float q) { return texture(uStrata, vec2(q, .5)).rgb; }
`;

export function createTerrain(ground, uniforms) {
  // One patch, drawn many times.
  const n = SIDE + 1, corner = new Uint8Array(n * n * 4), index = new Uint16Array(SIDE * SIDE * 6);
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 4) { corner[o] = i; corner[o + 1] = j; }
  for (let j = 0, o = 0; j < SIDE; j++) for (let i = 0; i < SIDE; i++) {
    const a = j * n + i;                            // split from (1,0) to (0,1), as ground.js reads it
    index.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], o); o += 6;
  }
  const most = 1600, nodes = new Float32Array(most * 4);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(corner, 4));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  const node = new THREE.InstancedBufferAttribute(nodes, 4).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('node', node);

  const own = {
    uEye: { value: new THREE.Vector3() }, uFocus: { value: new THREE.Vector3() },
    uRanges: { value: RANGE }, uStrata: { value: strata() }, uDip: { value: new THREE.Vector2(...ground.dip) },
  };
  const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, dithering: true });
  material.name = 'valley ground';
  material.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, uniforms, own);
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', /* glsl */`#include <common>
        ${HEIGHT}
        attribute vec4 node;                         // x, z, cell, level
        uniform vec3 uEye, uFocus;                   // x, z, height above ground
        uniform float uRanges[${LEVELS + 1}];
        varying vec3 vWorld;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <begin_vertex>', /* glsl */`
        vec2 at = node.xy + position.xy * node.z;
        float away = min(length(vec3(at - uEye.xy, uEye.z)), length(vec3(at - uFocus.xy, 0.)) + ${NEAR_FOCUS.toFixed(1)});
        float range = uRanges[int(node.w)];
        float slide = clamp((away / range - .72) / .23, 0., 1.);
        at -= mod(position.xy, 2.) * node.z * slide;
        vec3 transformed = vec3(at.x, landHeight(at), at.y);
        vWorld = transformed;`);
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWorld;\n${NOISE}${SKY}${HAZE}${LAND}${SOIL}${PRINTS}\nfloat landSun; float landOpen;`)
      .replace('#include <map_fragment>', /* glsl */`
        vec2 p = vWorld.xz, px = dFdx(p), py = dFdy(p);
        float wide = max(length(px), length(py));
        Land land = landAt(p, px, py);
        float swap = noise1(p * .31) * .7 + noise1(p * 1.3 + 9.) * .3;
        // Soil: gravel on open ground, fine sand where it has gathered.
        Soil gravel = scan(p, px, py, 2.48, .4, 0., swap);
        Soil sand = scan(p, px, py, 2.9, 1.9, 1., 1. - swap);
        float sandy = smoothstep(.25, .75, land.cover.r + (sand.high - gravel.high) * .35 + (noise1(p * 2.7) - .5) * .3);
        Soil soil = Soil(mix(gravel.colour, sand.colour, sandy), mix(gravel.slope * 1.15, sand.slope, sandy), mix(gravel.high, sand.high, sandy));

        // The same scans at the size of a slope: they keep far ground from going flat.
        float mid = scan(p, px, py, 31., .9, 0., noise1(p * .021)).high - .5, big = scan(p, px, py, 270., 2.2, 1., noise1(p * .003)).high - .5;
        float farther = smoothstep(.01, .12, wide);
        soil.colour *= 1. + mid * mix(.25, .5, farther) + big * .45;

        vec3 offset = vec3(soil.slope.x, 0., soil.slope.y) * mix(.9, .55, sandy);

        // Bare rock: tilted layers, seen on every steep face.
        float bare = land.cover.g;
        vec3 n = land.normal;
        float tilt = vWorld.y + .30 * dot(p, uDip);
        float wobble = (noise1(p * .045) - .5) * 2.6 + (noise1(p * .4) - .5) * .35;
        vec3 bands = mix(layersOfRock((tilt + wobble) / 9.5), layersOfRock((tilt + wobble * 6.) / 88.), smoothstep(40., 260., length(vWorld - cameraPosition)) * .75 + .1);
        if (bare > .01) {
          vec3 w = pow(abs(n), vec3(3.)); w /= w.x + w.y + w.z;
          float size = mix(1.83, 14., smoothstep(.02, .16, wide));
          float lx = dFdx(tilt), ly = dFdy(tilt);
          Soil a = scan(vec2(p.y, -tilt), vec2(px.y, -lx), vec2(py.y, -ly), size, 0., 2., noise1(p * .3));
          Soil b = scan(vec2(p.x, -tilt), vec2(px.x, -lx), vec2(py.x, -ly), size, 0., 2., noise1(p * .3 + 5.));
          Soil c = scan(p, px, py, 3.7, .8, 0., swap);
          vec3 rock = a.colour * w.x + b.colour * w.z + c.colour * w.y;
          float light = dot(rock, vec3(.35, .5, .15)) / .105;
          vec3 stone = bands * mix(vec3(light), rock / vec3(.20, .084, .031), .3);
          float high = a.high * w.x + b.high * w.z + c.high * w.y;
          float edge = smoothstep(.28, .62, bare + (high - soil.high) * .3);
          vec3 lean = vec3(b.slope.x * w.z, -(a.slope.y * w.x + b.slope.y * w.z), a.slope.x * w.x) + vec3(c.slope.x, 0., c.slope.y) * w.y;
          soil.colour = mix(soil.colour, stone, edge);
          offset = mix(offset, lean, edge);
          soil.high = mix(soil.high, high, edge);
          bare = edge;
        }
        // Pale dried crust in flat hollows, dust of the layers' colour everywhere else.
        soil.colour = mix(soil.colour, soil.colour * vec3(1.18, 1.32, 1.55) + .035, smoothstep(.25, .8, land.cover.b + (soil.high - .5) * .4) * (1. - bare) * .8);
        soil.colour = mix(soil.colour, soil.colour * bands / .30, .22 * (1. - bare));

        vec4 print = printsAt(p, vWorld);
        float keep = 1. - bare * .8;
        n = normalize(n + offset + vec3(print.x, 0., print.y) * keep);
        soil.colour *= 1. + print.z * keep;
        landSun = land.sun;
        landOpen = land.open * mix(1., .62 + .38 * smoothstep(.1, .6, soil.high), .8) * (1. - print.w * keep);
        // Grains stand in each other's shade when the sun is low.
        landSun *= mix(1., smoothstep(-.02, .22, dot(n, uSunDirection)), .55);
        diffuseColor.rgb = soil.colour;`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(n, 0.)).xyz);')
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', 'getDirectionalLightInfo( directionalLight, directLight );\n\t\tdirectLight.color *= landSun;'))
      .replace('#include <aomap_fragment>', /* glsl */`
        reflectedLight.indirectDiffuse *= landOpen;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * (1. - land.open) * .8;
        reflectedLight.indirectSpecular *= landOpen * landOpen * .6;`)
      .replace('#include <opaque_fragment>', 'outgoingLight = inHaze(outgoingLight, vWorld);\n#include <opaque_fragment>')
      .replace('uniform vec3 diffuse;', 'uniform vec3 diffuse;\nuniform vec3 uBounce;');
  };
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'ground';
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;

  // Lowest and highest ground of a patch, looked up once.
  const spans = new Map();
  function span(level, x, z, size) {
    const key = `${level},${x},${z}`;
    let s = spans.get(key);
    if (!s) {
      let lo = 1e9, hi = -1e9;
      for (let j = 0; j <= 10; j++) for (let i = 0; i <= 10; i++) { const h = ground.base(x + i * size / 10, z + j * size / 10); if (h < lo) lo = h; if (h > hi) hi = h; }
      const slack = (hi - lo) * .3 + .3;
      if (spans.size > 20000) spans.clear();
      spans.set(key, s = [lo - slack, hi + slack]);
    }
    return s;
  }

  const frustum = new THREE.Frustum(), matrix = new THREE.Matrix4(), box = new THREE.Box3();
  let count = 0;
  function gap(x, z, size, px, pz) {
    const dx = Math.max(x - px, 0, px - x - size), dz = Math.max(z - pz, 0, pz - z - size);
    return dx * dx + dz * dz;
  }
  function pick(level, x, z) {
    const cell = .0625 * 2 ** level, size = cell * SIDE, eye = own.uEye.value, focus = own.uFocus.value;
    const [lo, hi] = span(level, x, z, size);
    box.min.set(x, lo, z); box.max.set(x + size, hi, z + size);
    if (!frustum.intersectsBox(box)) return;
    if (level > 0) {
      const away = Math.min(Math.sqrt(gap(x, z, size, eye.x, eye.y) + eye.z * eye.z), Math.sqrt(gap(x, z, size, focus.x, focus.y)) + NEAR_FOCUS);
      if (away < RANGE[level - 1]) {
        const h = size / 2;
        pick(level - 1, x, z); pick(level - 1, x + h, z); pick(level - 1, x, z + h); pick(level - 1, x + h, z + h);
        return;
      }
    }
    if (count < most) { nodes[count * 4] = x; nodes[count * 4 + 1] = z; nodes[count * 4 + 2] = cell; nodes[count * 4 + 3] = level; count++; }
  }

  return {
    mesh, material, own,
    update(camera, focus) {
      camera.updateMatrixWorld();
      const e = camera.matrixWorld.elements;
      own.uEye.value.set(e[12], e[14], Math.max(0, e[13] - ground.base(e[12], e[14])));
      own.uFocus.value.set(focus.x, focus.z, 0);
      frustum.setFromProjectionMatrix(matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
      count = 0;
      const top = .0625 * 2 ** LEVELS * SIDE;
      for (let z = -4096; z < 4096; z += top) for (let x = -4096; x < 4096; x += top) pick(LEVELS, x, z);
      geometry.instanceCount = count;
      node.clearUpdateRanges(); node.addUpdateRange(0, count * 4); node.needsUpdate = true;
    },
    dispose() { geometry.dispose(); material.dispose(); own.uStrata.value.dispose(); },
  };
}

// What the hills and ledges keep in the shade reaches the animals through this: the land a hand lower than it is,
// drawn into the shadow map only. Lying below the ground, it never puts a shadow on the ground itself.
export function createShade(ground) {
  const S = 256, cell = .5, n = S + 1, position = new Float32Array(n * n * 3), index = new Uint32Array(S * S * 6);
  for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 3) {
    const x = (i - S / 2) * cell, z = (j - S / 2) * cell;
    let h = 1e9;
    for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) h = Math.min(h, ground.base(x + a * cell * .5, z + b * cell * .5));
    position[o] = x; position[o + 1] = h - .07; position[o + 2] = z;
  }
  for (let j = 0, o = 0; j < S; j++) for (let i = 0; i < S; i++) { const a = j * n + i; index.set([a, a + n, a + 1, a + 1, a + n, a + n + 1], o); o += 6; }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  geometry.setDrawRange(0, 0);
  const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }));
  mesh.name = 'shade of the land';
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.onBeforeShadow = () => geometry.setDrawRange(0, Infinity);
  mesh.onAfterShadow = () => geometry.setDrawRange(0, 0);
  return mesh;
}
