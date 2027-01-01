import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ALARM_LINE, ALARM_RED, SCAN_BLUE, SCAN_LINE, turnOfLight } from '../../src/drone/scan-light.ts';

test('the light turns from blue to red without ever being purple', () => {
  for (const [calm, alarm] of [
    [SCAN_BLUE, ALARM_RED],
    [SCAN_LINE, ALARM_LINE],
  ] as const) {
    assert.deepEqual(turnOfLight(calm, alarm, 0), calm);
    assert.deepEqual(
      turnOfLight(calm, alarm, 1).map((part) => part.toFixed(6)),
      alarm.map((part) => part.toFixed(6)),
    );
    for (let share = 0; share <= 1; share += 0.02) {
      const [red, green, blue] = turnOfLight(calm, alarm, share);
      assert.ok(green > Math.min(red, blue) - 0.08, `${share}: ${red} ${green} ${blue}`);
    }
  }
});

test('a warden that only stares or searches keeps its blue light', () => {
  for (const level of [0.1, 0.22, 0.45]) assert.deepEqual(turnOfLight(SCAN_BLUE, ALARM_RED, level), SCAN_BLUE);
});
