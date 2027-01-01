import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  Matrix4,
  Scene,
  Vector3,
  type Vector4,
  type BufferGeometry,
  type Material,
  type Mesh,
  type Object3D,
} from 'three';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
import { length, makeWorm, spine, type Worm } from '../../src/animal/worm-form.ts';
import { sandPaths } from '../../src/animal/burrow.ts';
import { createWorms, wormRig } from '../../src/animal/worm.ts';
import { createSpray } from '../../src/animal/sand.ts';
import { spray, type Drops } from '../../src/animal/sand-spray.ts';
import { sharedBody } from '../../src/animal/shared.ts';

const file = (name: string) => readFileSync(new URL('../../public/world/' + name, import.meta.url));
const ground = openGround({
  top: file('top.bin'),
  info: JSON.parse(String(file('top.json'))) as GroundInfo,
});
const grown = makeWorm(1);

test('one seeded surface for three Orren, with a complete layout and no collapsed triangles', () => {
  assert.deepEqual(makeWorm(1), grown);
  const { body, joints, laid, plans } = grown;
  assert.equal(plans.length, 3);
  assert.equal(new Set(plans.map((p) => p.skin.base)).size, 3);
  assert.ok(plans[0].scale * length > 100 && plans[1].scale * length > 75);
  assert.equal(joints.length, 6);
  const { position, normal, grain, tone, part, bone, weight, index } = body;
  const n = position.length / 3;
  assert.equal(n, laid.vertices);
  assert.equal(laid.data.length, 4 * n);
  assert.ok(laid.data.every(Number.isFinite));
  assert.ok(index.length < 100000 * 3 && index.every((i) => i < n));
  assert.equal(index.length % 3, 0);
  const p = new Vector3(),
    a = new Vector3(),
    b = new Vector3(),
    direction = new Vector3();
  for (let i = 0; i < index.length; i += 3) {
    p.fromArray(position, index[i] * 3);
    a.fromArray(position, index[i + 1] * 3).sub(p);
    b.fromArray(position, index[i + 2] * 3).sub(p);
    assert.ok(a.cross(b).lengthSq() > 1e-14);
    assert.ok(a.dot(direction.fromArray(normal, index[i] * 3)) > 0);
  }
  assert.ok(bone.every((k) => k < spine + joints.length + 2 * grown.eyes.length));
  for (const array of [tone, part, weight]) {
    assert.equal(array.length, n * 4);
    assert.ok(array.every((x) => x >= 0 && x <= 1));
  }
  for (let i = 0; i < n; i++) {
    for (const array of [grain, normal]) assert.ok(Math.abs(p.fromArray(array, i * 3).length() - 1) < 1e-5);
    const k = i * 4;
    assert.ok(Math.abs(weight[k] + weight[k + 1] + weight[k + 2] + weight[k + 3] - 1) < 1e-6);
  }
  const shared = sharedBody(body);
  assert.ok(shared.wear.span[0] <= -100 && shared.wear.span[1] > 6);
  assert.equal(shared.geometry.attributes.skinIndex.array, bone);
  assert.equal(shared.wear.shades[0].index, shared.geometry.index);
  shared.dispose();
});

