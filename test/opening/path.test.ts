import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { FlightPath, STOP, runAt } from '../../src/opening/path.ts';
import { SHIP } from '../../src/opening/plan.ts';
import { SWAP, TOUCH } from '../../src/opening/story.ts';
import { valley } from '../pod/ground.ts';

const ground = valley();
const path = new FlightPath((x, z) => ground.height(x, z));
const pose = () => ({ at: new T.Vector3(), turn: new T.Quaternion() });

test('the ship never flies through a hill on its way down', () => {
  let least = Infinity;
  for (let time = SWAP - 0.3; time < TOUCH - 0.35; time += 0.02) {
    const { at } = path.pose(time, pose());
    least = Math.min(least, at.y - ground.height(at.x, at.z));
  }
  assert.ok(least > 1, `it comes as close as ${least.toFixed(2)} m`);
});

test('it ends exactly where the wreck lies', () => {
  const { at, turn } = path.pose(STOP + 1, pose());
  assert.ok(at.distanceTo(new T.Vector3(SHIP.x, SHIP.y, SHIP.z)) < 1e-6);
  const lying = new T.Quaternion().setFromEuler(new T.Euler(SHIP.pitch, SHIP.heading, SHIP.roll, 'YXZ'));
  assert.ok(turn.angleTo(lying) < 1e-6);
});

test('its way has no jump at the first touch', () => {
  const step = 1 / 240;
  let last = path.pose(SWAP, pose()).at;
  for (let time = SWAP + step; time < STOP; time += step) {
    const { at } = path.pose(time, pose());
    assert.ok(at.distanceTo(last) < 0.75, `a jump of ${at.distanceTo(last).toFixed(2)} m at ${time.toFixed(2)} s`);
    last = at;
  }
  assert.ok(runAt(SWAP) < -300);
});
