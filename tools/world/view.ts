import * as THREE from 'three';
import { createWorld } from '../../src/world/index.ts';
import type { Footfall, Rgb, Shaded, World } from '../../src/world/types.ts';

export interface ViewShot {
  from: Rgb;
  to: Rgb;
  fov?: number;
  tone?: 'agx' | 'aces' | 'neutral';
  exposure?: number;
  props?: [x: number, z: number];
  steps?: (Footfall & { wait?: number })[];
  radius?: number;
  wait?: number;
  exact?: number;
}

export type ViewShots = Record<string, ViewShot>;

export interface Picture {
  picture: string;
  calls: number;
  triangles: number;
  spent: [name: string, triangles: number][];
}

export interface Creep {
  from: Rgb;
  to: Rgb;
  look: Rgb;
  follow?: boolean;
  reach?: number;
}

interface Pop {
  jump: number;
  was: number;
  i: number;
  x: number;
  y: number;
}

export interface Crept {
  usual: number;
  over: number[];
  tiles: number;
  top: Pop[];
}

interface Spot {
  off: number;
  sign: number;
  d: number;
  x: number;
  z: number;
}

interface Gaps {
  n: number;
  p50: number;
  p90: number;
  p99: number;
  over20: number;
  worst: Spot[];
}

export interface WorldBench {
  world: World;
  shoot(o: ViewShot, w?: number, h?: number): Picture;
  creep(way: Creep, steps: number, w: number, h: number, only?: readonly [from: number, to: number]): string[] | Crept;
  drive(o: ViewShot, n?: number): { mean: number; slow: number; worst: number };
  time(
    o: ViewShot,
    w: number,
    h: number,
    frames?: number,
    without?: string[],
  ): { ms: number; calls: number; triangles: number };
  hour(step: number): Promise<boolean>;
  depths(o: ViewShot, w: number, h: number, many?: number, far?: number): { close: Gaps; soil: Gaps; stone: Gaps };
}

export type WorldPage = typeof window & WorldBench;

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
document.body.append(renderer.domElement);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, 1, 0.05, 12000);
const size = (w: number, h: number): void => {
  renderer.setPixelRatio(1);
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
};
size(innerWidth, innerHeight);

const began = performance.now();
const ask = new URLSearchParams(location.search);
const world = await createWorld({ renderer, scene, camera, quality: +(ask.get('quality') ?? 2) });
const props = new THREE.Group();
const grey = new THREE.MeshStandardMaterial({ color: 0x808080, roughness: 0.8 });
const ball = new THREE.Mesh(new THREE.SphereGeometry(0.25, 48, 32), grey),
  post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2, 24), grey);
const chrome = new THREE.Mesh(
  new THREE.SphereGeometry(0.15, 48, 32),
  new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.05 }),
);
for (const m of [ball, post, chrome]) {
  m.castShadow = m.receiveShadow = true;
  props.add(m);
}
scene.add(props);
const focus = new THREE.Vector3();
function put(x: number, z: number): void {
  const h = (a: number, b: number): number => world.ground.height(a, b);
  ball.position.set(x, h(x, z) + 0.25, z);
  post.position.set(x + 0.9, h(x + 0.9, z) + 1, z);
  chrome.position.set(x - 0.6, h(x - 0.6, z) + 0.15, z);
  focus.set(x, h(x, z) + 0.5, z);
}

const spent = new Map<string, number>(),
  draw = renderer.renderBufferDirect;
renderer.renderBufferDirect = function (view, where, geometry, material, object, group) {
  const before = renderer.info.render.triangles;
  draw.call(renderer, view, where, geometry, material, object, group);
  const name = `${object.name || object.parent?.name || material.name || object.type}${view === camera ? '' : ' (shadow)'}`;
  spent.set(name, (spent.get(name) ?? 0) + renderer.info.render.triangles - before);
};