test('the worms surface on sand, clear the flight corridor and return to the same holes', () => {
  const p = new Vector3(),
    d = new Vector3(),
    last = new Vector3();
  for (const seed of [1, 2, 3, 4, 121, 140, 251, 578, 5327]) {
    const { events, read, period } = sandPaths(seed, ground);
    const seen = read(15);
    assert.equal(seen.path.index, 0);
    assert.equal(seen.gape, 1);
    seen.path.follow(seen.distance, p, d, seen.age);
    assert.ok(p.y > 26 && Math.abs(Math.atan2(p.x - 3, p.z - 32) - 1.15) < 0.65);
    for (const [i, path] of events.entries()) {
      const { rise, dive, follow, length: arc, index, speed, start, right } = path;
      follow(0, p, d, 0);
      assert.ok(p.distanceTo(rise) < 1e-8 && d.y > 0.85);
      follow(arc, p, d, 0);
      assert.ok(p.distanceTo(dive) < 1e-8 && d.y < -0.85);
      for (const hole of [rise, dive]) {
        for (let x = -8; x <= 8; x++)
          for (let z = -8; z <= 8; z++) {
            if (Math.hypot(x, z) > 8) continue;
            assert.ok(ground.stone(hole.x + x, hole.z + z) < 0.4);
            assert.ok(Math.abs(ground.height(hole.x + x, hole.z + z) - hole.y) < 1);
          }
      }
      for (let j = -30; j < arc * 4 + 30; j++) {
        const s = j / 4;
        follow(s, p, d, 0);
        assert.ok(ground.room(p.x, p.z) > 10);
        assert.ok(Math.abs(right.dot(d)) < 0.8);
        if (s <= 0 || s >= arc) assert.ok(Math.abs(right.dot(d)) < 1e-10);
        if (j > -30) assert.ok(Math.abs(last.distanceTo(p) - 0.25) < 0.002);
        last.copy(p);
        if (s > 12 && s < arc - 12) assert.ok(p.y - ground.height(p.x, p.z) > 8);
        const radial = Math.hypot(p.x, (p.z - 0.32 * 57) / 0.78);
        assert.ok(Math.abs(radial - 57) * 0.78 > 22 || Math.abs(p.y - 14) > 15);
      }
      const tail = start + 11 + (arc + length * grown.plans[index].scale) / speed;
      assert.ok((events[i + 1]?.start ?? period) > tail + 4.6);
      assert.ok(read(tail).gape === 0);
      assert.ok(Math.abs(read(tail).distance - read(tail + 4 * period).distance) < 1e-9);
    }
  }
});

test('the bend travels along the spine while the two holes and the spacing of the armour hold', () => {
  const p = new Vector3(),
    d = new Vector3(),
    last = new Vector3(),
    tangent = new Vector3();
  const ahead = new Vector3(),
    behind = new Vector3(),
    scratch = new Vector3();
  for (const seed of [1, 232, 1643]) {
    const { events, during } = sandPaths(seed, ground);
    for (const path of [...events, ...[0, 1, 2].map((index) => during({ index, age: 0 })!.path)]) {
      const { right, rise, dive, follow, length: arc } = path;
      const step = (grown.plans[path.index].scale * length) / (spine - 1);
      let left = 0,
        rightward = 0;
      for (let age = 0; age <= 14; age += 0.5) {
        for (const hole of [rise, dive]) {
          follow(hole === rise ? 0 : arc, p, d, age);
          assert.ok(p.distanceTo(hole) < 1e-8 && Math.abs(d.dot(right)) < 1e-9);
        }
        let sweep = 0;
        for (let s = 0; s <= arc; s += step) {
          follow(s, p, d, age);
          if (s > 0) {
            assert.ok(Math.abs(p.distanceTo(last) - step) < 0.004);
            assert.ok(tangent.angleTo(d) < 0.18);
          }
          last.copy(p);
          tangent.copy(d);
          follow(s - 0.01, behind, scratch, age);
          follow(s + 0.01, ahead, scratch, age);
          assert.ok(d.dot(ahead.sub(behind).normalize()) > 0.99999);
          sweep = Math.max(sweep, Math.abs(p.sub(rise).dot(right)));
        }
        assert.ok(sweep > 4);
        follow(0.5 * arc, p, d, age);
        const offset = p.sub(rise).dot(right);
        left = Math.min(left, offset);
        rightward = Math.max(rightward, offset);
      }
      assert.ok(left < 0 && rightward > 0);
    }
  }
});

