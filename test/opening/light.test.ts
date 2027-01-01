import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import type { FallLight } from '../../src/opening/fall/index.ts';
import { emptyMood, flyingLight, setBeat, valleyLight } from '../../src/opening/light.ts';
import { beat } from '../../src/opening/story.ts';

const level = new T.Quaternion();
const sun = new T.Vector3(0.3, 0.5, -0.8).normalize();
const outside: FallLight = {
  sun: new T.Color(3, 2.9, 2.7),
  sky: new T.Color(0.02, 0.03, 0.05),
  glow: new T.Color(0),
  flicker: 1,
};
const valley = {
  sunDirection: { value: sun },
  sunColor: { value: new T.Color(3, 2, 1) },
  skyColor: { value: new T.Color(0.4, 0.5, 0.7) },
  groundColor: { value: new T.Color(0.3, 0.2, 0.1) },
  hazeColor: { value: new T.Color(0.8, 0.7, 0.6) },
  hazeDensity: { value: 0.004 },
};

test('the cabin in orbit keeps nothing of the valley that was rehearsed behind the first page', () => {
  const fresh = emptyMood();
  const rehearsed = emptyMood();
  setBeat(rehearsed, beat(44), 44, level);
  valleyLight(rehearsed, valley, { cloud: 0, open: 1, dust: 1, turn: level });
  rehearsed.screen.hatch = 'open';
  rehearsed.screen.podWay = 1;
  rehearsed.screen.podFar = 70;
  assert.equal(rehearsed.open, 1);
  for (const mood of [fresh, rehearsed]) {
    setBeat(mood, beat(0), 0, level);
    flyingLight(mood, outside, sun, level);
  }
  assert.deepEqual(rehearsed, fresh);
  assert.equal(rehearsed.open, 0);
});
