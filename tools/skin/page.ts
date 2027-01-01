import * as T from 'three';
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js';
import { createSkin } from '../../src/skin/index.ts';
import { standIn, eyeStudy } from './body.ts';
import { looks } from './looks.ts';
import { grow } from '../../src/animal/genome.ts';
import { Walker } from '../../src/animal/walker.ts';
import { assemble } from '../../src/animal/assemble.ts';
import { Creature } from '../../src/animal/creature.ts';
import { layOut } from '../../src/skin/fit.ts';
import type { Coat, Form, Grown } from '../../src/animal/types.ts';
import type { Skin, SkinLook } from '../../src/skin/types.ts';
import type { World } from '../../src/world/types.ts';
import type { Stand } from './body.ts';

interface Worn {
  skin: Skin;
  body: Stand;
  look: string;
}

export interface Bench {
  calm: typeof calm;
  wobble: typeof wobble;
  dress: typeof dress;
  shot: typeof shot;
  eye: typeof eye;
  raise: typeof raise;
  visit: typeof visit;
  settle: typeof settle;
  size: typeof size;
  renderer: T.WebGLRenderer;
  scene: T.Scene;
  camera: T.PerspectiveCamera;
  readonly now: Worn | null;
}
export type BenchWindow = typeof window & { bench: Bench };

const renderer = new T.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(innerWidth, innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.62;
document.body.append(renderer.domElement);
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(32, innerWidth / innerHeight, 0.02, 200),
  V = (x?: number, y?: number, z?: number) => new T.Vector3(x, y, z);

const sky = await new HDRLoader().setDataType(T.FloatType).loadAsync(new URL('./sky.hdr', import.meta.url).href);
const { data, width, height } = sky.image as { data: Float32Array; width: number; height: number },
  sun = V(0, 0, 0),
  sunLight = new T.Color(0, 0, 0),
  zenith = new T.Color(0, 0, 0),
  ambient = new T.Color(0, 0, 0);
let top = 0;
for (let y = 0; y < height; y++)
  for (let x = 0; x < width; x++) {
    const i = (y * width + x) * 4,
      theta = ((y + 0.5) / height) * Math.PI,
      phi = ((x + 0.5) / width) * Math.PI * 2,
      area = (((Math.sin(theta) * Math.PI) / height) * Math.PI * 2) / width,
      up = Math.cos(theta),
      l = Math.max(data[i], data[i + 1], data[i + 2]);
    const dir = V(-Math.sin(theta) * Math.cos(phi), up, -Math.sin(theta) * Math.sin(phi)),
      limit = 6;
    if (l > limit) {
      const k = 1 - limit / l;
      sunLight.r += data[i] * k * area;
      sunLight.g += data[i + 1] * k * area;
      sunLight.b += data[i + 2] * k * area;
      sun.addScaledVector(dir, l * area);
      for (let c = 0; c < 3; c++) data[i + c] *= limit / l;
    }
    if (theta < 0.5) {
      zenith.r += data[i] * area;
      zenith.g += data[i + 1] * area;
      zenith.b += data[i + 2] * area;
      top += area;
    }
    if (up > 0) {
      ambient.r += data[i] * area * up;
      ambient.g += data[i + 1] * area * up;
      ambient.b += data[i + 2] * area * up;
    }
  }
sunLight.lerp(new T.Color(1, 1, 1).multiplyScalar(sunLight.r * 0.3 + sunLight.g * 0.6 + sunLight.b * 0.1), 0.3);
sun.normalize();
zenith.multiplyScalar(1 / top);
sky.mapping = T.EquirectangularReflectionMapping;
sky.needsUpdate = true;
scene.environment = sky;
scene.background = sky;
const lamp = new T.DirectionalLight(0xffffff, 1);
lamp.color.copy(sunLight);
lamp.castShadow = true;
lamp.shadow.mapSize.set(4096, 4096);
lamp.shadow.radius = 1.6;
Object.assign(lamp.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 16 });
lamp.shadow.bias = -0.0002;
lamp.shadow.normalBias = 0.012;
const turn = new T.Group();
scene.add(turn, lamp, lamp.target);
const soil = new T.Color(0.27, 0.22, 0.165),
  lit = ambient
    .clone()
    .add(sunLight.clone().multiplyScalar(sun.y))
    .multiplyScalar(1 / Math.PI)
    .multiply(soil);
