import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Cloak } from '../../src/drone/cloak.ts';
import { CLOAK } from '../../src/drone/tuning.ts';

const FRAME = 1 / 60;

function run(cloak: Cloak, seconds: number): number | null {
  let ranOutAfter: number | null = null;
  for (let time = 0; time < seconds; time += FRAME) if (cloak.update(FRAME).ranOut) ranOutAfter = time;
  return ranOutAfter;
}

test('the cloak lasts, runs out and has to recharge', () => {
  const cloak = new Cloak();
  assert.equal(cloak.press(), 'raised');
  const ranOutAfter = run(cloak, CLOAK.seconds + 1);
  assert.ok(ranOutAfter !== null && Math.abs(ranOutAfter - CLOAK.seconds) < 0.1);
  assert.equal(cloak.press(), 'empty');
  run(cloak, CLOAK.rechargeSeconds);
  assert.equal(cloak.press(), 'raised');
});

test('the cloak closes over time and can be dropped early', () => {
  const cloak = new Cloak();
  cloak.press();
  cloak.update(FRAME);
  assert.ok(cloak.amount < 0.2);
  run(cloak, 0.6);
  assert.ok(cloak.amount > 0.9);
  assert.equal(cloak.press(), 'dropped');
  assert.ok(cloak.amount > 0.9);
  run(cloak, 1);
  assert.ok(cloak.amount < 0.05);
});

test('the cloak hides from the moment it is pressed, while it still closes in sight', () => {
  const cloak = new Cloak();
  cloak.press();
  assert.equal(cloak.hiding, 1);
  cloak.update(1 / 60);
  assert.ok(cloak.amount < 0.5);
  assert.equal(cloak.hiding, 1);
});
