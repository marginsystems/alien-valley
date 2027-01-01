import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flicker, lightOf, plainLight, sunThroughAir } from '../../src/opening/fall/light.ts';
import type { PlainLight } from '../../src/opening/fall/light.ts';
import { COURSE, stateAt } from '../../tools/opening/fall/course.ts';
import { Vector3 } from 'three';

const FRAME = 1 / 60;
const END = COURSE[COURSE.length - 1].t;
const suns = [19.1, 35].map((degrees) => {
  const up = (degrees * Math.PI) / 180;
  return new Vector3(Math.cos(up) * 0.81, Math.sin(up), Math.cos(up) * 0.59).normalize();
});

function wholeFall(sun: Vector3): PlainLight[] {
  const frames: PlainLight[] = [];
  for (let t = 0; t <= END; t += FRAME) frames.push(lightOf(stateAt(t, sun), flicker(t), plainLight()));
  return frames;
}

const numbers = (light: PlainLight) => [...light.sky, ...light.sun, ...light.glow, light.flicker];

test('the light of the whole fall is finite and in range', () => {
  for (const sun of suns) {
    for (const light of wholeFall(sun)) {
      for (const value of numbers(light)) assert.ok(Number.isFinite(value) && value >= 0 && value < 4, String(value));
    }
  }
});

test('sky, sun and glow change without a jump', () => {
  for (const sun of suns) {
    const frames = wholeFall(sun);
    for (let i = 1; i < frames.length; i++) {
      const before = [...frames[i - 1].sky, ...frames[i - 1].sun, ...frames[i - 1].glow];
      const after = [...frames[i].sky, ...frames[i].sun, ...frames[i].glow];
      after.forEach((value, k) =>
        assert.ok(Math.abs(value - before[k]) < 0.12, `frame ${i}: ${before[k]} to ${value}`),
      );
    }
  }
});

test('the fire flickers a little, not in single frames, and only while the air burns', () => {
  for (let t = 0; t < 60; t += FRAME) {
    const value = flicker(t);
    assert.ok(value > 0.55 && value < 1.45);
    assert.ok(Math.abs(value - flicker(t + FRAME)) < 0.18);
  }
  const cold = lightOf({ high: 120, heat: 0, cloud: 0, sun: { y: 0.33 } }, 1.3, plainLight());
  assert.deepEqual(cold.glow, [0, 0, 0]);
  assert.equal(cold.flicker, 1);
});

test('the sun is white in space, warm further down and gone inside the cloud', () => {
  const high = sunThroughAir(120, 0.33);
  const low = sunThroughAir(6, 0.33);
  high.forEach((share) => assert.ok(share > 0.99));
  assert.ok(low[0] > low[1] && low[1] > low[2]);
  const inside = lightOf({ high: 7, heat: 0, cloud: 1, sun: { y: 0.33 } }, 1, plainLight());
  assert.deepEqual(inside.sun, [0, 0, 0]);
  assert.ok(inside.sky.every((value) => value > 0.9));
});

test('the same moment gives the same light twice', () => {
  const state = stateAt(9.3, suns[0]);
  assert.deepEqual(lightOf(state, flicker(9.3), plainLight()), lightOf(state, flicker(9.3), plainLight()));
});

test('values outside the course are held at its ends', () => {
  const sun = { y: 0.33 };
  const above = lightOf({ high: 500, heat: -1, cloud: -1, sun }, 1, plainLight());
  assert.deepEqual(above, lightOf({ high: 120, heat: 0, cloud: 0, sun }, 1, plainLight()));
});
