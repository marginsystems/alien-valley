import assert from 'node:assert/strict';
import test from 'node:test';
import { Guide, type GuideCue, type Sight } from '../../src/opening/guide.ts';
import { CRAWLER, POD, SHIP } from '../../src/opening/plan.ts';
import type { LineId } from '../../src/opening/sound/index.ts';

const STEP = 0.1;

function sight(over: Partial<Sight>): Sight {
  return {
    x: SHIP.x,
    z: SHIP.z + 2,
    yaw: 0,
    inShip: 1,
    inPod: 0,
    riding: false,
    studied: false,
    animal: 30,
    pod: POD,
    crawler: CRAWLER,
    ship: SHIP,
    ...over,
  };
}

class Walkthrough {
  readonly guide = new Guide();
  readonly lines: LineId[] = [];
  readonly cues: GuideCue[] = [];

  spend(secs: number, over: Partial<Sight>): this {
    for (let time = 0; time < secs; time += STEP) {
      const { lines, cues } = this.guide.update(STEP, sight(over));
      this.lines.push(...lines);
      this.cues.push(...cues);
    }
    return this;
  }
}

test('ship, pod, crawler and the end come in this order', () => {
  const walk = new Walkthrough();
  walk.spend(2, {});
  assert.equal(walk.guide.goal, 'step out');
  walk.spend(5, { inShip: 0 });
  assert.equal(walk.guide.goal, 'pod');
  assert.ok(walk.lines.includes('pod') && walk.cues.includes('flare') && walk.cues.includes('beacon'));
  assert.equal(walk.guide.armed, false);
  walk.spend(6, { inShip: 0, inPod: 1, x: POD.x, z: POD.z });
  assert.equal(walk.guide.armed, true);
  assert.ok(walk.cues.includes('unlock'));
  walk.spend(8, { inShip: 0, inPod: 1, x: POD.x, z: POD.z, studied: true });
  assert.equal(walk.guide.goal, 'crawler');
  assert.ok(walk.lines.includes('crawler'));
  walk.spend(5, { inShip: 0, x: 8, z: 0 });
  assert.ok(walk.cues.includes('chirp'));
  walk.spend(20, { inShip: 0, riding: true });
  assert.equal(walk.guide.goal, 'done');
  assert.deepEqual(walk.lines.slice(-2), ['drive', 'end']);
});

test('somebody who walks the wrong way hears the right side, and not all the time', () => {
  const walk = new Walkthrough();
  walk.spend(0.2, { inShip: 0 });
  const away = Math.atan2(POD.x - 62, POD.z + 7);
  walk.spend(60, { inShip: 0, yaw: away - 1.4 });
  const hints = walk.lines.filter((line) => line === 'left' || line === 'right' || line === 'behind');
  assert.ok(hints.length >= 2 && hints.length <= 4, `${hints.length} hints in a minute`);
  assert.ok(hints.every((line) => line === 'left'));
});

test('a crawler that somebody has driven home is called by another line', () => {
  const walk = new Walkthrough();
  const near = { x: POD.x + 9, z: POD.z + 7 };
  walk.spend(40, { inShip: 0, inPod: 1, x: POD.x, z: POD.z, crawler: near });
  assert.ok(walk.lines.includes('beside') && !walk.lines.includes('crawler'));
});

test('every line but the directions is said once', () => {
  const walk = new Walkthrough();
  walk.spend(40, { inShip: 0, animal: 8, x: SHIP.x, z: SHIP.z + 9, yaw: Math.PI });
  const counted = walk.lines.filter((line) => !['left', 'right', 'behind'].includes(line));
  assert.equal(new Set(counted).size, counted.length);
  assert.ok(counted.includes('slow'));
});
