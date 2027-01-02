import * as THREE from 'three';
import { CONTACT } from './contact.ts';
import { HAZE, NOISE, SKY, WET } from './glsl.ts';
import { bytes, json, layers, pixels } from './load.ts';
import { withSun, type SunWindows } from './sun.ts';
import type { Ground, Look, Point, Rgb, Uniforms, WorldUniforms } from './types.ts';
import { UNDER } from './weather.ts';
import { STAND } from './stand.ts';

export interface RockLevel {
  vertices: number;
  indices: number;
  error: number;
  position: number;
  normal: number;
  uv: number;
  index: number;
}

export interface Rock {
  name: string;
  scan: string;
  layer: number;
  scale: number;
  size: Rgb;
  lods: RockLevel[];
}

export interface RocksInfo {
  scans: string[];
  rocks: Rock[];
}

interface Heap {
  from: number;
  to: number;
  r: number;
  lo: Rgb;
  hi: Rgb;
}

interface RockList {
  mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>;
  geometry: THREE.InstancedBufferGeometry;
  id: THREE.InstancedBufferAttribute;
  count: number;
}

export interface Rocks {
  group: THREE.Group;
  count: number;
  meta: RocksInfo;
  geo: ArrayBuffer;
  stones: Uint8Array;
  materialWith(code: string, place: string, tint: string, more?: Uniforms, soiled?: string): THREE.MeshStandardMaterial;
  shade(sun: Uint8Array): void;
  update(
    renderer: THREE.WebGLRenderer,
    camera: THREE.Camera,
    focus: Point,
    radius: number,
    sun: Point,
    windows: Pick<SunWindows, 'seen' | 'right' | 'up' | 'apart'>,
  ): void;
  dispose(): void;
}

const VERTEX = `
uniform highp sampler2D uPlaced;
attribute float id;
vec3 spin(vec4 q, vec3 v) { vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
vec4 placed(int k) { int i = int(id); return texelFetch(uPlaced, ivec2((i % 256) * 3 + k, i / 256), 0); }
`;
const LIT = `
uniform highp sampler2DArray uLandFar;
uniform vec3 uSunDirection;
vec4 litBy(vec4 stone, vec4 place) {
  if (stone.y >= 0.) return stone;
  vec4 foot = textureLod(uLandFar, vec3(place.xz / 512. + .5, 0.), 0.);
  float top = textureLod(uLandFar, vec3((place.xz - uSunDirection.xz / uSunDirection.y * place.w * .8) / 512. + .5, 0.), 0.).b;
  return vec4(stone.x, foot.b, top, foot.a);
}
`;

const SMALL = 0.8;
const FADE = 0.82;

