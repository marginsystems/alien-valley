import test from 'node:test';
import assert from 'node:assert/strict';
import { createPrints } from '../../src/world/prints.ts';
import { createDust } from '../../src/world/dust.ts';
import type { BufferAttribute } from 'three';
import type { WorldLight, WorldUniforms } from '../../src/world/types.ts';

function send(card: Float32Array, array: Float32Array, ranges: BufferAttribute['updateRanges']) {
  if (!ranges.length) card.set(array);
  for (const { start, count } of ranges) card.set(array.subarray(start, start + count), start);
  ranges.length = 0;
}

test('clear wipes old prints on the card, also with a new step before the next picture', () => {
  const prints = createPrints(),
    { data } = prints.texture.image as { data: Float32Array },
    card = new Float32Array(data.length);
  for (let i = 0; i < 40; i++) prints.add(i - 20, 3, 1, 0.336, 1, 1, { toes: 5, side: 1 });
  send(card, data, prints.texture.updateRanges);
  prints.clear();
  prints.add(30, -30, 1, 0.02, 1, 2, { toes: 3, toe: 0.09, side: -1 });
  send(card, data, prints.texture.updateRanges);
  assert.deepEqual(card, data);
  for (let o = 0; o < card.length; o += 8)
    if (card[o + 2] > 0) assert.ok(Math.abs(card[o + 2] - 0.02) < 1e-6, 'an old print is still there');
});

test('clear wipes old dust on the card, also with a new step before the next picture', () => {
  const light = { sunColor: {}, skyColor: {}, groundColor: {} } as WorldLight,
    dust = createDust({} as WorldUniforms, light),
    born = dust.mesh.geometry.getAttribute('born') as BufferAttribute & { array: Float32Array };
  const card = new Float32Array(born.array.length);
  dust.add(0, 0, 0, 0, 0.3, 1, 1, 5);
  send(card, born.array, born.updateRanges);
  dust.clear();
  dust.add(1, 0, 0, 0, 0.02, 1, 1, 6);
  send(card, born.array, born.updateRanges);
  assert.deepEqual(card, born.array);
  for (let o = 3; o < card.length; o += 4) assert.ok(card[o] < 0 || card[o] >= 6, 'old dust is still there');
});
