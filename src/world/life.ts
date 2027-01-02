import * as THREE from 'three';
import { HAZE, LAND_ROUGH, NOISE, SKY, WET } from './glsl.ts';
import { CONTACT } from './contact.ts';
import { withSun } from './sun.ts';
import { UNDER } from './weather.ts';
import { STAND } from './stand.ts';
import { KINDS } from './flora.ts';
import type { Growth, Kind, Look, Plant, Stand, Uniforms } from './types.ts';

interface LifeOptions {
  planted: Growth | null;
  uniforms: Uniforms;
  look: Look;
  stand: Stand;
  sun: THREE.IUniform<THREE.Color>;
  tight: THREE.Camera;
}
interface Cell {
  k: number;
  from: number;
  to: number;
  box: THREE.Box3;
  top: number;
}
interface Level {
  g: THREE.InstancedBufferGeometry;
  buffer: THREE.InstancedInterleavedBuffer;
  mesh: THREE.Mesh;
  count: number;
}
interface Grown {
  name: Kind;
  all: Float32Array;
  cells: Cell[];
  levels: Level[];
  reach: [number, number];
  size: number;
}

const WIDE = 11,
  CELL = 16;
const BIG = new Set<Kind>(['tree', 'pipes', 'crystals', 'fan']);
const ORDER = Object.keys(KINDS) as Kind[];
const FIELDS: [name: string, size: number, offset: number][] = [
  ['place', 4, 0],
  ['turn', 4, 4],
  ['rest', 3, 8],
];

const VERTEX = `
uniform vec3 uWind; uniform float uNow; uniform vec3 uEyeAt;
attribute vec4 place, turn; attribute vec3 rest;     // where and how large; way it faces, its number, how much it glows; lean and level
attribute vec4 tint, more;
uniform vec2 uReach;
vec3 faced(vec3 v) { return vec3(v.x * turn.x + v.z * turn.y, v.y, v.z * turn.x - v.x * turn.y); }
float grown() { return place.w * (1. - smoothstep(uReach.y * mix(.55, .85, turn.z), uReach.y * mix(.75, 1., turn.z), distance(place.xz, uEyeAt.xz))); }
vec3 grow(vec3 p) {
  vec3 q = faced(p) * grown(); q.xz += rest.xy * q.y * .9; q.y -= dot(rest.xy, q.xz) * .9;
  float bend = more.x * place.w, gale = length(uWind.xz), blow = 1. - exp(-gale * .16); vec2 way = uWind.xz / max(gale, .01);
  float when = uNow * mix(1.6, .55, clamp(place.w * .2, 0., 1.)) + turn.z * 40. - dot(place.xz, way) * .22, gust = .55 + .45 * sin(uNow * .31 - dot(place.xz, way) * .045);
  q.xz += bend * (way * (.12 * blow * 3. + (.05 + .16 * blow) * gust * sin(when)) + vec2(-way.y, way.x) * (.03 + .06 * blow) * sin(when * 1.73 + p.y * 3. + p.x * 5.));
  return place.xyz + q;
}
`;

interface Life {
  group: THREE.Group;
  readonly shown: [Kind, ...number[]][];
  turn(direction: THREE.Vector3): void;
  update(camera: THREE.Camera): void;
  dispose(): void;
}

