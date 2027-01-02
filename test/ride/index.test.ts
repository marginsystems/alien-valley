import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as T from 'three';
import { createRides } from '../../src/ride/index.ts';
import type { Ride } from '../../src/ride/types.ts';
import type { World } from '../../src/world/types.ts';
import { valley } from '../pod/ground.ts';

const root = new URL('../../public/ride/', import.meta.url);
globalThis.fetch = async (at: unknown) => {
  const b = await readFile(new URL(String(at).replace('./ride/', ''), root));
  return {
    ok: true,
    json: async () => JSON.parse(String(b)) as unknown,
    blob: async () => b,
    arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength),
  } as unknown as Response;
};
globalThis.createImageBitmap = async () => ({ width: 4, height: 4, close() {} });
const ground = valley(),
  scene = new T.Scene(),
  world = {
    ground,
    light: {
      sunColor: { value: new T.Color() },
      skyColor: { value: new T.Color() },
      groundColor: { value: new T.Color() },
    },
    uniforms: { uNow: { value: 0 }, uAir: { value: new T.Vector3(1, 1, 1) } },
  } as unknown as World;
const rides = await createRides({ renderer: {} as T.WebGLRenderer, scene, world, quality: 1 }),
  spot = ground.starts[0],
  camera = new T.PerspectiveCamera(64, 16 / 9);
const at = (r: Ride, x: number, z: number) => {
  const c = Math.cos(r.yaw),
    n = Math.sin(r.yaw),
    a = r.pos.x + x * c + z * n,
    b = r.pos.z - x * n + z * c;
  return new T.Vector3(a, ground.height(a, b), b);
};

test('has the shape SECOND.md asks for', () => {
  const r = rides.add(spot);
  r.update(1 / 60, null);
  for (const k of ['update', 'near', 'seat', 'view', 'keep', 'pack', 'follow', 'sound'] as const)
    assert.equal(typeof r[k], 'function', k);
  assert.ok(r.pos.isVector3);
  assert.ok(Math.hypot(r.pos.x - spot.x, r.pos.z - spot.z) < 0.01);
  assert.ok(Math.abs(r.pos.y - ground.height(spot.x, spot.z)) < 0.6);
  assert.equal(r.speed, 0);
  const p = r.pack();
  assert.ok(p.length <= 12 && p.every(Number.isInteger));
  assert.ok(r.solid.length > 6 && r.solid.every((c) => Number.isFinite(c.x) && Number.isFinite(c.z) && c.r > 0.5));
  assert.ok(r.warm.every((w) => w.object.isObject3D && w.heat >= 0 && w.heat <= 1));
  r.remove();
});
test('one climbs in beside it, not from far, and gets the next free seat', () => {
  const r = rides.add(spot);
  r.update(1 / 60, null);
  for (const side of [-1, 1]) assert.deepEqual(r.near(at(r, side * 3.3, 0)), { seat: 0 });
  assert.deepEqual(r.near(at(r, 3.3, 0), [0, 1]), { seat: 2 });
  assert.equal(r.near(at(r, 3.3, 0), [0, 1, 2, 3]), null);
  assert.equal(r.near(at(r, 9, 0)), null);
  assert.equal(r.near(at(r, 0, 12)), null);
  r.remove();
});
test('every seat has a head in the cabin and a free place to step out', () => {
  const r = rides.add(spot);
  for (const [i, s] of ground.starts.entries()) {
    r.drive.place(s.x, s.z, s.heading + i);
    r.update(1 / 60, null);
    for (let k = 0; k < 4; k++) {
      const { eye, turn, out } = r.seat(k),
        p = new T.Vector3(out.x, ground.height(out.x, out.z), out.z),
        q = p.clone();
      assert.ok(eye.y - r.pos.y > 2.6 && eye.y - r.pos.y < 4.8);
      assert.ok(turn.isQuaternion);
      r.keep(p, 0.35);
      assert.ok(p.distanceTo(q) < 0.05, `seat ${k} steps out into the machine`);
      assert.ok(Number.isFinite(out.heading));
      assert.ok(r.near(p), 'cannot get back in');
    }
  }
  r.remove();
});
test('nobody walks through wheels or belts, everybody under the hull', () => {
  const r = rides.add(spot);
  r.update(1 / 60, null);
  for (const [x, z] of [
    [2.41, 4.27],
    [-2.41, -4.27],
    [1.44, 1.47],
    [2.3, 5.0],
  ]) {
    const p = at(r, x, z),
      q = p.clone();
    r.keep(p, 0.35);
    const d = Math.hypot(p.x - q.x, p.z - q.z);
    assert.ok(d > 0.3 && d < 1.6, `${x} ${z}: pushed ${d.toFixed(2)}`);
    const a = p.clone();
    r.keep(a, 0.35);
    assert.ok(a.distanceTo(p) < 0.02, 'is not pushed out at once');
  }
  const p = at(r, 0, 0),
    q = p.clone();
  r.keep(p, 0.35);
  assert.ok(p.distanceTo(q) < 0.01);
  const above = at(r, 2.41, 4.27);
  above.y += 3;
  const b = above.clone();
  r.keep(above, 0.35);
  assert.ok(above.equals(b));
  r.remove();
});
test('ladder rungs block walkers on both sides and switching cameras always clears the shell', () => {
  const r = rides.add(spot);
  r.update(1 / 60, null);
  for (const side of [-1, 1]) {
    const p = at(r, side * 1.62, 0);
    r.keep(p, 0.32);
    assert.ok(r.to!(p)[0] * side > 2.75);
    assert.equal(r.seat(0, side).side, side);
  }
  for (let i = 0; i < 32; i++) {
    const chase = i % 2 === 0;
    r.view(camera, 1 / 120, { seat: 0, yaw: Math.sin(i), pitch: -0.25, chase });
    assert.equal(r.panes.visible, chase);
    assert.equal(r.cabin.visible, !chase);
    assert.ok(chase ? camera.position.distanceTo(r.pos) > 10 : camera.position.distanceTo(r.seat(0).eye) < 0.05);
  }
  r.leave();
  r.remove();
});

