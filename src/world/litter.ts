import * as THREE from 'three';
import { HEIGHT, LAND_ROUGH } from './glsl.ts';
import type { Rocks } from './rocks.ts';
import type { Ground, WorldUniforms } from './types.ts';

const CELL = 0.5,
  EACH = 5;

const vertex = (REACH: number) => `
${HEIGHT}${LAND_ROUGH}
uniform vec3 uEyeAt;
attribute vec3 spot;
vec3 spin(vec4 q, vec3 v) { vec3 t = 2. * cross(q.xyz, v); return v + q.w * t + cross(q.xyz, t); }
vec4 random4(vec3 p) { vec4 q = fract(vec4(p.xyzx) * vec4(.1031, .1030, .0973, .1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
vec4 place, turn; vec3 cover;
void lay() {
  vec4 a = random4(spot + .5), b = random4(spot * 1.7 + 31.);
  vec2 at = (spot.xy + a.xy) * ${CELL.toFixed(2)};
  cover = coverRough(at, 0.);
  // Few on gathered sand, many on open gravel, in loose fields.
  float field = .5 + .5 * sin(at.x * .9 + sin(at.y * 1.3) * 2.) * sin(at.y * .8 + sin(at.x * .7) * 2.);
  float wanted = mix(1., .16, smoothstep(.2, .7, cover.r)) * (.25 + .75 * field) * (1. - .5 * cover.b);
  float size = .005 + .022 * pow(a.z, 2.3) + .022 * smoothstep(.965, 1., a.z);   // a few as large as an egg
  // The small ones go first, all are gone before their patch is left out.
  size *= step(a.w, wanted) * (1. - smoothstep(${REACH.toFixed(1)} * mix(.42, .74, a.z), (${REACH.toFixed(1)} - .4) * mix(.7, 1., a.z), distance(at, uEyeAt.xz))) * uEyeAt.y;
  float yaw = b.x * 6.2832, tip = (b.y - .5) * 1.5;
  turn = vec4(sin(tip * .5) * cos(b.z * 6.28), sin(yaw * .5) * cos(tip * .5), sin(tip * .5) * sin(b.z * 6.28), cos(yaw * .5) * cos(tip * .5));
  turn /= length(turn);
  place = vec4(at.x, landHeight(at) - size * .35, at.y, size);
}
`;

export interface Litter {
  group: THREE.Group;
  update(camera: THREE.Camera, ground: Ground, window: THREE.Camera): void;
  dispose(): void;
}

export function createLitter(
  rocks: Pick<Rocks, 'meta' | 'geo' | 'materialWith'>,
  uniforms: WorldUniforms,
  REACH: number,
): Litter {
  const VERTEX = vertex(REACH);
  const { meta, geo } = rocks,
    kinds = meta.rocks
      .map((r, k) => [r, k] as const)
      .filter(([r]) => r.scan.includes('stones'))
      .slice(0, EACH);
  const group = new THREE.Group();
  group.name = 'pebbles';
  const eyeAt = { value: new THREE.Vector3() };
  const material = rocks.materialWith(
    VERTEX,
    `lay(); vPart = 0.; vStone = vec4(${kinds[0][0].layer}., vec2(landRough(place.xz, 0.).b), 1.1);`,
    'fract(spot.x * .137 + spot.y * .311 + spot.z * .618)',
    { ...uniforms, uEyeAt: eyeAt },
    '.55',
  );
  const depth = new THREE.MeshDepthMaterial();
  depth.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms, { uEyeAt: eyeAt });
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', `#include <common>\n${VERTEX}`)
      .replace('#include <begin_vertex>', 'lay(); vec3 transformed = place.xyz + spin(turn, position * place.w);');
  };
  const most = Math.ceil(((2 * REACH) / CELL) ** 2);
  let tight: THREE.Camera | null = null;
  const lists = kinds.map(([rock], i) => {
    const l = rock.lods[2],
      g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Int16Array(geo, l.position, l.vertices * 4), 4, true));
    g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(geo, l.normal, l.vertices * 4), 4, true));
    g.setAttribute('at', new THREE.BufferAttribute(new Uint16Array(geo, l.uv, l.vertices * 2), 2, true));
    g.setIndex(new THREE.BufferAttribute(new Uint16Array(geo, l.index, l.indices), 1));
    const spot = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('spot', spot);
    g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.receiveShadow = true;
    mesh.castShadow = true;
    mesh.customDepthMaterial = depth;
    mesh.onBeforeShadow = (r, o, view, camera) => {
      g.instanceCount = camera === tight ? list.count : 0;
    };
    mesh.onAfterShadow = () => {
      g.instanceCount = list.count;
    };
    group.add(mesh);
    const list = { g, spot, mesh, seed: i + 1, count: 0 };
    return list;
  });
  const planes = new THREE.Frustum(),
    matrix = new THREE.Matrix4(),
    ball = new THREE.Sphere(new THREE.Vector3(), 0.42),
    lastMatrix = new Float64Array(16),
    reachSq = REACH * REACH;
  let hasLast = false,
    lastEx = 0,
    lastEy = 0,
    lastEz = 0,
    lastGround: Ground | null = null;
  return {
    group,
    update(camera, ground, window) {
      tight = window;
      const e = camera.matrixWorld.elements,
        x = e[12],
        y = e[13],
        z = e[14];
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const m = matrix.elements;
      if (hasLast && x === lastEx && y === lastEy && z === lastEz && ground === lastGround) {
        let same = true;
        for (let i = 0; i < 16; i++)
          if (m[i] !== lastMatrix[i]) {
            same = false;
            break;
          }
        if (same) return;
      }
      hasLast = true;
      lastEx = x;
      lastEy = y;
      lastEz = z;
      lastGround = ground;
      for (let i = 0; i < 16; i++) lastMatrix[i] = m[i];
      const above = y - ground.base(x, z),
        high = Math.min(1, Math.max(0, (REACH * 0.6 - above) / (REACH * 0.3)));
      eyeAt.value.set(x, high * high * (3 - 2 * high), z);
      let n = 0;
      if (above < REACH * 0.6) {
        planes.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth);
        const i0 = Math.floor((x - REACH) / CELL),
          i1 = Math.floor((x + REACH) / CELL),
          j0 = Math.floor((z - REACH) / CELL),
          j1 = Math.floor((z + REACH) / CELL);
        for (let j = j0; j <= j1; j++)
          for (let i = i0; i <= i1; i++) {
            const cx = (i + 0.5) * CELL,
              cz = (j + 0.5) * CELL,
              dx = cx - x,
              dz = cz - z;
            if (dx * dx + dz * dz > reachSq || Math.abs(cx) > 246 || Math.abs(cz) > 246 || n >= most) continue;
            ball.center.set(cx, ground.base(cx, cz), cz);
            if (!planes.intersectsSphere(ball)) continue;
            for (const l of lists) {
              const a = l.spot.array;
              a[n * 3] = i;
              a[n * 3 + 1] = j;
              a[n * 3 + 2] = l.seed;
            }
            n++;
          }
      }
      for (const l of lists) {
        l.g.instanceCount = l.count = n;
        l.mesh.visible = n > 0;
        l.spot.clearUpdateRanges();
        if (n) {
          l.spot.addUpdateRange(0, n * 3);
          l.spot.needsUpdate = true;
        }
      }
    },
    dispose() {
      for (const l of lists) l.g.dispose();
      material.dispose();
      depth.dispose();
    },
  };
}