const light = {
  sunDirection: { value: sun },
  sunColor: { value: sunLight },
  skyColor: { value: zenith },
  groundColor: { value: lit },
  hazeColor: { value: new T.Color(0.7, 0.72, 0.75) },
  hazeDensity: { value: 0.0006 },
};
console.log(
  'sun',
  sun.toArray().map((v) => v.toFixed(2)),
  'irradiance',
  sunLight.toArray().map((v) => v.toFixed(2)),
  'sky',
  ambient.toArray().map((v) => v.toFixed(2)),
  'zenith',
  zenith.toArray().map((v) => v.toFixed(2)),
  'ground',
  lit.toArray().map((v) => v.toFixed(3)),
);
const ground = new T.Mesh(
  new T.PlaneGeometry(300, 300).rotateX(-Math.PI / 2),
  new T.MeshStandardMaterial({ color: soil, roughness: 1 }),
);
ground.receiveShadow = true;
scene.add(ground);
ground.material.onBeforeCompile = (s) => {
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 at;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nat = position;');
  s.fragmentShader = s.fragmentShader
    .replace(
      '#include <common>',
      '#include <common>\nvarying vec3 at; float h21(vec2 p) { return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5); } float vn(vec2 p) { vec2 i = floor(p), f = p - i; f = f * f * (3. - 2. * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + 1.), f.x), f.y); }',
    )
    .replace(
      '#include <color_fragment>',
      'float fw = length(fwidth(at)); diffuseColor.rgb *= .7 + .35 * vn(at.xz * 3.) + .25 * (vn(at.xz * 40.) - .5) * smoothstep(.02, .005, fw) + .3 * (vn(at.xz * 170.) - .5) * smoothstep(.006, .001, fw);',
    );
};