test('the chase camera stays over the ground and never jumps, at any rate', () => {
  for (const dt of [1 / 144, 1 / 60, 1 / 25]) {
    const r = rides.add(spot),
      last = new T.Vector3(),
      way = new T.Vector3(),
      before = new T.Vector3();
    let most = 0;
    for (let t = 0; t < 40; t += dt) {
      r.update(dt, { drive: Math.sin(t * 0.3) > -0.8 ? 1 : -1, steer: Math.sin(t * 0.7) });
      r.view(camera, dt, { seat: 0, yaw: 0, pitch: 0, chase: true });
      const p = camera.position;
      assert.ok(p.y > ground.height(p.x, p.z) + 0.3, `${(p.y - ground.height(p.x, p.z)).toFixed(2)} over the ground`);
      if (t > 1) {
        way.copy(p).sub(last).divideScalar(dt);
        if (t > 1 + 2 * dt) most = Math.max(most, way.distanceTo(before));
        before.copy(way);
      }
      last.copy(p);
    }
    assert.ok(most < 1 + 60 * dt, `changes its speed by ${most.toFixed(1)} m/s in a frame at ${dt.toFixed(3)}`);
    console.log('chase', dt.toFixed(4), most.toFixed(2));
    r.remove();
  }
});
test('the seat view is where the head is and goes along with the machine', () => {
  const r = rides.add(spot);
  for (let i = 0; i < 300; i++) {
    r.update(1 / 60, { drive: 1, steer: 0.3 });
    r.view(camera, 1 / 60, { seat: 0, yaw: 0, pitch: 0, chase: false });
    assert.ok(camera.position.distanceTo(r.seat(0).eye) < 0.12);
  }
  const way = camera.getWorldDirection(new T.Vector3());
  assert.ok(Math.cos(Math.atan2(way.x, way.z) - r.yaw) > Math.cos(0.15));
  assert.equal(r.panes.visible, false);
  r.leave();
  assert.equal(r.panes.visible, true);
  r.remove();
});
test('a second machine follows the first', () => {
  const a = rides.add(spot),
    b = rides.add(spot);
  let p: number[] | null = null;
  for (let i = 0; i < 600; i++) {
    world.uniforms.uNow.value += 1 / 60;
    a.update(1 / 60, { drive: 1, steer: Math.sin(i / 70), lamps: true });
    if (i % 6 === 0) p = a.pack();
    b.follow(p!, 1 / 60);
  }
  assert.ok(a.pos.distanceTo(b.pos) < 4 && a.pos.distanceTo(new T.Vector3(spot.x, a.pos.y, spot.z)) > 12);
  assert.ok(b.lit && b.speed > 3);
  assert.ok(b.warm[0].heat > 0.3);
  assert.equal(a.body.geometry, b.body.geometry);
  a.remove();
  b.remove();
});
test('shadow proxy skips the main colour pass and restores for contact and shadow passes', () => {
  const r = rides.add(spot);
  const shadow = r.group.getObjectByName('ride shadow') as T.SkinnedMesh;
  const g = shadow.geometry;
  const renderer = {} as T.WebGLRenderer;
  const camera = new T.PerspectiveCamera();
  shadow.onBeforeRender(renderer, scene, camera, g, shadow.material as T.Material, null!);
  assert.equal(g.drawRange.count, 0);
  const contact = new T.MeshBasicMaterial({ name: 'valley contact' });
  shadow.onBeforeRender(renderer, scene, camera, g, contact, null!);
  assert.equal(g.drawRange.count, Infinity);
  shadow.onBeforeRender(renderer, scene, camera, g, shadow.material as T.Material, null!);
  assert.equal(g.drawRange.count, 0);
  shadow.onBeforeShadow(renderer, scene, camera, camera, g, shadow.material as T.Material, null!);
  assert.equal(g.drawRange.count, Infinity);
  contact.dispose();
  r.remove();
});
test('leaves nothing behind', () => {
  rides.add(spot);
  rides.dispose();
  assert.equal(scene.children.length, 0);
});