test('late joins reproduce the articulated spine and jaws, with no accumulated pose error', () => {
  const paths = sandPaths(31, ground);
  const p = new Vector3(),
    q = new Vector3(),
    at = new Vector3(),
    direction = new Vector3(),
    m = new Matrix4();
  for (const [i, plan] of grown.plans.entries()) {
    const rig = wormRig(grown.joints, plan.scale, grown.eyes),
      late = wormRig(grown.joints, plan.scale, grown.eyes);
    const { bones, boneInverses } = rig.skeleton,
      start = paths.events[i].start;
    for (const t of [9, 10.6, 11, 12, 15, 18.6, 21.9, 25, 15, 24, 10.1]) {
      const sample = (routes: ReturnType<typeof sandPaths>) =>
        i === 2 ? routes.during({ index: 1, age: t - 11 })! : routes.read(start + t);
      const event = sample(paths);
      rig.pose(event);
      late.pose(sample(sandPaths(31, ground)));
      for (const [idx, bone] of bones.entries()) {
        const frame = bone.matrixWorld;
        assert.deepEqual(frame, late.skeleton.bones[idx].matrixWorld);
        assert.ok(Math.abs(frame.determinant() - plan.scale ** 3) < 1e-6);
        if (idx < spine) {
          const s = (length * idx) / (spine - 1);
          event.path.follow(event.distance - s * plan.scale, at, direction, event.age);
          p.set(0, 0, -s).applyMatrix4(m.multiplyMatrices(frame, boneInverses[idx]));
          assert.ok(p.distanceTo(at) < 1e-9);
          if (idx) assert.ok(Math.abs(p.distanceTo(q) - (plan.scale * length) / (spine - 1)) < 0.01);
          q.copy(p);
        } else if (idx < spine + grown.joints.length) {
          const jaw = grown.joints[idx - spine];
          at.set(Math.cos(jaw.angle) * jaw.radius, Math.sin(jaw.angle) * jaw.radius, jaw.z);
          p.copy(at).applyMatrix4(m.multiplyMatrices(frame, boneInverses[idx]));
          assert.ok(p.distanceTo(at.applyMatrix4(bones[0].matrixWorld)) < 1e-8);
        } else {
          const e = grown.eyes[Math.floor((idx - spine - grown.joints.length) / 2)];
          at.set(e.x, e.y, e.z);
          p.copy(at).applyMatrix4(m.multiplyMatrices(frame, boneInverses[idx]));
          at.applyMatrix4(m.multiplyMatrices(bones[e.seat].matrixWorld, boneInverses[e.seat]));
          assert.ok(p.distanceTo(at) < 1e-8);
          if (event.distance <= 4) assert.equal(rig.head.blink, 0.5);
          if (t === 15) assert.equal(rig.head.blink, 0);
        }
      }
    }
    rig.skeleton.dispose();
    late.skeleton.dispose();
  }
});

test('falling sand leaves the shoulder at release time, including late clods', () => {
  const sprayMesh = createSpray({ uniforms: {}, light: {} }, spray(1));
  const p = new Vector3(),
    d = new Vector3();
  try {
    for (const path of sandPaths(1, ground).events.slice(0, 2)) {
      const scale = grown.plans[path.index].scale;
      const pace = (length * scale) / (path.speed * 7.3);
      sprayMesh.at({ path, age: 3 }, scale);
      const ledges = sprayMesh.mesh.material.uniforms.ledges.value as Vector4[];
      assert.equal(ledges.length, 42);
      for (const [i, point] of ledges.entries()) {
        const s = 6 + 7.5 * (i % 6);
        const when = s / path.speed;
        path.follow(s, p, d, when + Math.floor(i / 6) * 0.8 * pace);
        assert.ok(Math.hypot(point.x - p.x, point.y - p.y, point.z - p.z) < 1e-7);
        assert.equal(point.w, when);
      }
    }
  } finally {
    sprayMesh.dispose();
  }
});

test('dust leads the breach, the heavy spray falls and the tail clears before the next pass', () => {
  const drops = spray(2);
  assert.deepEqual(spray(2), drops);
  assert.notDeepEqual(spray(3), drops);
  const { origin, speed, look } = drops;
  assert.equal(speed.length, origin.length);
  assert.equal(look.length, origin.length);
  const billows = [0, 0],
    grains = [0, 0];
  let start = 0;
  for (let j = 0; j < origin.length; j += 4) {
    const t = origin[j + 2],
      side = origin[j + 3],
      life = speed[j + 3];
    assert.ok(life > 0 && life + t < 13);
    if (side > 1) {
      assert.ok(side <= 7 && t > 0);
      continue;
    }
    if (look[j + 2]) {
      const up = speed[j + 1];
      assert.ok(up * life - 4.905 * life * life < 0);
      grains[side]++;
    } else billows[side]++;
    start = Math.min(t, start);
  }
  assert.ok(start < -2);
  assert.ok(billows.every((n) => n > 100) && grains.every((n) => n > 500));
});

