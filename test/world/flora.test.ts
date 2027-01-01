import test from 'node:test';
import assert from 'node:assert/strict';
import { KINDS } from '../../src/world/flora.ts';

test('every shape is made of real points, near and far', () => {
  for (const [name, { make, shapes }] of Object.entries(KINDS))
    for (let seed = 0; seed < shapes; seed++)
      for (const level of [0, 1]) {
        const { attributes, index } = make(seed, level);
        for (const [key, { array, count }] of Object.entries(attributes)) {
          assert.ok(count > 2, `${name} ${seed} ${level} ${key} is empty`);
          assert.ok(Array.from(array).every(Number.isFinite), `${name} ${seed} ${level} ${key}`);
        }
        assert.ok(index && index.array.every((i) => i < attributes.position.count), `${name} ${seed} ${level}`);
      }
});
