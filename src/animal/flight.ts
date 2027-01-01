import * as T from 'three';
import { seeded, smooth } from './random.ts';
import { createSkin } from '../skin/index.ts';
import { growShared, sharedBody } from './shared.ts';
import type { Laid } from '../skin/types.ts';
import type { Flier } from './flight-form.ts';
import type { Land, WildAnimal, WildGroup, WildOptions, WildWalker } from './types.ts';

export interface Stroke {
  speed: number;
  turn: number;
  heading: number;
  pitch: number;
  bank: number;
  stroke: number;
  wrist: number;
  sweep: number;
  twist: number;
  tail: number;
}
export type FlightPath = (t: number, i: number, out: T.Vector3) => Stroke;
export interface Bird extends WildAnimal {
  bones: T.Bone[];
}
export interface Flock extends WildGroup {
  animals: Bird[];
}

const tau = 2 * Math.PI;
export function flightPath(seed: number, ground: Land): FlightPath {
  const r = seeded(seed ^ 0x440bb1),
    sign = r.chance(0.5) ? 1 : -1;
  const radius = Math.min(57, 0.56 * ground.half!),
    speed = r.range(9.6, 11.2),
    rate = (sign * speed) / radius;
  const offsetZ = 0.32 * radius,
    start = r.range(0.61, 0.74) - rate * r.range(4.6, 5.6);
  const phases = Array.from({ length: 5 }, () => r.range(0, tau));
  let floor = -Infinity;
  for (let i = 0; i < 360; i++) {
    const a = (i * tau) / 360;
    for (let offset = -12; offset <= 12; offset += 1.5) {
      floor = Math.max(
        floor,
        ground.height((radius + offset) * Math.sin(a), offsetZ + (0.78 * radius + offset) * Math.cos(a)),
      );
    }
  }

  return function pose(t, i, out) {
    const rank = Math.ceil(i / 2),
      wing = i % 2 ? 1 : -1,
      phase = phases[i];
    const lag = t * 0.59 + phase,
      delay = rank * (0.46 + 0.065 * Math.sin(lag));
    const a = start + (t - delay) * rate,
      sa = Math.sin(a),
      ca = Math.cos(a);
    const pace = rate * (1 - rank * 0.065 * 0.59 * Math.cos(lag));
    const lane = rank * wing * (4.25 + 0.42 * Math.sin(2 * a));
    const rx = radius + lane,
      rz = 0.78 * radius + lane;
    const spread = rank * wing * 0.84 * Math.cos(2 * a),
      bend = -rank * wing * 1.68 * Math.sin(2 * a);
    const dx = rx * ca + spread * sa,
      dz = -rz * sa + spread * ca;
    const ddx = (bend - rx) * sa + 2 * spread * ca,
      ddz = (bend - rz) * ca - 2 * spread * sa;
    const length = Math.hypot(dx, dz),
      v = Math.abs(pace) * length;
    const turn = (pace * (dz * ddx - dx * ddz)) / (length * length);
    const lift = 0.5 + 0.5 * Math.sin(3 * a + 0.8),
      effort = smooth(0.24, 0.78, lift);
    const beat = t * (10.4 + 0.08 * phase) + phase;
    const climb = 0.31 * t + phases[0];
    out.set(
      rx * sa,
      floor +
        8.8 +
        2.4 * Math.sin(2 * a) +
        1.51 * Math.sin(climb) +
        0.49 * Math.sin(t + phase) -
        0.055 * effort * Math.sin(beat),
      offsetZ + rz * ca,
    );
    return {
      speed: v,
      turn,
      heading: Math.atan2(dx * sign, dz * sign),
      pitch: Math.atan2(4.8 * pace * Math.cos(2 * a) + 0.4681 * Math.cos(climb) + 0.49 * Math.cos(t + phase), v),
      bank: -Math.atan2(v * turn, 9.81),
      stroke: 0.13 + effort * 0.58 * Math.sin(beat),
      wrist: -0.16 + effort * (0.34 * Math.sin(beat - 1.3) - 0.2),
      sweep: 0.012 + 0.23 * effort * smooth(-0.5, 0.98, Math.cos(beat)),
      twist: 0.065 + 0.21 * effort * Math.cos(beat - 0.64),
      tail: 0.09 * Math.sin(t * 2 + phase) + 0.08 * effort * Math.sin(beat - 1.9),
    };
  };
}

