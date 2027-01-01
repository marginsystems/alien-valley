import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MOTION } from '../../src/drone/tuning.ts';
import { Turner } from '../../src/drone/turning.ts';
import type { TurnStyle } from '../../src/drone/turning.ts';

interface Turn {
  deepest: number;
  fastest: number;
  farthest: number;
  halfWayAfter: number;
  speeds: number[];
  end: number;
}

function turn(style: TurnStyle, goal: number, frames: number, seconds = 3): Turn {
  const turner = new Turner(style);
  const result: Turn = { deepest: 0, fastest: 0, farthest: 0, halfWayAfter: 0, speeds: [], end: 0 };
  for (let frame = 0; frame < seconds * frames; frame++) {
    turner.update(goal, 1 / frames, 14);
    result.deepest = Math.min(result.deepest, turner.angle);
    result.fastest = Math.max(result.fastest, turner.velocity);
    result.farthest = Math.max(result.farthest, turner.angle);
    if (!result.halfWayAfter && turner.angle > goal / 2) result.halfWayAfter = (frame + 1) / frames;
    result.speeds.push(turner.velocity);
    result.end = turner.angle;
  }
  return result;
}

for (const [name, style] of [
  ['eye', MOTION.eye],
  ['body', MOTION.body],
] as const) {
  for (const goal of [0.8, 1.5, 2.6]) {
    test(`the ${name} winds up, whips and springs back on a turn of ${goal}`, () => {
      const { deepest, fastest, farthest, halfWayAfter, end } = turn(style, goal, 60);
      assert.ok(deepest < -0.08 && deepest > -0.45, `wound up by ${deepest}`);
      assert.ok(fastest > goal * 2.4, `fastest ${fastest}`);
      assert.ok(farthest > goal * 1.05 && farthest < goal * 1.35, `went to ${farthest}`);
      assert.ok(halfWayAfter < 0.75, `half way after ${halfWayAfter} s`);
      assert.ok(Math.abs(end - goal) < 0.03, `ended at ${end}`);
    });
  }
}

test('the speed of a turn is never one flat rate', () => {
  const { speeds, fastest } = turn(MOTION.body, 1.5, 60);
  const share = (low: number, high: number) =>
    speeds.filter((speed) => speed > low * fastest && speed <= high * fastest).length;
  assert.ok(speeds.some((speed) => speed < -0.1 * fastest));
  assert.ok(share(0.85, 1) < speeds.length * 0.1);
  assert.ok(share(0.1, 0.85) > 8);
});

test('a turn is the same at 30, 60 and 144 pictures a second', () => {
  const [slow, usual, fast] = [30, 60, 144].map((frames) => turn(MOTION.body, 1.5, frames));
  for (const other of [slow!, fast!]) {
    assert.ok(Math.abs(other.farthest - usual!.farthest) < 0.04);
    assert.ok(Math.abs(other.deepest - usual!.deepest) < 0.04);
  }
});

test('a small correction just follows, and a turn past half a circle takes the short way', () => {
  const turner = new Turner(MOTION.eye);
  for (let i = 0; i < 30; i++) turner.update(0.3, 1 / 60, 18);
  assert.equal(turner.phase, 'follow');
  turner.jump(3);
  for (let i = 0; i < 180; i++) turner.update(-3, 1 / 60, 18);
  assert.ok(Math.abs(turner.angle - (Math.PI * 2 - 3)) < 0.03);
});