export function createLife({ planted, uniforms, look, stand, sun, tight }: LifeOptions): Life {
  const quality = look.quality,
    group = new THREE.Group(),
    whole = { value: new THREE.Vector2(1e8, 1e9) },
    eyeAt = { value: new THREE.Vector3() },
    casts: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>[] = [];
  group.name = 'life';
  function dress(kind: Kind, reach: THREE.Vector2) {
    const material = new THREE.MeshStandardMaterial({
      roughness: 1,
      metalness: 0,
      dithering: true,
      side: THREE.DoubleSide,
      shadowSide: kind === 'crystals' ? THREE.BackSide : THREE.DoubleSide,
    });
    material.name = 'valley life';
    material.defines = { ...material.defines, ...look.defines };
    const own = { uEyeAt: eyeAt, uReach: { value: reach } };
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, own);
      shader.vertexShader = shader.vertexShader
        .replace(
          '#include <common>',
          `#include <common>\n${VERTEX}${LAND_ROUGH}\nuniform vec3 uSunDirection; varying vec3 vWorld, vFace, vRest; varying vec4 vTint, vMore; varying vec3 vOwn; varying float vPart;`,
        )
        .replace(
          '#include <beginnormal_vertex>',
          'vec3 objectNormal = faced(normal); vFace = objectNormal; vTint = tint; vMore = more; vPart = rest.z; vRest = position * place.w;',
        )
        .replace(
          '#include <begin_vertex>',
          `vec3 transformed = grow(position); vWorld = transformed;
          // Its sunlight: that of the ground its ray would reach behind it.
          float high = max(transformed.y - place.y, 0.); vOwn = vec3(landRough(transformed.xz - uSunDirection.xz / max(uSunDirection.y, .05) * high, 1.).b, landRough(place.xz, 2.).a, turn.w * (.62 + .38 * sin(uNow * (.5 + turn.z * .6) + turn.z * 60. + position.y * 3.)));`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          `#include <common>\n${NOISE}${SKY}${HAZE}${CONTACT}${UNDER}${WET}${STAND}\nuniform vec3 uBounce; varying vec3 vWorld, vFace, vRest; varying vec4 vTint, vMore; varying vec3 vOwn; varying float vPart; float landSun, landOpen, landGlow; vec3 landThrough;`,
        )
        .replace(
          '#include <map_fragment>',
          `
          if (vPart > .005) { float grain = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711056, .00583715)))), t = (vPart < .5 ? vPart - .01 : vPart - .51) / .48; if ((vPart < .5) != (grain < t)) discard; }
          vec3 n = normalize(vFace) * (gl_FrontFacing ? 1. : -1.); landThrough = vec3(0.);
          // Grain of the bark and the flesh: fine noise from three sides, leaning the surface a little.
          vec3 g = vRest * 14.; float close = 1. - smoothstep(6., 26., distance(vWorld, cameraPosition));
          float a = noise1(g.xy * vec2(1., .35) + g.z), b = noise1(g.zy * vec2(1., .35) + 17. + g.x), c = noise1(g.xy * 3.1 + 5.) * .5 + noise1(g.zy * 3.3) * .5, mottle = noise1(vRest.xz * 1.7 + vRest.y) * .6 + noise1(vRest.xy * 4.3) * .4;
          n = normalize(n + (vec3(a - .5, (c - .5) * .5, b - .5)) * vMore.z * .9 * close);
          vec3 flesh = vTint.rgb * vTint.rgb; flesh *= mix(.72, 1.28, mix(mottle, c, .45 * close)) * (.86 + .28 * vOwn.z / max(vOwn.z + .4, .4));
          landGlow = vMore.y * vOwn.z; landSun = vOwn.x * standing(vWorld + n * (vMore.z < .2 ? .30 : .05)); landOpen = vOwn.y * vMore.w * (.62 + .38 * n.y);
          float damp = soaked(vWorld, c); flesh *= mix(1., .62, damp);
          // Glass: planes and veils inside it, that shift as one walks past.
          if (vMore.z < .2 && vMore.x < .01) {
            vec3 look = normalize(vWorld - cameraPosition), in_ = refract(look, n, .62); float veil = 0., more_ = .55; vec3 q = vRest * vec3(5., 1.7, 5.); for (int i = 0; i < 3; i++) { q += in_ * vec3(1., .35, 1.) * (.30 + .45 * float(i)); veil += more_ * smoothstep(.15, .95, noise1(q.xz * 1.5 + q.y * .9) * .65 + noise1(q.zx * 3.1 + q.y * 2.3 + 7.) * .35); more_ *= .6; }
            flesh = mix(flesh * .62, flesh * 1.35 + vec3(.015, .04, .035), veil); flesh *= .42;
            // The light of the sky, bent into it and out again: every face shows another part of it.
            vec3 out_ = normalize(mix(look, in_, 1.7) + (veil - .5) * .22 * vec3(n.z, .4, -n.x)); vec3 there = mix(uBounce * 1.5, skyLight(atan(out_.z, out_.x), max(out_.y, .02)), smoothstep(-.22, .12, out_.y));
            landThrough = min(there, vec3(3.)) * pow(vec3(.17, .46, .385), vec3(.80 + .85 * (1. - veil) + .5 * (1. - vMore.w))) * (.35 + .65 * vMore.w) * (1. - .85 * pow(1. - min(abs(dot(n, look)), 1.), 4.));
            landGlow *= .85 + .35 * veil; landGlow += .14 * veil * vOwn.z * (1. - vMore.w * .6);
          }
          diffuseColor.rgb = flesh;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          'float roughnessFactor = clamp(mix(vMore.z, .22, damp * .7), .06, 1.);',
        )
        .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(n, 0.)).xyz);')
        .replace(
          '#include <lights_fragment_begin>',
          withSun('directLight.color = sunUnder( vWorld.xz, directLight.color ) * landSun;'),
        )
        .replace(
          '#include <aomap_fragment>',
          `
          landOpen *= skyUnder(vWorld.xz); reflectedLight.indirectDiffuse *= landOpen; reflectedLight.indirectSpecular *= landOpen;
          reflectedLight.indirectDiffuse += diffuseColor.rgb * uBounce * (1. - .7 * n.y) * .30 * vMore.w * mix(.4, 1., landSun);
          // The sun behind it: thin parts light up in their own colour, warmer than from the front.
          { vec3 ahead = normalize(vWorld - cameraPosition), pass_ = sqrt(max(diffuseColor.rgb, 0.)) * vec3(1., .70, .42); float back = max(-dot(n, uSunDirection), 0.), into = max(dot(ahead, uSunDirection), 0.);
            reflectedLight.directDiffuse += vTint.a * directLight.color * RECIPROCAL_PI * pass_ * (.75 * back + .9 * pow(into, 7.)); }`,
        )
        .replace(
          '#include <opaque_fragment>',
          `
          outgoingLight += (.25 + diffuseColor.rgb) * rimLight(n, vWorld, directLight.color);
          outgoingLight += landThrough * vOwn.y * uAir;
          // Light of its own: seen best where the sun does not reach.
          float dark = 1. - .72 * clamp(landSun, 0., 1.) * uAir.g; outgoingLight += vec3(.035, .80, .58) * landGlow * landGlow * (.35 + 2.1 * dark);
          outgoingLight = inHaze(outgoingLight, vWorld);\n#include <opaque_fragment>`,
        )
        .replace(
          '#include <dithering_fragment>',
          '#include <dithering_fragment>\ngl_FragColor.a = 1. - clamp(landGlow * landGlow * (.25 + .75 * dark), 0., 1.) * exp(-distance(vWorld, cameraPosition) * .006);',
        );
    };
    material.customProgramCacheKey = () => 'valley life';
    const depth = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
    depth.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, own);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\n${VERTEX}`)
        .replace('#include <begin_vertex>', 'vec3 transformed = grow(position);');
    };
    depth.customProgramCacheKey = () => 'valley life shadow';
    const cast = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, colorWrite: false });
    cast.onBeforeCompile = (shader, renderer) => {
      depth.onBeforeCompile(shader, renderer);
      shader.uniforms.uReach = whole;
    };
    cast.customProgramCacheKey = depth.customProgramCacheKey;
    return { material, depth, cast };
  }

  const kinds: Grown[] = [];
  let seed = 11;
  for (const name of ORDER) {
    const { make, shapes, near, far } = KINDS[name],
      list = planted?.lists[name];
    if (!list?.length) continue;
    const reach: [number, number] = quality ? [near, far] : [near * 0.55, Math.min(far, far > 1e6 ? far : far * 0.6)],
      { material, depth, cast } = dress(name, new THREE.Vector2(...reach));
    for (let s = 0; s < shapes; s++) {
      const mine = list.filter((_, i) => i % shapes === s);
      if (!mine.length) continue;
      const cell = (p: Plant) => (Math.floor(p[2] / CELL) + 32) * 64 + Math.floor(p[0] / CELL) + 32;
      mine.sort((a, b) => cell(a) - cell(b));
      const all = new Float32Array(mine.length * WIDE),
        cells: Cell[] = [];
      mine.forEach((p, i) => {
        all.set(p, i * WIDE);
        const k = cell(p);
        let c = cells.at(-1);
        if (!c || c.k !== k) cells.push((c = { k, from: i, to: i, box: new THREE.Box3(), top: 0 }));
        c.to = i + 1;
        c.box.expandByPoint(new THREE.Vector3(p[0], p[1], p[2]));
        c.top = Math.max(c.top, p[3]);
      });
      for (const c of cells) c.box.expandByScalar(c.top * 1.1);
      const levels = [0, 1].map((level) => {
        const g = make(seed + s, level),
          buffer = new THREE.InstancedInterleavedBuffer(new Float32Array(mine.length * WIDE), WIDE).setUsage(
            THREE.DynamicDrawUsage,
          );
        for (const [k, n, o] of FIELDS) g.setAttribute(k, new THREE.InterleavedBufferAttribute(buffer, n, o));
        g.instanceCount = 0;
        const mesh = new THREE.Mesh(g, material);
        mesh.name = name;
        mesh.frustumCulled = false;
        mesh.matrixAutoUpdate = false;
        mesh.receiveShadow = true;
        mesh.renderOrder = -1;
        group.add(mesh);
        const l: Level = { g, buffer, mesh, count: 0 };
        if (!level && quality) {
          mesh.castShadow = true;
          mesh.customDepthMaterial = depth;
          mesh.onBeforeShadow = (r, o, view, window) => {
            g.instanceCount = window === tight ? l.count : 0;
          };
          mesh.onAfterShadow = () => {
            g.instanceCount = l.count;
          };
        }
        return l;
      });
      if (BIG.has(name)) {
        const g = levels[name === 'tree' || name === 'fan' ? 0 : 1].g.clone(),
          b = new THREE.InstancedInterleavedBuffer(all, WIDE);
        for (const [k, n, o] of FIELDS) g.setAttribute(k, new THREE.InterleavedBufferAttribute(b, n, o));
        g.instanceCount = mine.length;
        const m = new THREE.Mesh(g, cast);
        m.frustumCulled = false;
        casts.push(m);
      }
      kinds.push({ name, all, cells, levels, reach, size: mine.length });
    }
    seed += 10;
  }

  const MOTES = [0, 420, 900][quality],
    BOX = 26;
  if (MOTES) {
    const g = new THREE.BufferGeometry(),
      p = new Float32Array(MOTES * 4);
    let s = 77;
    const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < p.length; i++) p[i] = r();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOTES * 3), 3));
    g.setAttribute('mote', new THREE.BufferAttribute(p, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
    const size = { value: 1 };
    const motes = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        name: 'motes',
        transparent: true,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
        uniforms: { ...uniforms, uSize: size, uSunLight: sun },
        vertexShader: `
        attribute vec4 mote; uniform float uNow, uSize; uniform vec3 uWind, uSunDirection, uAir; varying vec4 vLook; varying float vOwn;
        ${LAND_ROUGH}
        void main() {
          float k = mote.w; vec3 p = mote.xyz * ${BOX}. + vec3(uWind.x, 0., uWind.z) * uNow * (.5 + k) + vec3(sin(uNow * .23 + k * 50.), .5 * sin(uNow * .17 + k * 80.), cos(uNow * .19 + k * 70.)) * .9; p.y += uNow * (k - .55) * .12;
          vec3 corner = cameraPosition - ${BOX / 2}.; p = corner + mod(p - corner, ${BOX}.); vec3 to = p - cameraPosition; float away = length(to); vec2 w = waterAt(p.xz);
          float lit = landRough(p.xz, 2.).b, into = max(dot(to / away, uSunDirection), 0.); vOwn = step(.86, k) * (1. - smoothstep(-1., 4., w.y)) * (1. - smoothstep(1., 2.6, p.y - w.x)) * (.5 + .5 * sin(uNow * (1. + k) + k * 90.));
          float seen = smoothstep(.6, 2.2, away) * (1. - smoothstep(9., ${(BOX / 2).toFixed(1)}, away)) * uAir.g; vLook = vec4(lit * (.05 + .95 * pow(into, 5.) + .25 * into * into), seen, k, 0.);
          gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); gl_PointSize = min(uSize * (.007 + .010 * k * k + .008 * vOwn) / gl_Position.w, uSize * .005);
        }`,
        fragmentShader: `
        varying vec4 vLook; varying float vOwn; uniform vec3 uSunLight;
        #include <common>
        void main() {
          vec2 q = gl_PointCoord * 2. - 1.; float r = dot(q, q); if (r > 1.) discard; float soft = (1. - r) * (1. - r);
          gl_FragColor = vec4(uSunLight * vLook.x * .42 + vec3(.05, .85, .62) * vOwn * 1.3, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
          float a = soft * vLook.y * clamp(max(gl_FragColor.r, gl_FragColor.g) * 1.2, 0., 1.); gl_FragColor = vec4(gl_FragColor.rgb * a, a * .8);
        }`,
      }),
    );
    motes.name = 'motes';
    motes.frustumCulled = false;
    motes.renderOrder = 960;
    motes.onBeforeRender = (renderer, scene, camera) => {
      const t = renderer.getRenderTarget();
      size.value = (t ? t.height : renderer.domElement.height) * 0.5 * camera.projectionMatrix.elements[5];
      motes.material.uniformsNeedUpdate = true;
    };
    group.add(motes);
  }

  const planes = new THREE.Frustum(),
    matrix = new THREE.Matrix4(),
    eye = new THREE.Vector3(),
    lastMatrix = new Float64Array(16);
  let hasLast = false,
    lastEx = 0,
    lastEy = 0,
    lastEz = 0;
  return {
    group,
    get shown() {
      return kinds.map((k): [Kind, ...number[]] => [k.name, ...k.levels.map((l) => l.count)]);
    },
    turn(direction: THREE.Vector3) {
      if (casts.length) stand.draw(casts, direction);
    },
    update(camera: THREE.Camera) {
      eye.setFromMatrixPosition(camera.matrixWorld);
      matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      const m = matrix.elements;
      if (hasLast && eye.x === lastEx && eye.y === lastEy && eye.z === lastEz) {
        let same = true;
        for (let i = 0; i < 16; i++)
          if (m[i] !== lastMatrix[i]) {
            same = false;
            break;
          }
        if (same) return;
      }
      hasLast = true;
      lastEx = eye.x;
      lastEy = eye.y;
      lastEz = eye.z;
      for (let i = 0; i < 16; i++) lastMatrix[i] = m[i];
      eyeAt.value.copy(eye);
      planes.setFromProjectionMatrix(matrix, camera.coordinateSystem, camera.reversedDepth);
      for (const {
        all,
        cells,
        levels: [fine, rough],
        reach: [near, far],
      } of kinds) {
        let a = 0,
          b = 0;
        const A = fine.buffer.array,
          B = rough.buffer.array,
          farSq = far * far;
        for (const c of cells) {
          const d = c.box.distanceToPoint(eye);
          if (d > far || (d > 7 && !planes.intersectsBox(c.box))) continue;
          for (let i = c.from; i < c.to; i++) {
            const o = i * WIDE,
              dx = all[o] - eye.x,
              dy = all[o + 1] - eye.y,
              dz = all[o + 2] - eye.z,
              dSq = dx * dx + dy * dy + dz * dz;
            if (dSq > farSq) continue;
            const away = Math.sqrt(dSq),
              t = (near - away) / (near * 0.07);
            if (t > 0) {
              for (let k = 0, q = a * WIDE; k < WIDE; k++) A[q + k] = all[o + k];
              A[a++ * WIDE + 10] = t >= 1 ? 0 : 0.01 + 0.48 * t;
            }
            if (t < 1) {
              for (let k = 0, q = b * WIDE; k < WIDE; k++) B[q + k] = all[o + k];
              B[b++ * WIDE + 10] = t <= 0 ? 0 : 0.51 + 0.48 * t;
            }
          }
        }
        const shown: [Level, number][] = [
          [fine, a],
          [rough, b],
        ];
        for (const [l, n] of shown) {
          l.count = l.g.instanceCount = n;
          l.mesh.visible = n > 0;
          l.buffer.clearUpdateRanges();
          if (n) {
            l.buffer.addUpdateRange(0, n * WIDE);
            l.buffer.needsUpdate = true;
          }
        }
      }
    },
    dispose() {
      group.traverse((o) => {
        if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
        const { geometry, material } = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
        geometry.dispose();
        material.dispose();
        o.customDepthMaterial?.dispose();
      });
      for (const m of casts) {
        m.geometry.dispose();
        m.material.dispose();
      }
    },
  };
}