function workerStub(t: TestContext) {
  const previous = globalThis.Worker;
  const counts = { jobs: 0, stopped: 0 };
  globalThis.Worker = class {
    declare onmessage: (event: { data: Worm & { drops: Drops } }) => void;
    postMessage(seed: number) {
      assert.equal(seed, 1);
      counts.jobs++;
      this.onmessage({ data: { ...grown, drops: spray(seed) } });
    }
    terminate() {
      counts.stopped++;
    }
  } as unknown as typeof Worker;
  t.after(() => {
    if (previous === undefined) delete (globalThis as { Worker?: typeof Worker }).Worker;
    else globalThis.Worker = previous;
  });
  return counts;
}

test('partial setup releases live resources if adding any root throws', async (t) => {
  const world = { ground, uniforms: {}, light: {} };
  const worker = workerStub(t);
  for (let fail = 1; fail <= 4; fail++) {
    const scene = new Scene(),
      held = new Set<BufferGeometry | Material>();
    const add = scene.add.bind(scene);
    scene.add = (obj: Object3D) => {
      add(obj);
      obj.traverse((item) => {
        for (const resource of [
          (item as Mesh<BufferGeometry, Material>).geometry,
          (item as Mesh<BufferGeometry, Material>).material,
          item.customDepthMaterial,
        ]) {
          if (!resource || held.has(resource)) continue;
          held.add(resource);
          resource.addEventListener('dispose', () => held.delete(resource));
        }
      });
      if (scene.children.length === fail) throw Error('interrupted while adding root ' + fail);
      return scene;
    };
    await assert.rejects(createWorms({ seed: 1, scene, world }), /interrupted while adding/);
    assert.equal(scene.children.length, 0, 'no orphan at root ' + fail);
    assert.equal(held.size, 0, 'all observed resources released at root ' + fail);
  }
  assert.deepEqual(worker, { jobs: 4, stopped: 4 });
});

test('a single worker serves all three worms, their eyes and their sand through a valley change', async (t) => {
  const scene = new Scene(),
    world = { ground, uniforms: {}, light: {} };
  const worker = workerStub(t);
  const group = await createWorms({ seed: 1, scene, world });
  assert.deepEqual(worker, { jobs: 1, stopped: 1 });
  const [adult, young, visitor] = group.animals,
    { events, period } = sandPaths(1, ground);
  assert.equal(adult.mesh.geometry, young.mesh.geometry);
  assert.equal(visitor.mesh.geometry, adult.mesh.geometry);
  assert.equal(visitor.skin.fits, adult.skin.fits);
  assert.equal(adult.skin.fits, young.skin.fits);
  assert.notEqual(adult.skin.material, young.skin.material);
  assert.notEqual(adult.mesh.skeleton, young.mesh.skeleton);
  const heaps = scene.getObjectsByProperty('name', 'displaced sand') as Mesh<BufferGeometry, Material>[];
  const clouds = scene.getObjectsByProperty('name', 'sand spray') as Mesh<BufferGeometry, Material>[];
  assert.equal(heaps.length, 4);
  const seen = () => group.animals.filter((a) => a.mesh.visible);
  group.at(9);
  assert.equal(seen().length, 0);
  assert.equal(clouds.filter((c) => c.visible).length, 1);
  assert.ok(heaps.every((h) => !h.visible));
  const eye = new Vector3();
  for (const event of [events[0], events[1], events[0]]) {
    group.at(event.start + 15);
    const [a] = seen();
    assert.equal(seen().length, 1);
    assert.equal(a, event.index ? young : adult);
    assert.equal(a.eyes.length, 4);
    scene.updateMatrixWorld();
    for (const e of a.eyes) {
      e.getWorldPosition(eye);
      assert.ok(eye.distanceTo(a.walker.head.base) < 9);
      assert.ok(a.mesh.boundingSphere.containsPoint(eye));
    }
    assert.equal(a.shade.boundingSphere, a.mesh.boundingSphere);
    assert.equal(a.shade.skeleton, a.mesh.skeleton);
    assert.ok(heaps[0].visible && !heaps[1].visible);
    assert.ok(heaps[0].position.distanceTo(event.rise) < 1e-8);
    const down = event.start + 11 + event.length / event.speed;
    group.at(down + 0.23);
    assert.ok(heaps[1].visible);
    assert.ok(heaps[1].position.distanceTo(event.dive) < 1e-8);
  }
  group.at(period - 0.1);
  assert.equal(seen().length, 0);
  assert.ok(clouds.every((c) => !c.visible) && heaps.every((h) => !h.visible));
  const resources = new Set([
    adult.mesh.geometry,
    adult.shade.geometry,
    adult.eyes[0].geometry,
    adult.skin.material,
    young.skin.material,
    adult.skin.eye,
    young.skin.eye,
    visitor.skin.eye,
    visitor.skin.material,
    ...(scene.getObjectsByProperty('name', 'sand spray') as Mesh<BufferGeometry, Material>[]).flatMap((s) => [
      s.geometry,
      s.material,
    ]),
    ...heaps.flatMap((h) => [h.geometry, h.material]),
  ]);
  for (const obj of resources) obj.addEventListener('dispose', () => resources.delete(obj));
  group.dispose();
  assert.equal(resources.size, 0);
  assert.equal(scene.children.length, 0);
  assert.equal(adult.skin.fits.size, 0);
});