function rig(mesh: T.SkinnedMesh) {
  const root = new T.Bone(),
    bones = [root];
  mesh.add(root);
  for (const side of [1, -1]) {
    const shoulder = new T.Bone(),
      wrist = new T.Bone();
    shoulder.position.x = side * 0.12;
    wrist.position.x = side * 0.83;
    root.add(shoulder);
    shoulder.add(wrist);
    bones.push(shoulder, wrist);
  }
  const tail = new T.Bone();
  tail.position.z = -0.42;
  root.add(tail);
  bones.push(tail);
  mesh.updateMatrixWorld(true);
  mesh.bind(new T.Skeleton(bones));
  return bones;
}

export async function createFlock({ seed, scene, world, renderer, signal }: WildOptions): Promise<Flock> {
  const worker = new Worker(new URL('./flight-worker.ts', import.meta.url), { type: 'module' });
  const { body, plan, eyes, face, laid } = await growShared<Flier & { laid: Laid }>(worker, seed, signal);
  const pose = flightPath(seed, world.ground);
  const shared = sharedBody(body),
    { geometry, wear } = shared;
  const base = createSkin({ plan, renderer, light: world.light, laid });
  base.fit(geometry);
  const ball = new T.SphereGeometry(1, 24, 16);
  const animals = Array.from({ length: 5 }, (_, i): Bird => {
    const skin = i ? createSkin({ plan, renderer, light: world.light, twin: base }) : base;
    skin.face(face);
    const mesh = new T.SkinnedMesh(geometry, skin.material),
      bones = rig(mesh);
    mesh.name = plan.name;
    mesh.boundingSphere = new T.Sphere(new T.Vector3(), 2.6);
    mesh.receiveShadow = true;
    const shade = shared.shadowFor(mesh, skin);
    const pupils = eyes.map(({ x, y, z, radius }) => {
      const eye = new T.Mesh(ball, skin.eye);
      eye.position.set(x, y, z);
      eye.scale.setScalar(radius);
      eye.rotation.y = Math.sign(x) * 1.11;
      mesh.add(eye);
      return eye;
    });
    scene.add(mesh);
    const walker = { head: { base: new T.Vector3(), dir: new T.Vector3() } } as WildWalker;
    return { mesh, group: mesh, eyes: pupils, shade, focus: mesh.position, size: 2.6, plan, walker, wear, skin, bones };
  });
  function at(seconds: number) {
    for (let i = 0; i < animals.length; i++) {
      const { mesh, bones, walker } = animals[i];
      const p = pose(seconds, i, mesh.position);
      mesh.rotation.set(-p.pitch, p.heading, p.bank, 'YXZ');
      walker.v = p.speed;
      walker.w = p.turn;
      walker.head.dir.set(0, 0, 1).applyQuaternion(mesh.quaternion);
      walker.head.base.set(0, 0.06, 0.32).applyQuaternion(mesh.quaternion).add(mesh.position);
      bones[1].rotation.z = p.stroke;
      bones[2].rotation.set(p.twist, p.sweep, p.wrist, 'ZYX');
      bones[3].rotation.z = -p.stroke;
      bones[4].rotation.set(p.twist, -p.sweep, -p.wrist, 'ZYX');
      bones[5].rotation.x = p.tail;
    }
  }
  at(0);
  return {
    animals,
    at,
    dispose() {
      for (const { mesh, skin } of animals) {
        scene.remove(mesh);
        mesh.skeleton.dispose();
        skin.dispose();
      }
      ball.dispose();
      shared.dispose();
    },
  };
}
