import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
import { Vector3 } from 'three';
import { makeFlier } from '../../src/animal/flight-form.ts';
import { flightPath } from '../../src/animal/flight.ts';

test('the entire flock shares one seeded body and six bones', () => {
  const flier = makeFlier(82);
  assert.deepEqual(makeFlier(82), flier);
  const { position, index, normal, grain, bone, weight, tone, part } = flier.body;
  const n = position.length / 3;
  assert.ok(index.length < 14000 * 3 && index.every((i) => i < n));
  assert.ok(position.every(Number.isFinite));
  assert.ok(bone.every((i) => i < 6));
  for (const a of [tone, part, bone, weight]) assert.equal(a.length, n * 4);
  for (const a of [weight, tone, part]) assert.ok(a.every((w) => w >= 0 && w <= 1));
  for (let i = 0; i < n; i++) {
    const k = i * 4;
    assert.ok(Math.abs(weight[k] + weight[k + 1] + weight[k + 2] + weight[k + 3] - 1) < 1e-6);
    for (const v of [normal, grain]) assert.ok(Math.abs(new Vector3().fromArray(v, i * 3).length() - 1) < 1e-5);
  }
});

test('wingbeats and positions repeat for late arrivals and the formation stays apart', () => {
  const ground = { half: 60, height: (x: number, z: number) => 2 * Math.sin(0.3 * x) + Math.cos(z) };
  const run = flightPath(34, ground),
    late = flightPath(34, ground);
  const birds = Array.from({ length: 5 }, () => new Vector3());
  const compare = new Vector3();
  for (let frame = 0; frame < 3600; frame++) {
    const t = frame / 60;
    birds.forEach((p, i) => {
      const pose = run(t, i, p);
      if (frame % 137 === 0) {
        assert.deepEqual(pose, late(t, i, compare));
        assert.deepEqual(p, compare);
      }
      assert.ok(p.y > ground.height(p.x, p.z) + 4);
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) < ground.half - 2);
      for (let j = 0; j < i; j++) assert.ok(p.distanceTo(birds[j]) > 4);
    });
  }
});

test('each flier faces along its path as the formation opens and closes', () => {
  const before = new Vector3(),
    after = new Vector3(),
    centre = new Vector3(),
    dt = 0.001;
  for (const seed of [12, 34, 82, 111]) {
    const pose = flightPath(seed, { half: 224, height: () => 0 });
    for (let t = 0; t < 40; t += 0.2)
      for (let i = 0; i < 5; i++) {
        const a = pose(t - dt, i, before),
          b = pose(t + dt, i, after);
        const { speed, turn, heading, bank } = pose(t, i, centre);
        const { x, z } = after.sub(before).divideScalar(2 * dt);
        assert.ok(Math.abs(x - speed * Math.sin(heading)) < 1e-5);
        assert.ok(Math.abs(z - speed * Math.cos(heading)) < 1e-5);
        assert.ok(Math.abs(turn - Math.sin(b.heading - a.heading) / (2 * dt)) < 1e-5);
        assert.ok(Math.abs(Math.tan(bank) * 9.81 + speed * turn) < 1e-5);
      }
  }
});

test('five birds cross the view from the pod and clear the scanned rock tops in all four valleys', () => {
  const file = (name: string) => readFileSync(new URL('../../public/world/' + name, import.meta.url));
  const ground = openGround({
    top: file('top.bin'),
    info: JSON.parse(String(file('top.json'))) as GroundInfo,
  });
  const eye = new Vector3(3, ground.height(3, 32) + 1.7, 32),
    p = new Vector3();
  const colours = new Set();
  for (let seed = 1; seed <= 4; seed++) {
    const pose = flightPath(seed, ground);
    const { plan, eyes, face } = makeFlier(seed);
    colours.add(plan.skin.base);
    assert.equal(plan.skin.surface, 'feathers');
    assert.equal(face.orbits[0][0], eyes[0].x / plan.head.length);
    let seen = 0;
    for (let f = 0; f < 1200; f++) {
      let inFrame = 0;
      for (let bird = 0; bird < 5; bird++) {
        const { heading, bank } = pose(f / 24, bird, p);
        for (let span = -2; span <= 2; span++) {
          const wing = span * Math.cos(bank);
          const floor = ground.height(p.x + wing * Math.cos(heading), p.z - wing * Math.sin(heading));
          assert.ok(p.y + span * Math.sin(bank) > floor + 3);
        }
        p.sub(eye);
        if (Math.abs(Math.atan2(p.x, p.z) - 1.15) < Math.PI / 4 && Math.atan2(p.y, Math.hypot(p.x, p.z)) < 0.515)
          inFrame++;
      }
      if (inFrame === 5 && f < 240) seen++;
    }
    assert.ok(seen > 24 * 3);
  }
  assert.equal(colours.size, 4);
});
