import * as T from 'three';
import type { IUniform } from 'three';
import type { Footfall, Point, Quality } from '../world/types.ts';

const MOST = 1024,
  COOLS = 6.5,
  LASTS = 26;
export const left = (age: number): number =>
  age < 0 || age > LASTS ? 0 : Math.exp(-age / COOLS) * (1 - Math.max(0, age - LASTS + 4) / 4);
export function windowFor(x: number, z: number, yaw: number, zoom = 1): Point & { wide: number } {
  const wide = 60 * (1 + (zoom - 1) * 0.22),
    ahead = wide * 0.4 + (zoom - 1) * 6;
  return { x: x + Math.sin(yaw) * ahead, z: z + Math.cos(yaw) * ahead, wide };
}

export interface WarmStep extends Footfall {
  heat?: number;
  tip?: boolean;
}
export interface WarmTrail {
  uniforms: { uTrail: IUniform<T.Texture>; uTrailAt: IUniform<T.Vector3> };
  step(e: WarmStep, now: number): void;
  draw(now: number, eye: Point, yaw: number, zoom: number, even?: boolean): void;
  clear(): void;
  dispose(): void;
}
export function createTrail({ renderer, quality }: { renderer: T.WebGLRenderer; quality: Quality }): WarmTrail {
  const side = quality ? 2048 : 1024,
    target = new T.WebGLRenderTarget(side, side, {
      format: T.RedFormat,
      type: T.UnsignedByteType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      anisotropy: 4,
    });
  target.texture.name = 'warm prints';
  const uniforms = { uTrail: { value: target.texture }, uTrailAt: { value: new T.Vector3() } },
    own = { uNow: { value: 0 }, uWindow: { value: new T.Vector3() } };
  const g = new T.InstancedBufferGeometry(),
    at = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4),
    born = new T.InstancedBufferAttribute(new Float32Array(MOST * 4), 4);
  for (const b of [at, born]) b.setUsage(T.DynamicDrawUsage);
  for (let i = 0; i < MOST; i++) born.setX(i, -1e4);
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('at', at);
  g.setAttribute('born', born);
  g.instanceCount = MOST;
  const material = new T.ShaderMaterial({
    name: 'warm prints',
    uniforms: own,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
    blending: T.CustomBlending,
    blendEquation: T.MaxEquation,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    side: T.DoubleSide,
    vertexShader: `attribute vec4 at, born; uniform float uNow; uniform vec3 uWindow; varying vec2 vAt; varying vec3 vHeat;
    void main() {
      float age = uNow - born.x, k = age < 0. || age > ${LASTS.toFixed(1)} ? 0. : exp(-age / ${COOLS.toFixed(1)}) * (1. - max(0., age - ${(LASTS - 4).toFixed(1)}) / 4.), r = at.w * 2.4 + .014 * sqrt(max(age, 0.)), c = cos(at.z), s = sin(at.z); vec2 q = position.xy * r;
      vAt = position.xy; vHeat = vec3(k * born.y, clamp(age / 14., 0., 1.), born.z);
      gl_Position = k * born.y < .012 ? vec4(2., 2., 2., 1.) : vec4((at.xy + vec2(q.x * c + q.y * s, -q.x * s + q.y * c) - uWindow.xy) * uWindow.z * 2., 0., 1.);
    }`,
    fragmentShader: `varying vec2 vAt; varying vec3 vHeat;
    void main() {
      // A pad and its toes in front; the edges run as it cools.
      float soft = mix(.10, .34, vHeat.y); vec2 q = vAt + vec2(0., .26); float a = 1. - smoothstep(.40 - soft, .40 + soft * .6, length(q * vec2(1., 1.1)));
      if (vHeat.z > 1.5) {
        float n = vHeat.z - 1., w = clamp(floor(atan(q.x, q.y) / 1.5 * n + .5 * n + .5), 0., n) / n * 1.5 - .75; vec2 tip = vec2(sin(w), cos(w)) * .88;
        a = max(a, (.95 - .3 * vHeat.y) * (1. - smoothstep(.13 - soft * .5, .13 + soft * .7, length(q - tip * clamp(dot(q, tip) / .7744, 0., 1.)))));
      }
      gl_FragColor = vec4(vHeat.x * a, 0., 0., 1.);
    }`,
  });
  const mesh = new T.Mesh(g, material),
    scene = new T.Scene(),
    camera = new T.Camera();
  mesh.frustumCulled = false;
  scene.add(mesh);
  scene.matrixWorldAutoUpdate = false;
  let next = 0,
    last = -1e4,
    all = false,
    blank = true;
  return {
    uniforms,
    step({ x, z, heading = 0, radius = 0.1, force = 1, toes = 3, heat = 0.46, tip = false }: WarmStep, now: number) {
      const i = next;
      next = (next + 1) % MOST;
      at.setXYZW(i, x, z, heading, Math.max(tip ? 0.05 : 0.035, radius));
      born.setXYZW(i, now, Math.min(1, heat * (0.75 + 0.25 * Math.min(1, force))), toes, 0);
      at.needsUpdate = born.needsUpdate = true;
      last = now;
      if (!all && at.updateRanges.length > 96) {
        all = true;
        at.clearUpdateRanges();
        born.clearUpdateRanges();
      }
      if (!all) {
        at.addUpdateRange(i * 4, 4);
        born.addUpdateRange(i * 4, 4);
      }
    },
    draw(now: number, eye: Point, yaw: number, zoom: number, even = false) {
      if (now - last > LASTS && !even) {
        if (!blank) {
          uniforms.uTrailAt.value.z = 0;
          blank = true;
        }
        return;
      }
      const w = windowFor(eye.x, eye.z, yaw, zoom),
        dot = (w.wide / side) * 8;
      own.uWindow.value.set(Math.round(w.x / dot) * dot, Math.round(w.z / dot) * dot, 1 / w.wide);
      own.uNow.value = now;
      uniforms.uTrailAt.value.copy(own.uWindow.value);
      const before = renderer.getRenderTarget(),
        colour = renderer.getClearColor(new T.Color()),
        alpha = renderer.getClearAlpha();
      renderer.setRenderTarget(target);
      renderer.setClearColor(0x000000, 1);
      renderer.clear();
      renderer.render(scene, camera);
      renderer.setRenderTarget(before);
      renderer.setClearColor(colour, alpha);
      blank = all = false;
    },
    clear() {
      for (let i = 0; i < MOST; i++) born.setX(i, -1e4);
      at.clearUpdateRanges();
      born.clearUpdateRanges();
      all = true;
      at.needsUpdate = born.needsUpdate = true;
      last = -1e4;
    },
    dispose() {
      target.dispose();
      g.dispose();
      material.dispose();
    },
  };
}