(window as WorldPage).shoot = (o, w = 960, h = 540) => {
  size(w, h);
  const lift = (p: Rgb): THREE.Vector3 => new THREE.Vector3(p[0], world.ground.height(p[0], p[2]) + p[1], p[2]);
  camera.fov = o.fov ?? 40;
  camera.updateProjectionMatrix();
  camera.position.copy(lift(o.from));
  camera.lookAt(lift(o.to));
  renderer.toneMapping = {
    agx: THREE.AgXToneMapping,
    aces: THREE.ACESFilmicToneMapping,
    neutral: THREE.NeutralToneMapping,
  }[o.tone ?? 'aces'];
  renderer.toneMappingExposure = o.exposure ?? 0.85;
  props.visible = !!o.props;
  if (o.props) put(...o.props);
  else focus.copy(lift([o.to[0], 0.5, o.to[2]]));
  world.clear(!!world.today);
  for (const s of o.steps ?? []) {
    world.step({ ...s, y: world.ground.height(s.x, s.z) });
    if (s.wait) world.update(s.wait, camera, focus, o.radius ?? 3);
  }
  renderer.info.autoReset = false;
  renderer.info.reset();
  spent.clear();
  world.update(o.wait ?? 0, camera, focus, o.radius ?? 3, o.exact);
  renderer.render(scene, camera);
  const picture = renderer.domElement.toDataURL('image/jpeg', 0.9);
  return {
    picture,
    calls: renderer.info.render.calls,
    triangles: renderer.info.render.triangles,
    spent: [...spent].filter((v) => v[1] > 2e4).sort((p, q) => q[1] - p[1]),
  };
};
(window as WorldPage).creep = ({ from, to, look, follow, reach = 2 }, steps, w, h, only) => {
  size(w, h);
  camera.fov = 45;
  camera.updateProjectionMatrix();
  props.visible = false;
  world.clear();
  const gl = renderer.getContext(),
    lift = (p: Rgb): THREE.Vector3 => new THREE.Vector3(p[0], world.ground.height(p[0], p[2]) + p[1], p[2]);
  const a = lift(from),
    b = lift(to),
    at = lift(look),
    end = follow ? at.clone().add(b).sub(a) : at,
    now = new Uint8Array(w * h * 4);
  const across = Math.ceil(w / 16),
    all: Float32Array[] = [],
    aim = new THREE.Vector3();
  let last: Uint8Array | null = null;
  const pictures: string[] = [];
  for (let i = only ? only[0] : 0; i <= (only ? only[1] : steps); i++) {
    camera.position.lerpVectors(a, b, i / steps);
    aim.lerpVectors(at, end, i / steps);
    camera.lookAt(aim);
    focus.copy(aim);
    world.update(0, camera, focus, reach);
    renderer.render(scene, camera);
    if (only) {
      pictures.push(renderer.domElement.toDataURL('image/png'));
      continue;
    }
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, now);
    if (last) {
      const tiles = new Float32Array(across * Math.ceil(h / 16));
      for (let y = 0, o = 0; y < h; y++)
        for (let x = 0; x < w; x++, o += 4)
          tiles[(y >> 4) * across + (x >> 4)] +=
            (Math.abs(now[o] - last[o]) + Math.abs(now[o + 1] - last[o + 1]) + Math.abs(now[o + 2] - last[o + 2])) /
            768;
      all.push(tiles);
    }
    last = now.slice();
  }
  if (only) return pictures;
  const pops: Pop[] = [];
  let usual = 0,
    n = 0;
  for (let i = 1; i < all.length - 1; i++)
    for (let k = 0; k < all[i].length; k++) {
      const jump = all[i][k] - Math.max(all[i - 1][k], all[i + 1][k]);
      usual += all[i][k];
      n++;
      if (jump > 0)
        pops.push({
          jump,
          was: Math.max(all[i - 1][k], all[i + 1][k]),
          i: i + 1,
          x: (k % across) * 16,
          y: h - 16 - Math.floor(k / across) * 16,
        });
    }
  pops.sort((p, q) => q.jump - p.jump);
  return {
    usual: usual / n,
    over: [2, 4, 8].map((v) => pops.filter((p) => p.jump > v).length),
    tiles: n,
    top: pops.slice(0, 5),
  };
};

