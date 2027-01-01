import * as T from 'three';
import { createSkin } from '../skin/index.ts';
import { clamp, smooth } from './random.ts';
import { growShared, sharedBody } from './shared.ts';
import { length, spine } from './worm-form.ts';
import { sandPaths } from './burrow.ts';
import { createScree } from './scree.ts';
import { createSpray } from './sand.ts';
import type { Skin } from '../skin/types.ts';
import type { SandEvent, Wave } from './burrow.ts';
import type { Drops } from './sand-spray.ts';
import type { WildAnimal, WildGroup, WildHead, WildOptions } from './types.ts';
import type { Jaw, Worm, WormEye, WormPlan } from './worm-form.ts';

interface Hinge {
  bone: T.Bone;
  pivot: T.Vector3;
  axis: T.Vector3;
  swing: number;
}
interface Lid extends Hinge {
  seat: T.Bone;
}
export interface Orren extends WildAnimal {
  plan: WormPlan;
  position(event: SandEvent): void;
}
export interface WormRig {
  skeleton: T.Skeleton;
  pose(event: SandEvent): void;
  head: WildHead;
  sphere: T.Sphere;
}
export interface Burrow extends WildGroup {
  animals: Orren[];
}

const step = length / (spine - 1);

export function wormRig(joints: Jaw[], scale: number, eyes: WormEye[]): WormRig {
  const bones: T.Bone[] = [],
    inverses: T.Matrix4[] = [],
    jaws: Hinge[] = [],
    lids: Lid[] = [];
  for (let i = 0; i < spine; i++) {
    bones.push(new T.Bone());
    inverses.push(new T.Matrix4().makeTranslation(0, 0, step * i));
  }
  for (const { angle, radius, z, swing } of joints) {
    const c = Math.cos(angle),
      s = Math.sin(angle),
      bone = new T.Bone();
    const pivot = new T.Vector3(c * radius, s * radius, z);
    bones.push(bone);
    inverses.push(new T.Matrix4().makeTranslation(-pivot.x, -pivot.y, -pivot.z));
    jaws.push({ bone, pivot, axis: new T.Vector3(-s, c, 0), swing });
  }
  for (const eye of eyes) {
    const axis = new T.Vector3().fromArray(eye.across);
    const pivot = new T.Vector3(eye.x, eye.y, eye.z + step * eye.seat);
    for (const swing of [0.738, -0.66]) {
      const bone = new T.Bone();
      bones.push(bone);
      inverses.push(new T.Matrix4().makeTranslation(-eye.x, -eye.y, -eye.z));
      lids.push({ bone, pivot, axis, swing, seat: bones[eye.seat] });
    }
  }
  const skeleton = new T.Skeleton(bones, inverses);
  const x = new T.Vector3(),
    y = new T.Vector3(),
    z = new T.Vector3(),
    p = new T.Vector3();
  const size = new T.Vector3(scale, scale, scale);
  const head: WildHead = { base: new T.Vector3(), dir: new T.Vector3() };
  const sphere = new T.Sphere();

  function pose({ path, age, distance, gape }: SandEvent) {
    const lo = clamp(distance - length * scale, 0, path.length),
      hi = clamp(distance, 0, path.length);
    path.follow((lo + hi) / 2, sphere.center, z, age);
    sphere.radius = (hi - lo) * 0.5 + 14;
    for (let i = 0; i < spine; i++) {
      path.follow(distance - i * step * scale, p, z, age);
      const roll = 0.18 * Math.sin(age * 1.13 - i * 0.193) + 0.075 * Math.sin(0.67 * age + 0.24 * i);
      const bank = path.right.dot(z);
      x.copy(path.right)
        .addScaledVector(z, -bank)
        .normalize()
        .applyAxisAngle(z, roll + 0.39 * bank);
      y.crossVectors(z, x).normalize();
      bones[i].matrixWorld.makeBasis(x, y, z).scale(size).setPosition(p);
      if (!i) {
        head.dir.copy(z);
        head.base.copy(p).addScaledVector(z, -4.3 * scale);
      }
    }
    for (const { bone, pivot, axis, swing } of jaws) {
      const flex = 1 + 0.048 * Math.sin(3.4 * age + axis.y * 1.6 + axis.x);
      bone.matrixWorld
        .makeRotationAxis(axis, swing * gape * flex)
        .setPosition(pivot)
        .premultiply(bones[0].matrixWorld);
    }
    const open = smooth(6, 14, distance) * smooth(4, 14, path.length - distance);
    head.blink = 0.5 * (1 - open);
    for (const { bone, pivot, axis, swing, seat } of lids) {
      bone.matrixWorld
        .makeRotationAxis(axis, swing * (1 - open))
        .setPosition(pivot)
        .premultiply(seat.matrixWorld);
    }
  }
  return { skeleton, pose, head, sphere };
}