let now: Worn | null = null;
const bodies: { one?: Stand } = {};
function dress(look: string, extra: Partial<SkinLook> = {}) {
  const skinPlan = { ...(looks[look] || looks.elephant), ...extra },
    started = performance.now();
  const skin = createSkin({ plan: { height: 1.15, skin: skinPlan }, light, renderer }),
    made = performance.now();
  if (now) {
    turn.remove(now.body.mesh);
    now.skin.dispose();
  }
  const body = bodies.one || (bodies.one = standIn(skin, skin.eye));
  body.mesh.material = skin.material;
  body.balls.forEach((b) => (b.material = skin.eye));
  body.mesh.customDepthMaterial = undefined;
  const grown = performance.now(),
    f = skin.fit(body.mesh.geometry),
    done = performance.now();
  turn.add(body.mesh);
  now = { skin, body, look };
  return {
    look,
    kind: skin.kind,
    create: Math.round(made - started),
    body: Math.round(grown - made),
    fit: Math.round(done - grown),
    bytes: f.bytes,
    scales: f.body.scales?.many,
    lost: f.body.scales?.lost,
    style: f.body.scales?.style.name,
    vertices: f.body.vertices,
  };
}
const spots: Record<string, [T.Vector3, T.Vector3]> = {
  flank: [V(0.3, 1.2, 0.1), V(1, 0.12, 0.12)],
  back: [V(0.12, 1.47, 0), V(0.55, 0.8, -0.3)],
  shoulder: [V(0.25, 1.1, 0.45), V(1, 0.1, 0.5)],
  knee: [V(0.3, 0.62, 0.5), V(1, 0.1, 0.55)],
  foot: [V(0.27, 0.08, 0.5), V(0.8, 0.35, 1)],
  belly: [V(0.2, 0.92, 0.05), V(1, -0.35, 0.1)],
  head: [V(0.1, 1.58, 1.25), V(1, 0.1, 0.75)],
  eye: [V(0.13, 1.62, 1.215), V(0.86, 0.16, 0.5)],
  ear: [V(0.2, 1.6, 0.95), V(0.35, 0.1, 1)],
  horn: [V(0.2, 1.9, 1.02), V(1, 0.1, 0.6)],
  throat: [V(0.05, 1.25, 0.85), V(1, -0.1, 0.5)],
  whole: [V(0, 1, -0.1), V(1, 0.16, 0.55)],
  front: [V(0, 1.1, 0.3), V(0.35, 0.08, 1)],
};
function shot({
  at = 'whole',
  far = 6,
  sunAt = 60,
  bend = 0,
  jiggle = 0,
  fov = 32,
  exposure,
}: {
  at?: string;
  far?: number;
  sunAt?: number;
  bend?: number;
  jiggle?: number;
  fov?: number;
  exposure?: number;
} = {}) {
  const [point, side] = spots[at],
    { body, skin } = now!;
  const view = side.clone().normalize(),
    want = Math.atan2(sun.x, sun.z) + (sunAt * Math.PI) / 180,
    have = Math.atan2(view.x, view.z);
  turn.rotation.y = want - have;
  for (const l of body.legs) {
    const a = bend * (l.z > 0 ? 1 : -1);
    body.rig[l.hip].rotation.x = -a * 0.9;
    body.rig[l.knee].rotation.x = a * 1.5;
    body.rig[l.ankle].rotation.x = -a * 0.8;
  }
  body.rig[body.B.neck].rotation.x = bend * 0.3;
  turn.updateMatrixWorld(true);
  skin.update(1 / 60, { jiggle: V(0, -jiggle, jiggle * 0.4) });
  const p = body.mesh.geometry.attributes.position,
    q = V(0, 0, 0);
  let near = 9,
    who = 0;
  for (let i = 0; i < p.count; i++) {
    q.fromBufferAttribute(p, i);
    const d = q.distanceToSquared(point);
    if (d < near) {
      near = d;
      who = i;
    }
  }
  body.mesh.skeleton.update();
  body.mesh.getVertexPosition(who, q);
  const target = at === 'whole' || at === 'front' ? turn.localToWorld(point.clone()) : turn.localToWorld(q.clone());
  view.applyAxisAngle(V(0, 1, 0), turn.rotation.y);
  camera.fov = fov;
  camera.aspect = innerWidth / innerHeight;
  camera.position.copy(target).addScaledVector(view, far);
  camera.position.y = Math.max(0.06, camera.position.y);
  camera.near = far * 0.05;
  camera.far = 300;
  camera.lookAt(target);
  camera.updateProjectionMatrix();
  lamp.target.position.set(0, 0.9, 0);
  lamp.position.copy(lamp.target.position).addScaledVector(sun, 8);
  if (exposure) renderer.toneMappingExposure = exposure;
  const t = performance.now();
  renderer.render(scene, camera);
  const gl = renderer.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  return Math.round(performance.now() - t);
}
function size(w: number, h: number) {
  renderer.setSize(w, h);
}
function eye({
  look = 'elephant',
  far = 0.16,
  sunAt = 50,
  yaw = 0,
  pitch = 0,
  gaze = 0,
  extra = {} as Partial<SkinLook>,
} = {}) {
  const plan = { ...looks[look], ...extra };
  plan.grain *= 0.32;
  const skin = createSkin({ plan: { height: 1.15, skin: plan }, light, renderer }),
    study = eyeStudy(skin),
    had = turn.visible;
  turn.visible = false;
  study.group.position.set(0, 2, 0);
  scene.add(study.group);
  study.ball.rotation.set(0, gaze, 0);
  const face = Math.atan2(sun.x, sun.z) + (sunAt * Math.PI) / 180;
  study.group.rotation.set(-pitch, face + yaw, 0, 'YXZ');
  camera.fov = 24;
  camera.aspect = innerWidth / innerHeight;
  camera.near = 0.01;
  camera.far = 300;
  camera.position.set(Math.sin(face) * far, 2, Math.cos(face) * far);
  camera.lookAt(0, 2, 0);
  camera.updateProjectionMatrix();
  const old = { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 16 };
  Object.assign(lamp.shadow.camera, { left: -0.09, right: 0.09, top: 0.09, bottom: -0.09, near: 1, far: 9 });
  lamp.shadow.camera.updateProjectionMatrix();
  lamp.shadow.normalBias = 0.0006;
  lamp.target.position.set(0, 2, 0);
  lamp.position.set(0, 2, 0).addScaledVector(sun, 4);
  renderer.render(scene, camera);
  renderer.render(scene, camera);
  Object.assign(lamp.shadow.camera, old);
  lamp.shadow.camera.updateProjectionMatrix();
  lamp.shadow.normalBias = 0.012;
  scene.remove(study.group);
  turn.visible = had;
  skin.dispose();
  study.lids.geometry.dispose();
}
let animal: Creature | null = null,
  grown: Grown | null = null,
  valley: World | null = null;
