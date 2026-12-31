import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {makeFlier} from '../../src/animal/flight-form.js'
import {flightPath} from '../../src/animal/flight.js'

test('the entire flock shares one seeded body and six bones', () => {
  const flier = makeFlier(82)
  assert.deepEqual(makeFlier(82), flier)
  const {position, index, normal, grain, bone, weight, tone, part} = flier.body
  const n = position.length / 3
  assert.ok(index.length < 14000 * 3 && index.every(i => i < n))
  assert.ok(position.every(Number.isFinite))
  assert.ok(bone.every(i => i < 6))
  for (const a of [tone, part, bone, weight]) assert.equal(a.length, n * 4)
  for (const a of [weight, tone, part]) assert.ok(a.every(w => w >= 0 && w <= 1))
  for (let i = 0; i < n; i++) {
    const k = i * 4
    assert.ok(Math.abs(weight[k] + weight[k + 1] + weight[k + 2] + weight[k + 3] - 1) < 1e-6)
    for (const v of [normal, grain]) assert.ok(Math.abs(new Vector3().fromArray(v, i * 3).length() - 1) < 1e-5)
  }
})

test('wingbeats and positions repeat for late arrivals and the formation stays apart', () => {
  const ground = {half: 60, height: (x, z) => 2 * Math.sin(.3 * x) + Math.cos(z)}
  const run = flightPath(34, ground), late = flightPath(34, ground)
  const birds = Array.from({length: 5}, () => new Vector3())
  const compare = new Vector3()
  for (let frame = 0; frame < 3600; frame++) {
    const t = frame / 60
    birds.forEach((p, i) => {
      const pose = run(t, i, p)
      if (frame % 137 === 0) {
        assert.deepEqual(pose, late(t, i, compare))
        assert.deepEqual(p, compare)
      }
      assert.ok(p.y > ground.height(p.x, p.z) + 4)
      assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) < ground.half - 2)
      for (let j = 0; j < i; j++) assert.ok(p.distanceTo(birds[j]) > 4)
    })
  }
})

test('each flier faces along its path as the formation opens and closes', () => {
  const before = new Vector3(), after = new Vector3(), centre = new Vector3(), dt = .001
  for (const seed of [12, 34, 82, 111]) {
    const pose = flightPath(seed, {half: 224, height: () => 0})
    for (let t = 0; t < 40; t += .2) for (let i = 0; i < 5; i++) {
      const a = pose(t - dt, i, before), b = pose(t + dt, i, after)
      const {speed, turn, heading, bank} = pose(t, i, centre)
      const {x, z} = after.sub(before).divideScalar(2 * dt)
      assert.ok(Math.abs(x - speed * Math.sin(heading)) < 1e-5)
      assert.ok(Math.abs(z - speed * Math.cos(heading)) < 1e-5)
      assert.ok(Math.abs(turn - Math.sin(b.heading - a.heading) / (2 * dt)) < 1e-5)
      assert.ok(Math.abs(Math.tan(bank) * 9.81 + speed * turn) < 1e-5)
    }
  }
})
