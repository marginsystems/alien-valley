import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conspicuousness, lightOn } from '../../src/drone/sight.ts';
import { flatGround, preyAt, watch } from './valley.ts';

const runner = preyAt({ speed: 4 });
const ridge = (height: number) => ({
  ...flatGround,
  height: (_x: number, z: number) => (Math.abs(z - 8) < 0.6 ? height : 0),
});

test('light falls inside the cone only', () => {
  const eye = { x: 0, y: 0, z: 0 };
  const ahead = { x: 0, y: 0, z: 1 };
  assert.ok(lightOn(eye, ahead, { x: 0, y: 0, z: 10 }) > 0.9);
  assert.equal(lightOn(eye, ahead, { x: 4, y: 0, z: 10 }), 0);
  assert.equal(lightOn(eye, ahead, { x: 0, y: 0, z: -5 }), 0);
  assert.equal(lightOn(eye, ahead, { x: 0, y: 0, z: 60 }), 0);
});

test('running shows more than walking, walking more than standing, standing more than crouching', () => {
  const shown = [{ speed: 4.5 }, { speed: 1.6 }, {}, { crouch: 1 }].map((prey) => conspicuousness(preyAt(prey)));
  assert.deepEqual(
    shown,
    shown.toSorted((a, b) => b - a),
  );
  assert.equal(new Set(shown).size, shown.length);
});

test('a rock hides somebody, a low stone does not', () => {
  assert.equal(watch(runner, 5, { ground: ridge(3) }).lockedAfter, null);
  assert.notEqual(watch(runner, 5, { ground: ridge(0.4) }).lockedAfter, null);
});

test('an animal and a machine hide somebody, a low thing near the drone does not', () => {
  const animal = [{ x: 0, y: 1.9, z: 8.6, radius: 1.2 }];
  const machine = [{ x: 0, y: 0, z: 8.4, radius: 1.2, tall: 2.6 }];
  const crate = [{ x: 0, y: 0, z: 5, radius: 1, tall: 1 }];
  assert.equal(watch(runner, 5, { balls: animal }).lockedAfter, null);
  assert.equal(watch(runner, 5, { columns: machine }).lockedAfter, null);
  assert.notEqual(watch(runner, 5, { columns: crate }).lockedAfter, null);
});