function stand(heading: number) {
  if (animal) animal.dispose();
  const place = valley ? { ...valley.ground.starts[0], heading } : { x: 0, z: 0, heading };
  animal = new Creature(grown!, {
    ground: valley ? valley.ground : level,
    scene,
    place,
    skin: createSkin({ plan: grown!.plan, light: valley ? valley.light : light, renderer, laid: grown!.laid }),
  });
}
async function settle() {
  const { createWorld } = await import('../../src/world/index.ts');
  scene.background = null;
  scene.environment = null;
  ground.visible = lamp.visible = false;
  scene.environmentRotation.y = scene.backgroundRotation.y = 0;
  valley = await createWorld({ renderer, scene, camera });
  sun0.copy(valley.sun.direction).normalize();
}
const level = { half: 1e4, height: () => 0, normal: (x: number, z: number, out: T.Vector3) => out.set(0, 1, 0) };
function raise(name: string) {
  const [seed, form, kind] = name.split('.'),
    t0 = performance.now(),
    plan = grow(+seed, form ? { form: form as Form } : {});
  if (kind) plan.skin.kind = kind as Coat;
  const body = assemble(plan, new Walker(plan, level)),
    t1 = performance.now();
  if (now) turn.visible = false;
  const laid = layOut(plan, body),
    t2 = performance.now();
  grown = { plan, body, laid };
  stand(0);
  const { skin } = animal as Creature & { skin: Skin },
    f = skin.fit((animal as Creature & { geometry: T.BufferGeometry }).geometry),
    s = f.body.scales;
  return {
    name,
    form: plan.form,
    kind: skin.kind,
    pattern: plan.skin.pattern,
    height: +plan.height.toFixed(2),
    grain: +plan.skin.grain.toFixed(4),
    assemble: Math.round(t1 - t0),
    layout: Math.round(t2 - t1),
    create: Math.round(performance.now() - t2),
    kB: Math.round(f.bytes / 1024),
    scales: s?.many,
    lost: s?.lost,
    style: s?.style.name,
    vertices: f.body.vertices,
  };
}
const sun0 = sun.clone(),
  ray = new T.Raycaster();