export async function loadRocks(
  at: string,
  uniforms: WorldUniforms,
  look: Pick<Look, 'fine' | 'error' | 'texture' | 'defines'>,
  ground: Ground,
  tight: THREE.Camera,
): Promise<Rocks> {
  const anisotropy = look.fine,
    wrong = look.error;
  const [meta, geo, file, colour, relief] = await Promise.all([
    json<RocksInfo>(`${at}rocks.json`),
    bytes(`${at}rocks.bin`),
    bytes(`${at}placed.bin`),
    pixels(`${at}rocks_colour.webp`, look.texture).then((p) => layers(p, { srgb: true, anisotropy })),
    pixels(`${at}rocks_relief.avif`, look.texture).then((p) => layers(p, { anisotropy })),
  ]);
  const more = ground.stones,
    view = new DataView(file),
    own_ = file.byteLength / 32,
    count = own_ + more.count;
  const rows = Math.ceil(count / 256),
    table = new Float32Array(256 * 3 * rows * 4);
  const X = new Float32Array(count),
    Y = new Float32Array(count),
    Z = new Float32Array(count),
    R = new Float32Array(count),
    S = new Float32Array(count),
    K = new Uint8Array(count),
    stones = new Uint8Array(own_ * 2);
  for (let i = 0; i < own_; i++) {
    const o = i * 32,
      t = (Math.floor(i / 256) * 768 + (i % 256) * 3) * 4,
      f = (k: number) => view.getFloat32(o + k * 4, true);
    X[i] = f(0);
    Y[i] = f(1);
    Z[i] = f(2);
    K[i] = view.getUint8(o + 24);
    R[i] = view.getFloat32(o + 28, true);
    const rock = meta.rocks[K[i]];
    S[i] = f(3);
    table.set([X[i], Y[i], Z[i], S[i] * rock.scale], t);
    for (let k = 0; k < 4; k++) table[t + 4 + k] = view.getInt16(o + 16 + k * 2, true) / 32767;
    stones[i * 2] = view.getUint8(o + 25);
    stones[i * 2 + 1] = view.getUint8(o + 26);
    table.set(
      [rock.layer, view.getUint8(o + 25) / 255, view.getUint8(o + 26) / 255, view.getUint8(o + 27) / 255],
      t + 8,
    );
  }
  for (let k = 0, i = own_, turn = [0, 0, 0, 1]; k < more.count; k++, i++) {
    const t = (Math.floor(i / 256) * 768 + (i % 256) * 3) * 4,
      rock = meta.rocks[(K[i] = more.K[k])];
    X[i] = more.X[k];
    Y[i] = more.Y[k];
    Z[i] = more.Z[k];
    S[i] = more.S[k] / rock.scale;
    R[i] = more.S[k] * 1.25;
    table.set([X[i], Y[i], Z[i], more.S[k]], t);
    table.set(more.turn(k, turn), t + 4);
    table.set([rock.layer, -1, -1, 1], t + 8);
  }
  const square = (i: number) => (Math.floor(Z[i] / 16) + 32) * 64 + Math.floor(X[i] / 16) + 32,
    kind = (i: number) => (R[i] < 0.1 ? 0 : R[i] < 0.4 ? 1 : 2),
    key = new Uint32Array(count);
  for (let i = 0; i < count; i++) key[i] = square(i) * 3 + kind(i);
  const order = new Uint32Array(count),
    begins = new Uint32Array(64 * 64 * 3 + 1),
    groups: Heap[] = [];
  for (let i = 0; i < count; i++) begins[key[i] + 1]++;
  for (let k = 0; k < begins.length - 1; k++) begins[k + 1] += begins[k];
  for (let i = 0, next = begins.slice(); i < count; i++) order[next[key[i]]++] = i;
  for (let k = 0; k < begins.length - 1; k++)
    if (begins[k + 1] > begins[k]) {
      const g: Heap = { from: begins[k], to: begins[k + 1], r: 0, lo: [1e9, 1e9, 1e9], hi: [-1e9, -1e9, -1e9] };
      for (let q = g.from; q < g.to; q++) {
        const i = order[q];
        g.r = Math.max(g.r, R[i]);
        [X[i], Y[i], Z[i]].forEach((v, a) => {
          g.lo[a] = Math.min(g.lo[a], v - R[i]);
          g.hi[a] = Math.max(g.hi[a], v + R[i]);
        });
      }
      groups.push(g);
    }
  const placed = new THREE.DataTexture(table, 768, rows, THREE.RGBAFormat, THREE.FloatType);
  placed.needsUpdate = true;
  const own = {
    uPlaced: { value: placed },
    uRockColour: { value: colour },
    uRockRelief: { value: relief },
  };

  function materialWith(code: string, place: string, tint: string, more: Uniforms = {}, soiled = '0.') {
    const material = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, dithering: true });
    material.name = 'valley rocks';
    material.defines = { ...material.defines, ...look.defines };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, own, more);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\n${code}\nattribute vec2 at; varying vec2 vAt; varying vec3 vWorld; varying vec4 vStone; varying float vUp; varying vec3 vFace; varying float vTint; varying float vPart;`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          `${place} vec3 objectNormal = spin(turn, normal); vFace = objectNormal;`,
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 local = spin(turn, position * place.w);
        vec3 transformed = place.xyz + local; vWorld = transformed; vAt = at;
        vUp = local.y / place.w; vTint = ${tint};`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\n${NOISE}${SKY}${HAZE}${CONTACT}${UNDER}${WET}${STAND}
        uniform highp sampler2DArray uRockColour, uRockRelief; uniform vec3 uBounce, uSoil;
        varying vec2 vAt; varying vec3 vWorld; varying vec4 vStone; varying float vUp; varying vec3 vFace; varying float vTint; varying float vPart;
        float landSun; float landOpen; float landWet;`,
        )
        .replace(
          '#include <map_fragment>',
          `
        // Between two levels of detail both are drawn, each pixel by one of them: under .5 the finer, over it the coarser.
        if (vPart > .005) {
          float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))), t = (vPart < .5 ? vPart - .01 : vPart - .51) / .48;
          if ((vPart < .5) != (grain < t)) discard;
        }
        vec3 at = vec3(vAt, vStone.x);
        vec3 stone = texture(uRockColour, at).rgb;
        vec3 relief = texture(uRockRelief, at).rgb;
        vec3 n = normalize(vFace);
        // Tangent frame from the picture's own directions on the surface.
        vec3 wx = dFdx(vWorld), wy = dFdy(vWorld); vec2 ux = dFdx(vAt), uy = dFdy(vAt);
        vec3 a = cross(wy, n), b = cross(n, wx);
        vec3 t = a * ux.x + b * uy.x, u = a * ux.y + b * uy.y;
        float s = inversesqrt(max(max(dot(t, t), dot(u, u)), 1e-20));
        vec3 bump = relief * 2. - 1.; bump.z = sqrt(max(0., 1. - dot(bump.xy, bump.xy)));
        n = normalize(t * s * bump.x - u * s * bump.y + n * bump.z);
        // Every rock its own shade: paler, darker, more rust or more grey.
        float light = dot(stone, vec3(.3, .55, .15));
        stone = mix(stone, vec3(light) * vec3(1.18, .98, .80), .30 + .35 * fract(vTint * 7.3));
        stone *= mix(.72, 1.22, fract(vTint * 3.7));
        // Soil lies on what faces up, and climbs a little at the foot.
        // As brown as the ground looks from close by: the mean of the whole valley is redder and glowed in the shade.
        vec3 soil = mix(vec3(dot(uSoil, vec3(.3, .55, .15))) * vec3(1.16, .98, .80), uSoil, .42);
        float grit = noise1(vWorld.xz * 23. + vWorld.y * 17.) * .5 + noise1(vWorld.xz * 71.) * .5;
        float dusty = smoothstep(.55, .98, n.y + (grit - .5) * .5) * .5 + (1. - smoothstep(.05, .34, vUp + (grit - .5) * .16)) * .55;
        if (uDrift.x > 0.) { // sand the last storm left, higher behind the stone than before it
          float behind = smoothstep(-.7, .9, dot(n.xz, uDrift.zw)), much = noise1(vWorld.xz * 1.1 + uDrift.y) * .65 + noise1(vWorld.xz * 4.3 - uDrift.y) * .35;
          float line = uDrift.x * (.05 + .62 * behind) * smoothstep(.22, .8, much);
          dusty += (1. - smoothstep(line * .55, line + .04, vUp + (grit - .5) * .12)) * smoothstep(0., .08, line) * .9;
        }
        stone = mix(stone, soil * (.75 + .5 * grit), clamp(dusty, 0., .8 + .16 * uDrift.x));
        stone = mix(stone, soil * (.6 + .9 * fract(vTint * 5.1)) * mix(vec3(1.), vec3(1.25, .92, .8), fract(vTint * 9.7)), ${soiled});
        landSun = mix(vStone.y, vStone.z, smoothstep(.1, .6, vUp)) * standing(vWorld);
        landOpen = vStone.w * mix(.42, 1., smoothstep(.02, .5, vUp)) * mix(.6, 1., n.y * .5 + .5);
        landOpen *= 1. - hidden(vWorld);
        // Wet up to where the water splashes: dark and shining.
        landWet = soaked(vWorld, grit); stone *= mix(1., .46, landWet);
        diffuseColor.rgb = stone;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = mix(clamp(relief.b * 1.05, .45, 1.), .27, landWet);',
        )
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(n, 0.)).xyz);')
        .replace(
          '#include <lights_fragment_begin>',
          withSun('directLight.color = sunUnder( vWorld.xz, directLight.color ) * landSun;'),
        )
        .replace(
          '#include <aomap_fragment>',
          `
        landOpen *= skyUnder(vWorld.xz);
        reflectedLight.indirectDiffuse *= landOpen;
        reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * (1. - landOpen) * .35 * mix(.45, 1., landSun);
        reflectedLight.indirectSpecular *= landOpen; reflectedLight.directSpecular *= 1. - .5 * landWet;`,
        )
        .replace(
          '#include <opaque_fragment>',
          'outgoingLight = inHaze(outgoingLight + (.3 + diffuseColor.rgb) * rimLight(n, vWorld, directLight.color), vWorld);\n#include <opaque_fragment>',
        );
    };
    material.customProgramCacheKey = () => code + place;
    return material;
  }
  const material = materialWith(
    VERTEX + LIT,
    'vec4 place = placed(0), turn = placed(1); vStone = litBy(placed(2), place); vPart = fract(id);',
    'fract(floor(id) * .61803)',
  );
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (shader) => {
    shader.uniforms.uPlaced = own.uPlaced;
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX}`)
      .replace(
        '#include <begin_vertex>',
        'vec4 place = placed(0); vec3 transformed = place.xyz + spin(placed(1), position * place.w);',
      );
  };

  const group = new THREE.Group();
  group.name = 'rocks';
  const total = new Uint32Array(meta.rocks.length);
  for (let i = 0; i < count; i++) total[K[i]]++;
  const castMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const lists: RockList[] = [],
    casts: RockList[] = [];
  meta.rocks.forEach((rock, k) => {
    rock.lods.forEach((l, level) => {
      const part = (T: new (file: ArrayBuffer, from: number, n: number) => THREE.TypedArray, n: number, o: number) =>
        new T(geo, o, n);
      const make = (base?: THREE.InstancedBufferGeometry): RockList => {
        const g = new THREE.InstancedBufferGeometry();
        if (base) {
          g.setAttribute('position', base.getAttribute('position'));
          g.setIndex(base.getIndex());
        } else {
          g.setAttribute('position', new THREE.BufferAttribute(part(Int16Array, l.vertices * 4, l.position), 4, true));
          g.setAttribute('normal', new THREE.BufferAttribute(part(Int8Array, l.vertices * 4, l.normal), 4, true));
          g.setAttribute('at', new THREE.BufferAttribute(part(Uint16Array, l.vertices * 2, l.uv), 2, true));
          g.setIndex(new THREE.BufferAttribute(part(Uint16Array, l.indices, l.index), 1));
        }
        const id = new THREE.InstancedBufferAttribute(new Float32Array(total[k]), 1).setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('id', id);
        g.instanceCount = 0;
        const mesh = new THREE.Mesh(g, base ? castMaterial : material);
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        group.add(mesh);
        return { mesh, geometry: g, id, count: 0 };
      };
      const list = make();
      list.mesh.receiveShadow = true;
      list.mesh.renderOrder = -1;
      lists.push(list);
      for (const near of [true, false]) {
        const cast = make(list.geometry);
        cast.mesh.layers.set(1);
        cast.mesh.castShadow = true;
        cast.mesh.customDepthMaterial = depth;
        cast.mesh.onBeforeShadow = (r, o, view, window) => {
          cast.geometry.instanceCount = (window === tight) === near ? cast.count : 0;
        };
        cast.mesh.onAfterShadow = () => {
          cast.geometry.instanceCount = 0;
        };
        casts[k * 8 + level + (near ? 0 : 4)] = cast;
      }
    });
  });

  const frustum = new THREE.Frustum(),
    matrix = new THREE.Matrix4(),
    size = new THREE.Vector2(),
    eye = new THREE.Vector3(),
    sides = new Float64Array(24),
    lastMatrix = new Float64Array(16),
    errors = meta.rocks.map((rock) => rock.lods.map((lod) => lod.error));
  let hasLast = false,
    lastW = 0,
    lastH = 0,
    lastP5 = 0,
    lastEx = 0,
    lastEy = 0,
    lastEz = 0,
    lastFx = 0,
    lastFz = 0,
    lastRadius = 0,
    lastSx = 0,
    lastSz = 0,
    lastCa = 0,
    lastCb = 0,
    lastCh = 0,
    lastWg = 0,
    lastRx = 0,
    lastRz = 0,
    lastUx = 0,
    lastUy = 0,
    lastUz = 0,
    lastApart: boolean | undefined;
  const flush = (list: RockList) => {
    list.id.clearUpdateRanges();
    if (list.count) {
      list.id.addUpdateRange(0, list.count);
      list.id.needsUpdate = true;
    }
    list.mesh.visible = list.count > 0;
  };
  return {
    group,
    count: own_,
    meta,
    geo,
    materialWith,
    stones,
    shade(sun) {
      hasLast = false;
      for (let i = 0; i < own_; i++) {
        const t = (Math.floor(i / 256) * 768 + (i % 256) * 3) * 4 + 9;
        table[t] = sun[i * 2] / 255;
        table[t + 1] = sun[i * 2 + 1] / 255;
      }
      placed.needsUpdate = true;
    },
    update(renderer, camera, focus, radius, sun, { seen: [close, wide], right, up, apart }) {
      renderer.getDrawingBufferSize(size);
      eye.setFromMatrixPosition(camera.matrixWorld);
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const m = matrix.elements,
        p5 = camera.projectionMatrix.elements[5];
      if (
        hasLast &&
        size.x === lastW &&
        size.y === lastH &&
        p5 === lastP5 &&
        eye.x === lastEx &&
        eye.y === lastEy &&
        eye.z === lastEz &&
        focus.x === lastFx &&
        focus.z === lastFz &&
        radius === lastRadius &&
        sun.x === lastSx &&
        sun.z === lastSz &&
        close.a === lastCa &&
        close.b === lastCb &&
        close.half === lastCh &&
        wide.grain === lastWg &&
        right.x === lastRx &&
        right.z === lastRz &&
        up.x === lastUx &&
        up.y === lastUy &&
        up.z === lastUz &&
        apart === lastApart
      ) {
        let same = true;
        for (let i = 0; i < 16; i++)
          if (m[i] !== lastMatrix[i]) {
            same = false;
            break;
          }
        if (same) return;
      }
      hasLast = true;
      lastW = size.x;
      lastH = size.y;
      lastP5 = p5;
      lastEx = eye.x;
      lastEy = eye.y;
      lastEz = eye.z;
      lastFx = focus.x;
      lastFz = focus.z;
      lastRadius = radius;
      lastSx = sun.x;
      lastSz = sun.z;
      lastCa = close.a;
      lastCb = close.b;
      lastCh = close.half;
      lastWg = wide.grain;
      lastRx = right.x;
      lastRz = right.z;
      lastUx = up.x;
      lastUy = up.y;
      lastUz = up.z;
      lastApart = apart;
      for (let i = 0; i < 16; i++) lastMatrix[i] = m[i];
      frustum.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth);
      const planes = frustum.planes;
      for (let p = 0; p < 6; p++) {
        const plane = planes[p],
          o = p * 4;
        sides[o] = plane.normal.x;
        sides[o + 1] = plane.normal.y;
        sides[o + 2] = plane.normal.z;
        sides[o + 3] = plane.constant;
      }
      const scale = size.y * 0.5 * p5;
      for (const l of lists) l.count = 0;
      for (const l of casts) l.count = 0;
      const reach = radius + 1,
        far = radius * 2.2 + 14,
        grain = apart ? wide.grain : 0;
      for (const { from, to, r: most, lo, hi } of groups) {
        const gx = Math.max(lo[0] - eye.x, 0, eye.x - hi[0]),
          gy = Math.max(lo[1] - eye.y, 0, eye.y - hi[1]),
          gz = Math.max(lo[2] - eye.z, 0, eye.z - hi[2]);
        let some = most * scale > SMALL * Math.sqrt(gx * gx + gy * gy + gz * gz),
          whole = true;
        for (let p = 0; some && p < 24; p += 4) {
          const a = sides[p],
            b = sides[p + 1],
            c = sides[p + 2],
            w = sides[p + 3];
          if (a * (a > 0 ? hi[0] : lo[0]) + b * (b > 0 ? hi[1] : lo[1]) + c * (c > 0 ? hi[2] : lo[2]) + w < 0)
            some = false;
          if (a * (a > 0 ? lo[0] : hi[0]) + b * (b > 0 ? lo[1] : hi[1]) + c * (c > 0 ? lo[2] : hi[2]) + w < 0)
            whole = false;
        }
        const bx = Math.max(lo[0] - focus.x, 0, focus.x - hi[0]),
          bz = Math.max(lo[2] - focus.z, 0, focus.z - hi[2]),
          casting = bx * bx + bz * bz < (far + reach + most) ** 2;
        if (some || casting)
          for (let n = from; n < to; n++) {
            const i = order[n],
              x = X[i],
              y = Y[i],
              z = Z[i],
              r = R[i],
              ex = x - eye.x,
              ey = y - eye.y,
              ez = z - eye.z,
              d = Math.max(0.05, Math.sqrt(ex * ex + ey * ey + ez * ez) - r),
              px = scale / d;
            let seen = some && r * px > SMALL;
            for (let p = 0; seen && !whole && p < 24; p += 4)
              if (sides[p] * x + sides[p + 1] * y + sides[p + 2] * z + sides[p + 3] < -r) seen = false;
            if (!seen && !casting) continue;
            const k = K[i],
              lods = errors[k];
            if (seen) {
              const e = S[i] * px;
              const level = lods[3] * e < wrong ? 3 : lods[2] * e < wrong ? 2 : lods[1] * e < wrong ? 1 : 0,
                l = lists[k * 4 + level];
              const t = level ? ((lods[level] * e) / wrong - FADE) / (1 - FADE) : 0;
              const s = (SMALL * 1.5 - r * px) / (SMALL * 0.5);
              if (s > 0) {
                l.id.array[l.count++] = i + 0.51 + 0.48 * s;
              } else if (t > 0) {
                const f = lists[k * 4 + level - 1];
                f.id.array[f.count++] = i + 0.01 + 0.48 * t;
              }
              if (s <= 0) l.id.array[l.count++] = t > 0 ? i + 0.51 + 0.48 * t : i;
            }
            if (!casting) continue;
            const ax = x - focus.x,
              az = z - focus.z,
              along = ax * sun.x + az * sun.z;
            if (along > -reach - r && along < far + r && Math.abs(ax * sun.z - az * sun.x) < reach + r) {
              const fine = lods[1] * S[i] * px < wrong * 1.7 ? 1 : 0,
                small = apart ? (wrong * 0.8) / px / S[i] : 0;
              if (
                !apart ||
                (Math.abs(x * right.x + z * right.z - close.a) < close.half + r &&
                  Math.abs(x * up.x + y * up.y + z * up.z - close.b) < close.half + r)
              ) {
                const l = casts[k * 8 + (lods[3] < small ? 3 : lods[2] < small ? 2 : fine)];
                l.id.array[l.count++] = i;
              }
              if (r > grain * 1.2) {
                const off = Math.max((grain * 0.6) / S[i], small),
                  l = casts[k * 8 + 4 + (lods[3] < off ? 3 : lods[2] < off ? 2 : lods[1] < off ? 1 : fine)];
                l.id.array[l.count++] = i;
              }
            }
          }
      }
      for (const l of lists) {
        l.geometry.instanceCount = l.count;
        flush(l);
      }
      for (const l of casts) flush(l);
    },
    dispose() {
      for (const l of [...lists, ...casts]) l.geometry.dispose();
      material.dispose();
      castMaterial.dispose();
      depth.dispose();
      for (const u of Object.values(own)) u.value.dispose();
    },
  };
}
