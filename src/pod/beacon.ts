import * as T from 'three';
import { LAMPS } from './model.ts';
import { DOOR } from './plan.ts';

export interface BeaconOptions {
  renderer: T.WebGLRenderer;
  scene: T.Scene;
  group: T.Group;
  lamps: ((c: T.Color) => T.Color)[];
}

export interface BeaconView {
  eye?: T.Vector3;
  storm: number;
  within: number;
  open: number;
}

export interface Beacon {
  ready?: Promise<unknown>;
  update(dt: number, view: BeaconView): void;
  dispose(): void;
}

type AfterRender = T.Scene['onAfterRender'];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
export function createBeacon({ renderer, scene, group, lamps }: BeaconOptions): Beacon {
  const list = [
    { at: LAMPS.mast, wide: 1.7, back: 0, k: 1 },
    { at: { x: LAMPS.door.x, y: LAMPS.door.y, z: LAMPS.door.z + 0.1 }, wide: 1.9, back: 1, k: 0.85 },
    { at: { x: 0, y: (DOOR.low + DOOR.high) / 2, z: 1.7 }, wide: 2.6, back: 1, k: 0.42 },
  ];
  const g = new T.InstancedBufferGeometry(),
    shine = new T.InstancedBufferAttribute(new Float32Array(12), 4),
    where = new T.InstancedBufferAttribute(new Float32Array(9), 3);
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('shine', shine);
  g.setAttribute('at', where);
  g.instanceCount = 3;
  const material = new T.ShaderMaterial({
    toneMapped: false,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneMinusSrcColorFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
    vertexShader:
      'attribute vec3 at; attribute vec4 shine; varying vec2 vAt; varying vec3 vShine; varying float vCore; void main() { vec4 e = viewMatrix * vec4(at, 1.); vAt = position.xy; vShine = shine.rgb; vCore = shine.w / .07; e.xy += position.xy * shine.w; gl_Position = projectionMatrix * e; if (dot(shine.rgb, vec3(1.)) < .004) gl_Position = vec4(2., 2., 2., 1.); }',
    fragmentShader:
      'varying vec2 vAt; varying vec3 vShine; varying float vCore; void main() { float r = length(vAt), edge = max(0., 1. - r); float soft = .34 * edge * edge * edge + .30 * exp(-r * r * 26.) * edge + .5 * exp(-r * r * vCore * vCore * .16); vec3 c = vShine * soft; float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))); gl_FragColor = vec4(max(vec3(0.), c + (n - .5) / 255. * step(.002, c.r)), 1.); }',
  });
  const ball = new T.Mesh(g, material),
    mini = new T.Scene(),
    p = new T.Vector3(),
    way = new T.Vector3(),
    peak = new T.Color();
  ball.frustumCulled = false;
  mini.add(ball);
  mini.matrixWorldAutoUpdate = false;
  let on = false,
    now = 0,
    hung: boolean | null = null,
    before: AfterRender | null = null;
  const ready = renderer.compileAsync?.(mini, new T.PerspectiveCamera()).catch(() => {});
  function after(this: T.Object3D, r: T.WebGLRenderer, s: T.Scene, camera: T.Camera) {
    before!.apply(this, arguments as unknown as Parameters<AfterRender>);
    if (!on || !(camera as T.PerspectiveCamera).isPerspectiveCamera || r.getRenderTarget()) return;
    const tidy = r.autoClear,
      reset = r.info.autoReset;
    r.autoClear = false;
    r.info.autoReset = false;
    r.render(mini, camera);
    r.autoClear = tidy;
    r.info.autoReset = reset;
  }
  return {
    ready,
    update(dt, { eye, storm, within, open }) {
      now += dt;
      const much = smooth(0.3, 0.85, storm) * (1 - within);
      on = much > 0.004 && !!eye;
      if (!on) return;
      if (!hung) {
        hung = true;
        before = scene.onAfterRender;
        scene.onAfterRender = after;
      }
      for (const [i, l] of list.entries()) {
        p.set(l.at.x, l.at.y, l.at.z).applyMatrix4(group.matrixWorld);
        where.setXYZ(i, p.x, p.y, p.z);
        way.copy(eye!).sub(p);
        const far = way.length(),
          e = group.matrixWorld.elements,
          face = (way.x * e[8] + way.z * e[10]) / (far || 1);
        const gust = 0.8 + 0.2 * Math.sin(now * 1.3 + i * 2) * Math.sin(now * 0.47 + i),
          seen = l.back ? smooth(-0.15, 0.45, face) : 1;
        let k = l.k * much * gust * seen * 1.25 * Math.exp(-Math.pow(far / 20, 1.8)) * smooth(0.6, 2.4, far);
        if (i === 2) k *= open;
        lamps[i](peak);
        shine.setXYZW(
          i,
          Math.min(1, peak.r) * k,
          Math.min(1, peak.g) * k,
          Math.min(1, peak.b) * k,
          l.wide * (1 + far * 0.03),
        );
      }
      where.needsUpdate = shine.needsUpdate = true;
    },
    dispose() {
      if (hung && scene.onAfterRender === after) scene.onAfterRender = before!;
      on = false;
      g.dispose();
      material.dispose();
    },
  };
}