function visit({ at = 'whole', far = 0, sunAt = 60, walk = 0, run = 0, fov = 32 } = {}) {
  const aim = (
    {
      whole: [1, 0.55],
      front: [0.4, 1],
      side: [1, 0.05],
      rear: [0.8, -1],
      back: [0.5, -0.3],
      face: [0.35, 1],
      foot: [0.7, 1],
      tail: [1, -0.4],
    } as Record<string, [number, number]>
  )[at] || [1, 0.4];
  if (valley) {
    const s = Math.atan2(sun0.x, sun0.z) + (sunAt * Math.PI) / 180;
    stand(s - Math.atan2(aim[0], aim[1]));
  }
  const w = animal!.walker,
    plan = animal!.plan,
    H = plan.height,
    D = plan.depth,
    L = plan.head.length;
  w.want.speed = run ? plan.top : walk ? plan.trot : 0;
  w.want.turn = 0;
  const steps = Math.round((run || walk || 0.5) * 60);
  for (let i = 0; i < steps; i++) {
    animal!.update(1 / 60, valley || { step() {} });
    if (valley) valley.update(1 / 60, camera, animal!.focus, animal!.size * 1.15);
  }
  const yaw = w.yaw,
    forward = V(Math.sin(yaw), 0, Math.cos(yaw)),
    left = V(Math.cos(yaw), 0, -Math.sin(yaw)),
    local = (x: number, y: number, z: number) => V(0, y, 0).addScaledVector(left, x).addScaledVector(forward, z);
  const half = Math.floor(w.parts / 2),
    mid = w.spine[half].p.clone(),
    leg = w.legs.findLast((l) => l.side > 0)!,
    head = w.head.base.clone().addScaledVector(w.head.dir, L * 0.45),
    ball = animal!.eyes[0] && V().setFromMatrixPosition(animal!.eyes[0].matrix),
    out = ball && V().setFromMatrixColumn(animal!.eyes[0].matrix, 2).normalize();
  const [p, side] = (
    {
      whole: [animal!.focus.clone(), local(1, 0.16, 0.55)],
      front: [animal!.focus.clone(), local(0.4, 0.1, 1)],
      side: [animal!.focus.clone(), local(1, 0.1, 0.05)],
      rear: [animal!.focus.clone(), local(0.8, 0.4, -1)],
      flank: [mid.clone().add(local(0, -D * 0.1, 0)), local(1, 0.12, 0.12)],
      back: [mid.clone(), local(0.5, 0.8, -0.3)],
      belly: [mid.clone().add(local(0, -D * 0.25, 0)), local(1, -0.45, 0.1)],
      shoulder: [w.spine[w.parts].p.clone().add(local(0, -D * 0.2, 0)), local(1, 0.15, 0.5)],
      neck: [w.neck[1].clone(), local(1, 0.1, 0.4)],
      head: [head, local(1, 0.12, 0.75)],
      face: [head, local(0.35, 0.1, 1)],
      horn: [w.head.base.clone().addScaledVector(w.head.up, L * 0.5), local(1, 0.2, 0.6)],
      knee: [leg.knee.clone(), local(1, 0.1, 0.6)],
      foot: [leg.ball.clone(), local(0.7, 0.5, 1)],
      tail: [w.tail.length ? w.tail[Math.floor(w.tail.length / 3)].p.clone() : mid, local(1, 0.3, -0.4)],
      eye: [
        ball || head,
        out
          ? out
              .clone()
              .multiplyScalar(1)
              .add(local(0, 0.02, 0.12))
          : local(1, 0.1, 0.5),
      ],
    } as Record<string, [T.Vector3, T.Vector3]>
  )[at];
  side.normalize();
  animal!.mesh.skeleton.update();
  scene.updateMatrixWorld(true);
  if (!far) far = ((animal!.size * 1.9) / Math.tan((fov * Math.PI) / 360)) * 0.4;
  else if (!['whole', 'front', 'side', 'rear', 'eye'].includes(at)) {
    animal!.mesh.boundingSphere = null!;
    animal!.mesh.boundingBox = null!;
    ray.set(p.clone().addScaledVector(side, H * 3), side.clone().negate());
    const hit = ray.intersectObject(animal!.mesh, false)[0];
    if (hit) p.copy(hit.point);
  }
  if (valley) {
    camera.fov = fov;
    camera.aspect = innerWidth / innerHeight;
    camera.position.copy(p).addScaledVector(side, far);
    camera.position.y = Math.max(valley.ground.height(camera.position.x, camera.position.z) + 0.06, camera.position.y);
    camera.near = Math.min(0.1, far * 0.05);
    camera.far = 4000;
    camera.lookAt(p);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    valley.update(1 / 60, camera, animal!.focus, animal!.size * 1.15);
    renderer.render(scene, camera);
    return 0;
  }
  const turnBy = Math.atan2(side.x, side.z) - (sunAt * Math.PI) / 180 - Math.atan2(sun0.x, sun0.z);
  sun.copy(sun0).applyAxisAngle(V(0, 1, 0), turnBy);
  scene.environmentRotation.y = scene.backgroundRotation.y = turnBy;
  camera.fov = fov;
  camera.aspect = innerWidth / innerHeight;
  camera.position.copy(p).addScaledVector(side, far);
  camera.position.y = Math.max(0.06, camera.position.y);
  camera.near = Math.min(0.3, far * 0.05);
  camera.far = 400;
  camera.lookAt(p);
  camera.updateProjectionMatrix();
  const r = animal!.size * 1.5;
  lamp.target.position.copy(animal!.focus);
  lamp.position.copy(animal!.focus).addScaledVector(sun, r * 3);
  Object.assign(lamp.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: r * 0.5, far: r * 7 });
  lamp.shadow.camera.updateProjectionMatrix();
  lamp.shadow.normalBias = r * 0.0045;
  renderer.render(scene, camera);
  const t = performance.now();
  renderer.render(scene, camera);
  const gl = renderer.getContext();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  return Math.round(performance.now() - t);
}
function calm() {
  const w = renderer.domElement.width,
    h = renderer.domElement.height,
    gl = renderer.getContext(),
    px = new Uint8Array(w * h * 4),
    ways = [
      [0, 0],
      [0.5, 0],
      [0, 0.5],
      [0.5, 0.5],
      [0.25, 0.75],
      [0.75, 0.25],
      [0.125, 0.375],
      [0.875, 0.625],
    ];
  const measure = () => {
    const sum = new Float32Array(w * h),
      square = new Float32Array(w * h);
    for (const [x, y] of ways) {
      camera.setViewOffset(w, h, x, y, w, h);
      renderer.render(scene, camera);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      for (let i = 0; i < w * h; i++) {
        const v = px[i * 4] * 0.3 + px[i * 4 + 1] * 0.6 + px[i * 4 + 2] * 0.1;
        sum[i] += v;
        square[i] += v * v;
      }
    }
    camera.clearViewOffset();
    return {
      mean: sum.map((v) => v / ways.length),
      off: square.map((v, i) => Math.sqrt(Math.max(0, v / ways.length - (sum[i] / ways.length) ** 2))),
    };
  };
  const skin = measure(),
    own = animal!.mesh.material;
  animal!.mesh.material = new T.MeshStandardMaterial({ color: 0x808080 });
  const plain = measure();
  animal!.mesh.visible = false;
  const none = measure();
  animal!.mesh.visible = true;
  animal!.mesh.material = own;
  const inside: number[] = [];
  for (let i = 0; i < w * h; i++)
    if (Math.abs(plain.mean[i] - none.mean[i]) > 6 && plain.off[i] < 1.5) inside.push(skin.off[i]);
  inside.sort((a, b) => a - b);
  return {
    pixels: inside.length,
    mean: +(inside.reduce((a, b) => a + b, 0) / inside.length).toFixed(2),
    worst: +(inside[Math.floor(inside.length * 0.99)] || 0).toFixed(2),
  };
}
function wobble() {
  const w = renderer.domElement.width,
    h = renderer.domElement.height,
    gl = renderer.getContext(),
    { mesh, skin, plan } = animal!,
    m = mesh.material,
    take = (y: number) => {
      skin.update(0, { jiggle: V(0, y, 0) });
      renderer.render(scene, camera);
      const px = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, px);
      return px;
    };
  m.colorWrite = m.depthWrite = false;
  const a = take(0),
    b = take(-0.12 * plan.height),
    c = take(0);
  m.colorWrite = m.depthWrite = true;
  const differ = (p: Uint8Array, q: Uint8Array) => {
    let n = 0;
    for (let i = 0; i < p.length; i += 4) if (Math.abs(p[i] - q[i]) > 12) n++;
    return n;
  };
  return { changed: differ(a, b), back: differ(a, c) };
}
(window as BenchWindow).bench = {
  calm,
  wobble,
  dress,
  shot,
  eye,
  raise,
  visit,
  settle,
  size,
  renderer,
  scene,
  camera,
  get now() {
    return now;
  },
};
const ask = new URLSearchParams(location.search);
if (ask.has('look')) {
  dress(ask.get('look')!);
  shot({ at: ask.get('at') || 'whole', far: +(ask.get('far') || 5), sunAt: +(ask.get('sun') || 60) });
}
window.ready = true;