(window as WorldPage).drive = (o, n = 300) => {
  (window as WorldPage).shoot(o, 320, 180);
  const way = new THREE.Vector3(o.to[0] - o.from[0], 0, o.to[2] - o.from[2]).normalize().multiplyScalar(14 / 60),
    all: number[] = [];
  for (let i = 0; i < n; i++) {
    camera.position.add(way);
    focus.add(way);
    camera.position.y = world.ground.height(camera.position.x, camera.position.z) + o.from[1];
    const t = performance.now();
    world.update(1 / 60, camera, focus, o.radius ?? 6);
    all.push(performance.now() - t);
  }
  all.sort((a, b) => a - b);
  return {
    mean: +(all.reduce((a, b) => a + b) / n).toFixed(2),
    slow: +all[Math.floor(n * 0.98)].toFixed(2),
    worst: +all[n - 1].toFixed(2),
  };
};

(window as WorldPage).time = (o, w, h, frames = 120, without = []) => {
  (window as WorldPage).shoot(o, w, h);
  const gl = renderer.getContext(),
    dot = new Uint8Array(4),
    parts = scene.children.filter((c) => without.includes(c.name) && c.name !== 'sun');
  for (const p of parts) p.visible = false;
  world.sun.light.castShadow = !without.includes('sun');
  const go = (n: number): void => {
    for (let i = 0; i < n; i++) {
      if (!without.includes('update')) world.update(1 / 60, camera, focus, o.radius ?? 3);
      for (const p of parts) p.visible = false;
      renderer.render(scene, camera);
    }
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
  };
  go(20);
  const t = performance.now();
  go(frames);
  const ms = (performance.now() - t) / frames;
  for (const p of parts) p.visible = true;
  world.sun.light.castShadow = true;
  return {
    ms,
    calls: renderer.info.render.calls / (frames + 21),
    triangles: renderer.info.render.triangles / (frames + 21),
  };
};
for (let i = 0; i < 2000 && !world.settled; i++) {
  world.update(0.1, camera, focus, 3);
  await new Promise((r) => setTimeout(r, 20));
}
const settle = async (): Promise<boolean> => {
  for (let i = 0; i < 4000 && !(world.settled && i > 60); i++) {
    world.update(0.1, camera, focus, 3);
    await new Promise((r) => setTimeout(r, 10));
  }
  return world.settled;
};
(window as WorldPage).hour = async (step) => {
  await world.prepareDay(step);
  world.day(step);
  return settle();
};

