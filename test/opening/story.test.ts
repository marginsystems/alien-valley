import assert from 'node:assert/strict';
import test from 'node:test';
import { BANG, BLACK_OUT, CUES, DOWN, IMPACT, LINES, beat, due } from '../../src/opening/story.ts';

test('the flight takes about half a minute', () => {
  assert.ok(BLACK_OUT > 27 && BLACK_OUT < 34);
  assert.ok(DOWN < 47);
});

test('nothing in the cabin jumps, except at the bang, the impact and the failing lamps', () => {
  const sudden = (time: number) => (time > BANG - 0.1 && time < BANG + 1.6) || (time > 28.2 && time < BLACK_OUT + 0.1);
  let last = beat(0);
  for (let time = 1 / 60; time < 60; time += 1 / 60) {
    const now = beat(time);
    if (!sudden(time)) {
      for (const name of [
        'day',
        'emergency',
        'alarm',
        'screens',
        'heat',
        'cloud',
        'roll',
        'pitch',
        'heading',
      ] as const) {
        const step = Math.abs(now[name] - last[name]);
        assert.ok(step < 0.06, `${name} jumps by ${step.toFixed(3)} at ${time.toFixed(2)} s`);
      }
    }
    last = now;
  }
});

test('cues and lines come once and in order', () => {
  for (const list of [CUES, LINES]) {
    for (let i = 1; i < list.length; i++) assert.ok(list[i][0] >= list[i - 1][0]);
  }
  let count = 0;
  let before = -1;
  for (let now = 0; now < 60; now += 1 / 30) {
    count += due(CUES, before, now).length;
    before = now;
  }
  assert.equal(count, CUES.length);
  assert.ok(CUES.some(([at, cue]) => cue === 'impact' && at === IMPACT));
});