test('storm holes are clear of stones, flying animals and simultaneous breaches', () => {
  const d = new Vector3();
  function sweep(path: ReturnType<typeof sandPaths>['events'][number]) {
    const points: Vector3[] = [];
    const tail = length * grown.plans[path.index].scale;
    for (let age = 0; age <= (path.length + tail) / path.speed; age += 1.25) {
      for (let i = 0; i < path.length; i += 2) {
        if (age * path.speed < i || age * path.speed > i + tail) continue;
        const p = new Vector3();
        path.follow(i, p, d, age);
        points.push(p);
      }
    }
    return points;
  }
  for (const seed of [1, 2, 3, 4, 37, 112, 232, 770, 1075, 1500, 1643, 2107]) {
    const { during, events } = sandPaths(seed, ground);
    assert.ok(!during(null));
    const ordinary = events.flatMap(sweep);
    for (const index of [0, 1, 2]) {
      const start = during({ index, age: 0 });
      assert.ok(start);
      const { path } = start;
      assert.equal(path.index, 2);
      assert.ok((path.length + length) / path.speed + 4.6 < 18);
      for (const hole of [path.rise, path.dive]) {
        for (let x = -8; x <= 8; x++)
          for (let z = -8; z <= 8; z++) {
            if (Math.hypot(x, z) > 8) continue;
            assert.ok(ground.stone(hole.x + x, hole.z + z) < 0.4);
            assert.ok(Math.abs(ground.height(hole.x + x, hole.z + z) - hole.y) < 1);
          }
      }
      for (const p of sweep(path)) {
        const radial = Math.hypot(p.x, (p.z - 0.32 * 57) / 0.78);
        assert.ok(Math.abs(radial - 57) * 0.78 > 22 || Math.abs(p.y - 14) > 15);
        assert.ok(ground.room(p.x, p.z) > 10);
        for (const q of ordinary) assert.ok(p.distanceToSquared(q) > 17 * 17);
      }
    }
  }
});

test('a late storm arrival shares the same jaws without removing a regular crossing', async (t) => {
  const scene = new Scene(),
    world = { ground, uniforms: {}, light: {} };
  workerStub(t);
  const group = await createWorms({ seed: 1, scene, world });
  const [adult, , visitor] = group.animals;
  const poses = () => visitor.mesh.skeleton.bones.map((b) => b.matrixWorld.clone());
  try {
    group.at(15, { index: 1, age: -2 });
    assert.ok(adult.mesh.visible && !visitor.mesh.visible);
    assert.equal(group.tremor?.path.index, 2);
    const p = adult.walker.head.base.clone();
    group.at(15, { index: 1, age: 4 });
    assert.ok(adult.mesh.visible && visitor.mesh.visible);
    assert.equal(scene.getObjectsByProperty('name', 'sand spray').filter((m) => m.visible).length, 2);
    assert.deepEqual(adult.walker.head.base, p);
    const pose = poses();
    group.at(15, { index: 2, age: 6 });
    assert.notDeepEqual(pose, poses());
    group.at(15, { index: 1, age: 4 });
    assert.deepEqual(pose, poses());
    group.at(15, null);
    assert.ok(adult.mesh.visible && !visitor.mesh.visible);
    group.at(31, null);
    assert.equal(group.tremor, null);
  } finally {
    group.dispose();
  }
});
