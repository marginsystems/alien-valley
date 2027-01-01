import * as THREE from 'three';
import { grain } from '../../pod/grain.ts';
import { splitShadow } from '../../pod/paint.ts';
import { SHIP_ALONG, fromTrench } from './frames.ts';
import type { Ground } from './trench.ts';
import type { OwnShadow, ValleyLight, ValleyWorld } from './world.ts';

const FIELD = { from: -4, long: 48, half: 9 };
const CELL = 0.16;

export function whileNotCast<Kind extends THREE.Object3D>(thing: Kind, scene: THREE.Scene): Kind {
  let shown = true;
  Object.defineProperty(thing, 'visible', {
    get: () => shown && !scene.overrideMaterial,
    set: (value: boolean) => {
      shown = value;
    },
  });
  return thing;
}

function carpet(ground: Ground): THREE.BufferGeometry {
  const along = Math.round(FIELD.long / CELL);
  const across = Math.round((FIELD.half * 2) / CELL);
  const position = new Float32Array((along + 1) * (across + 1) * 3);
  const trench = new Float32Array((along + 1) * (across + 1) * 2);
  const index = new Uint32Array(along * across * 6);
  for (let j = 0, k = 0; j <= across; j++) {
    for (let i = 0; i <= along; i++, k++) {
      const u = FIELD.from + (i / along) * FIELD.long;
      const v = -FIELD.half + (j / across) * FIELD.half * 2;
      const [x, z] = fromTrench(u, v);
      position.set([x, ground.base(x, z), z], k * 3);
      trench.set([u, v], k * 2);
    }
  }
  for (let j = 0, o = 0; j < across; j++) {
    for (let i = 0; i < along; i++, o += 6) {
      const a = j * (along + 1) + i;
      const b = a + along + 1;
      index.set([a, a + 1, b, b, a + 1, b + 1], o);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('trench', new THREE.BufferAttribute(trench, 2));
  geometry.setIndex(new THREE.BufferAttribute(index, 1));
  return geometry;
}

const VERTEX = /* glsl */ `
vTrench = trench;
vLand = transformed;
vec4 mvPosition = viewMatrix * vec4(transformed, 1.);
float away = length(mvPosition.xyz);
mvPosition.xyz *= 1. - min(.5, (.03 + .009 * away) / away);
gl_Position = projectionMatrix * mvPosition;
`;

const PARS = /* glsl */ `
uniform sampler2D uGrain, uSoil;
uniform highp sampler2DShadow uOwn;
uniform mat4 uOwnMatrix;
uniform float uOwnTexel, uReach, uEncode, uShadow;
uniform vec3 sunDirection, sunColor, skyColor;
uniform float hazeDensity;
uniform vec2 uLeft;
varying vec2 vTrench;
varying vec3 vLand;
float pdShade = 1.;

float pdOwn(vec3 at, vec3 n) {
  vec3 c = (uOwnMatrix * vec4(at + n * .01, 1.)).xyz;
  c.z = min(c.z, .9999);
  if (any(lessThan(c.xy, vec2(0.))) || any(greaterThan(c.xy, vec2(1.)))) return 1.;
  float t = 6.2832 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))), lit = 0.;
  float e = clamp(.018 * (c.z - .5), .0005, .0035);
  for (int i = 0; i < 6; i++) {
    float a = t + float(i) * 2.39996, r = sqrt((float(i) + .5) / 6.);
    lit += texture(uOwn, vec3(c.xy + vec2(cos(a), sin(a)) * r * e, c.z));
  }
  return lit / 6.;
}

float patch_(vec2 at, vec2 size) { vec2 d = (vTrench - at) / size; return exp(-dot(d, d)); }
float furrow(vec2 q) { return .6 * texture(uGrain, vec2(q.x * .030, q.y * .95)).r + .4 * texture(uGrain, vec2(q.x * .07, q.y * 2.6)).r; }
`;

const SHADE = /* glsl */ `
vec2 q = vTrench;
float n = texture(uGrain, vLand.xz * .23).r, f = texture(uGrain, vLand.xz * 1.1).r, g = texture(uGrain, vLand.xz * 4.3).g;
float ship = ${SHIP_ALONG.toFixed(3)}, far = length(vViewPosition);
float burnt = 1.5 * patch_(vec2(ship - 4.7, 2.1), vec2(2.3, 1.9)) + .85 * patch_(vec2(ship - 7.8, .7), vec2(3.2, 1.9));
burnt += 1.35 * patch_(vec2(14.9, 1.3), vec2(2.0, 1.5)) + .75 * patch_(vec2(18.5, .9), vec2(3.4, 1.0)) + .45 * patch_(vec2(24., .2), vec2(5., 1.3));
burnt *= .62 + .9 * n * f * 2.;
burnt = smoothstep(.18, .92, burnt + .22 * (f - .5) + .22 * (g - .5));
float floor_ = smoothstep(0., 2., q.x) * smoothstep(ship + 1., ship - 4., q.x) * smoothstep(2.3, 1.1, abs(q.y) + .5 * (n - .5));
float e = .045, groove = (furrow(q + vec2(0., e)) - furrow(q - vec2(0., e))) / (2. * e) * floor_ * (1. - smoothstep(6., 30., far));
vec3 up = normalize(vec3(-uLeft.x * groove * .045, 1., -uLeft.y * groove * .045));
float own = mix(1., pdSun, uShadow), lamp = dot(sunColor, vec3(.33)) * max(sunDirection.y, .1) / 3.1416, sky = dot(skyColor, vec3(.33)) * .6;
float open = pow(texture(uSoil, vec2((q.x + ${(-FIELD.from).toFixed(1)}) / ${FIELD.long.toFixed(1)}, (q.y + ${FIELD.half.toFixed(1)}) / ${(FIELD.half * 2).toFixed(1)})).r, 2.4);
float lean = clamp(dot(up, sunDirection) / max(sunDirection.y, .1), .62, 1.35);
float before = lamp * pdShade + sky, after = lamp * min(pdShade, own) * lean + sky * mix(1., open, .92);
float soil = mix(1., .80 + .16 * n, floor_ * .8) * mix(1., .07 + .09 * g, burnt * .95);
float rim = smoothstep(${FIELD.half.toFixed(1)}, ${(FIELD.half - 1.5).toFixed(1)}, abs(q.y)) * smoothstep(${FIELD.from.toFixed(1)}, ${(FIELD.from + 2).toFixed(1)}, q.x) * smoothstep(${(FIELD.from + FIELD.long).toFixed(1)}, ${(FIELD.from + FIELD.long - 2).toFixed(1)}, q.x);
float much = mix(1., after / max(before, 1e-4) * soil, rim * exp(-hazeDensity * far * 1.4));
gl_FragColor = vec4(vec3(.5 * pow(clamp(much, 0., 2.), uEncode)), 1.);
`;

export interface Scorch {
  mesh: THREE.Mesh;
  dispose(): void;
}

export interface ScorchSources {
  world: ValleyWorld;
  scene: THREE.Scene;
  own: OwnShadow;
  open: THREE.DataTexture;
}

export function createScorch({ world, scene, own, open }: ScorchSources): Scorch {
  const light: ValleyLight = world.light;
  const encode = { value: 1 };
  const [x0, z0] = fromTrench(0, 0);
  const [x1, z1] = fromTrench(0, 1);
  const material = new THREE.MeshLambertMaterial({
    name: 'wreck scorch',
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.SrcColorFactor,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
  const uniforms: Record<string, THREE.IUniform> = {
    sunDirection: light.sunDirection,
    sunColor: light.sunColor,
    skyColor: light.skyColor,
    hazeDensity: light.hazeDensity,
    uGrain: { value: grain() },
    uSoil: { value: open },
    uOwn: own.map,
    uOwnMatrix: own.matrix,
    uOwnTexel: own.texel,
    uReach: { value: 0 },
    uShadow: { value: 1 },
    uEncode: encode,
    uLeft: { value: new THREE.Vector2(x1 - x0, z1 - z0) },
  };
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute vec2 trench;\nvarying vec2 vTrench;\nvarying vec3 vLand;',
      )
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0., 1., 0.);')
      .replace('#include <project_vertex>', VERTEX);
    const split = splitShadow(shader.fragmentShader, THREE.ShaderChunk) as string;
    shader.fragmentShader = split
      .replace('#include <common>', `#include <common>\n${PARS}`)
      .replace('#include <opaque_fragment>', SHADE)
      .replace('#include <tonemapping_fragment>', '')
      .replace('#include <colorspace_fragment>', '');
  };
  material.customProgramCacheKey = () => 'wreck scorch';
  const mesh = whileNotCast(new THREE.Mesh(carpet(world.ground), material), scene);
  mesh.name = 'wreck scorch';
  mesh.receiveShadow = true;
  mesh.renderOrder = 2;
  mesh.onBeforeRender = (renderer) => {
    encode.value = renderer.getRenderTarget() ? 1 : 1 / 2.2;
  };
  return {
    mesh,
    dispose() {
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
