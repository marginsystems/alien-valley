import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Matrix4, Scene, Vector3, type BufferGeometry, type Material, type Mesh, type Object3D } from 'three';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
import { length, makeWorm, spine, type Worm } from '../../src/animal/worm-form.ts';
import { sandPaths } from '../../src/animal/burrow.ts';
import { createWorms, wormRig } from '../../src/animal/worm.ts';
import { spray, type Drops } from '../../src/animal/sand-spray.ts';
import { sharedBody } from '../../src/animal/shared.ts';

const file = (name: string) => readFileSync(new URL('../../public/world/' + name, import.meta.url));
const ground = openGround({
  top: file('top.bin'),
  info: JSON.parse(String(file('top.json'))) as GroundInfo,
});
const grown = makeWorm(1);

test('one seeded surface for the two Orren, with a complete layout and no collapsed triangles', () => {
  assert.deepEqual(makeWorm(1), grown);
  const { body, joints, laid, plans } = grown;
  assert.notEqual(plans[0].skin.base, plans[1].skin.base);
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
    seen.path.follow(seen.distance, p, d);
    assert.ok(p.y > 26 && Math.abs(Math.atan2(p.x - 3, p.z - 32) - 1.15) < 0.65);
    for (const [i, path] of events.entries()) {
      const { rise, dive, follow, length: arc, index, speed, start, right } = path;
      follow(0, p, d);
      assert.ok(p.distanceTo(rise) < 1e-8 && d.y > 0.85);
      follow(arc, p, d);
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
        follow(s, p, d);
        assert.ok(ground.room(p.x, p.z) > 10);
        assert.ok(Math.abs(right.dot(d)) < 1e-10);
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
      const event = paths.read(start + t);
      rig.pose(event);
      late.pose(sandPaths(31, ground).read(start + t));
      for (const [idx, bone] of bones.entries()) {
        const frame = bone.matrixWorld;
        assert.deepEqual(frame, late.skeleton.bones[idx].matrixWorld);
        assert.ok(Math.abs(frame.determinant() - plan.scale ** 3) < 1e-6);
        if (idx < spine) {
          const s = (length * idx) / (spine - 1);
          event.path.follow(event.distance - s * plan.scale, at, direction);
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
  for (let fail = 1; fail <= 3; fail++) {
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
  assert.deepEqual(worker, { jobs: 3, stopped: 3 });
});

test('a single worker serves both worms, their eyes and their sand through a valley change', async (t) => {
  const scene = new Scene(),
    world = { ground, uniforms: {}, light: {} };
  const worker = workerStub(t);
  const group = await createWorms({ seed: 1, scene, world });
  assert.deepEqual(worker, { jobs: 1, stopped: 1 });
  const [adult, young] = group.animals,
    { events, period } = sandPaths(1, ground);
  assert.equal(adult.mesh.geometry, young.mesh.geometry);
  assert.equal(adult.skin.fits, young.skin.fits);
  assert.notEqual(adult.skin.material, young.skin.material);
  assert.notEqual(adult.mesh.skeleton, young.mesh.skeleton);
  const heaps = scene.getObjectsByProperty('name', 'displaced sand') as Mesh<BufferGeometry, Material>[];
  const cloud = scene.getObjectByName('sand spray') as Mesh<BufferGeometry, Material>;
  assert.equal(heaps.length, 2);
  const seen = () => group.animals.filter((a) => a.mesh.visible);
  group.at(9);
  assert.equal(seen().length, 0);
  assert.ok(cloud.visible && heaps.every((h) => !h.visible));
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
  assert.ok(!cloud.visible && heaps.every((h) => !h.visible));
  const resources = new Set([
    adult.mesh.geometry,
    adult.shade.geometry,
    adult.eyes[0].geometry,
    adult.skin.material,
    young.skin.material,
    adult.skin.eye,
    young.skin.eye,
    cloud.geometry,
    cloud.material,
    ...heaps.flatMap((h) => [h.geometry, h.material]),
  ]);
  for (const obj of resources) obj.addEventListener('dispose', () => resources.delete(obj));
  group.dispose();
  assert.equal(resources.size, 0);
  assert.equal(scene.children.length, 0);
  assert.equal(adult.skin.fits.size, 0);
});