const seen = new THREE.WebGLRenderTarget(4, 4, {
    type: THREE.FloatType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
  }),
  flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const reads = new THREE.Mesh(
  new THREE.PlaneGeometry(2, 2),
  new THREE.ShaderMaterial({
    uniforms: { uDepth: { value: null } },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader:
      'uniform highp sampler2D uDepth; void main() { gl_FragColor = vec4(texelFetch(uDepth, ivec2(gl_FragCoord.xy), 0).r, 0., 0., 1.); }',
    depthTest: false,
    depthWrite: false,
  }) as Shaded<{ uDepth: THREE.IUniform<THREE.Texture | null> }>,
);
(window as WorldPage).depths = (o, w, h, many = 4000, far = 25) => {
  (window as WorldPage).shoot(o, w, h);
  const deep = new THREE.WebGLRenderTarget(w, h, { depthTexture: new THREE.DepthTexture(w, h, THREE.FloatType) }),
    was = scene.children.filter((c) => c.visible && /pebbles|dust/.test(c.name));
  for (const c of was) c.visible = false;
  const hadProps = props.visible;
  props.visible = false;
  renderer.setRenderTarget(deep);
  renderer.render(scene, camera);
  for (const c of was) c.visible = true;
  props.visible = hadProps;
  seen.setSize(w, h);
  reads.material.uniforms.uDepth.value = deep.depthTexture;
  renderer.setRenderTarget(seen);
  renderer.render(reads, flat);
  renderer.setRenderTarget(null);
  const all = new Float32Array(w * h * 4);
  renderer.readRenderTargetPixels(seen, 0, 0, w, h, all);
  deep.depthTexture!.dispose();
  deep.dispose();
  const p = new THREE.Vector3(),
    n = new THREE.Vector3(),
    soil: Spot[] = [],
    stone: Spot[] = [];
  let s = 11;
  const random = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < many * 20 && soil.length + stone.length < many; k++) {
    const x = Math.floor(random() * w),
      y = Math.floor(random() * h),
      z = all[(y * w + x) * 4];
    if (z >= 1) continue;
    p.set(((x + 0.5) / w) * 2 - 1, ((y + 0.5) / h) * 2 - 1, z * 2 - 1).unproject(camera);
    const d = p.distanceTo(camera.position);
    if (d > far) continue;
    world.ground.normal(p.x, p.z, n, 0.04);
    if (n.y < 0.8) continue;
    const around = [
      [0.06, 0],
      [-0.06, 0],
      [0, 0.06],
      [0, -0.06],
    ].map(([a, b]) => world.ground.height(p.x + a, p.z + b));
    if (Math.max(...around) - Math.min(...around) > 0.12) continue;
    const off = (p.y - world.ground.height(p.x, p.z)) * 1000;
    (world.ground.stone(p.x, p.z) > 0.005 ? stone : soil).push({
      off: Math.abs(off),
      sign: Math.sign(off),
      d: +d.toFixed(1),
      x: +p.x.toFixed(2),
      z: +p.z.toFixed(2),
    });
  }
  const sum = (a: Spot[]): Gaps => {
    a.sort((p, q) => p.off - q.off);
    const at = (f: number): number => +(a[Math.min(a.length - 1, Math.floor(a.length * f))]?.off ?? 0).toFixed(1);
    return {
      n: a.length,
      p50: at(0.5),
      p90: at(0.9),
      p99: at(0.99),
      over20: a.filter((v) => v.off > 20).length,
      worst: a.slice(-3),
    };
  };
  const close = [...soil, ...stone].filter(
    (v) => v.d < 6 || (o.exact && Math.hypot(v.x - focus.x, v.z - focus.z) < o.exact),
  );
  return { close: sum(close), soil: sum(soil), stone: sum(stone) };
};
(window as WorldPage).world = world;
window.ready = `loaded in ${((performance.now() - began) / 1000).toFixed(1)} s`;

const keys = new Set<string>();
let yaw = Math.PI,
  pitch = -0.08;
const place = world.ground.starts[0];
camera.position.set(place.x, world.ground.height(place.x, place.z) + 1.7, place.z);
addEventListener('keydown', (e) => {
  keys.add(e.code);
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('pointermove', (e) => {
  if (e.buttons) {
    yaw -= e.movementX * 0.003;
    pitch -= e.movementY * 0.003;
  }
});
if (!navigator.webdriver) {
  put(place.x + Math.sin(place.heading) * 5, place.z + Math.cos(place.heading) * 5);
  addEventListener('resize', () => size(innerWidth, innerHeight));
  let last = performance.now();
  renderer.setAnimationLoop((t) => {
    const dt = Math.min(0.05, (t - last) / 1000);
    last = t;
    const v = (keys.has('ShiftLeft') ? 12 : 3) * dt,
      f = (keys.has('KeyW') ? v : 0) - (keys.has('KeyS') ? v : 0),
      s = (keys.has('KeyD') ? v : 0) - (keys.has('KeyA') ? v : 0);
    camera.rotation.set(pitch, yaw, 0, 'YXZ');
    camera.position.x += -Math.sin(yaw) * f + Math.cos(yaw) * s;
    camera.position.z += -Math.cos(yaw) * f - Math.sin(yaw) * s;
    camera.position.y = world.ground.height(camera.position.x, camera.position.z) + 1.7;
    world.update(dt, camera, focus, 3);
    renderer.render(scene, camera);
  });
}