export async function createWorms({ seed, scene, world, renderer, camera, signal }: WildOptions): Promise<Burrow> {
  const worker = new Worker(new URL('./worm-worker.ts', import.meta.url), { type: 'module' });
  const { body, plans, joints, eyes, laid, drops } = await growShared<Worm & { drops: Drops }>(worker, seed, signal);
  const shared = sharedBody(body),
    paths = sandPaths(seed, world.ground);
  const ball = new T.SphereGeometry(1, 24, 16);
  const dust = new T.Group();
  function plume() {
    const group = new T.Group(),
      spray = createSpray(world, drops),
      sand = createScree(world, group);
    group.add(spray.mesh);
    dust.add(group);
    return {
      group,
      spray,
      sand,
      dispose() {
        spray.dispose();
        sand.dispose();
      },
    };
  }
  const fair = plume(),
    gale = plume();
  gale.group.visible = false;
  const skins: Skin[] = [],
    animals: Orren[] = [],
    bodies: T.SkinnedMesh[] = [];
  function dispose() {
    for (const mesh of bodies) {
      mesh.removeFromParent();
      mesh.skeleton.dispose();
    }
    for (const skin of skins) skin.dispose();
    ball.dispose();
    shared.dispose();
    dust.removeFromParent();
    fair.dispose();
    gale.dispose();
  }
  try {
    const base = createSkin({ plan: plans[0], renderer, light: world.light, laid });
    skins.push(base);
    base.ready(shared.geometry);
    scene.add(dust);
    if (renderer && camera) {
      const hidden: T.Object3D[] = [];
      dust.traverse((o) => {
        if (!o.visible) {
          hidden.push(o);
          o.visible = true;
        }
      });
      const compiled = renderer.compileAsync(dust, camera, scene);
      for (const o of hidden) o.visible = false;
      dust.visible = false;
      void compiled.catch(() => {}).then(() => (dust.visible = true));
    }
    plans.forEach((plan, i) => {
      const skin = i ? createSkin({ plan, renderer, light: world.light, twin: base }) : base;
      if (i) skins.push(skin);
      const mesh = new T.SkinnedMesh(shared.geometry, skin.material),
        rig = wormRig(joints, plan.scale, eyes);
      mesh.name = plan.name;
      mesh.bind(rig.skeleton, new T.Matrix4());
      bodies.push(mesh);
      mesh.boundingSphere = rig.sphere;
      mesh.receiveShadow = true;
      mesh.visible = false;
      const shade = shared.shadowFor(mesh, skin);
      const sockets = eyes.map(({ x, y, z, radius, axis, seat }) => {
        const eye = new T.Mesh(ball, skin.eye);
        const rest = new T.Matrix4().lookAt(new T.Vector3().fromArray(axis), new T.Vector3(), eye.up);
        rest.scale(new T.Vector3(radius, radius, radius)).setPosition(x, y, z + seat * step);
        eye.matrixAutoUpdate = false;
        mesh.add(eye);
        return { eye, rest, seat: rig.skeleton.bones[seat] };
      });
      scene.add(mesh);
      const walker = { head: rig.head, v: 0, w: 0 };
      animals.push({
        group: mesh,
        mesh,
        shade,
        eyes: sockets.map((o) => o.eye),
        skin,
        plan,
        walker,
        wear: shared.wear,
        focus: rig.sphere.center,
        size: 0,
        position(event) {
          rig.pose(event);
          this.size = rig.sphere.radius;
          walker.v = event.path.speed;
          skin.update(0, { blink: rig.head.blink });
          for (const { eye, rest, seat } of sockets) eye.matrix.multiplyMatrices(seat.matrixWorld, rest);
        },
      });
    });
  } catch (e) {
    dispose();
    throw e;
  }

  function place(event: SandEvent | null, plume: typeof fair) {
    plume.group.visible = !!event;
    if (!event) return;
    const { path, distance } = event;
    const a = animals[path.index],
      scale = a.plan.scale;
    if (distance >= -13 && distance <= path.length + length * scale + 12) {
      a.mesh.visible = true;
      a.position(event);
    }
    plume.spray.at(event, scale);
    plume.sand.at(event, scale, (length * scale) / path.speed);
  }
  const near = (e: SandEvent | null) => e && e.age >= -3 && e.age < 4.6;
  let tremor: SandEvent | null = null;
  function at(seconds: number, wave?: Wave | null) {
    const regular = paths.read(seconds),
      visitor = paths.during(wave);
    for (const a of animals) a.mesh.visible = false;
    place(regular, fair);
    place(visitor, gale);
    tremor = near(visitor) ? visitor : near(regular) ? regular : null;
  }
  return {
    animals,
    at,
    dispose,
    get tremor() {
      return tremor;
    },
  };
}
