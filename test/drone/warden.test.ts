import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flatDistance } from '../../src/drone/math.ts';
import { patrolsOf } from '../../src/drone/patrol.ts';
import { DETECTION } from '../../src/drone/tuning.ts';
import { advance, flatGround, home, hoverPose, preyAt, valley, watch } from './valley.ts';
import { Warden } from '../../src/drone/warden.ts';

const found = (seconds: number | null): number => seconds ?? Infinity;

test('a runner in the light is found at once, a walker soon', () => {
  const running = found(watch(preyAt({ speed: 4.5 }), 4).lockedAfter);
  const walking = found(watch(preyAt({ speed: 1.6 }), 6).lockedAfter);
  assert.ok(running < 1, `running: ${running} s`);
  assert.ok(walking > running && walking < 2.5, `walking: ${walking} s`);
});

test('standing still survives one pass of the light, but not for ever', () => {
  assert.equal(watch(preyAt(), 2.6).lockedAfter, null);
  assert.equal(watch(preyAt({ crouch: 1, y: 1.1 }), 5).lockedAfter, null);
  const standing = found(watch(preyAt(), 30).lockedAfter);
  assert.ok(standing > 3 && standing < 30, `standing: ${standing} s`);
});

test('outside the light nobody is seen, and a noise only makes it look', () => {
  const aside = { x: 9, z: 4, speed: 4.5 };
  assert.equal(watch(preyAt(aside), 5).lockedAfter, null);
  assert.ok(watch(preyAt({ ...aside, loudness: DETECTION.hearsRunner }), 3).events.includes('heard'));
});

test('whoever stays in the light is searched after the lock', () => {
  const { events } = watch(preyAt({ speed: 1.5 }), 14);
  assert.deepEqual(events.filter((event) => event === 'locked' || event === 'seized').slice(0, 2), [
    'locked',
    'seized',
  ]);
});

test('the cloak breaks a lock at once', () => {
  const { warden } = watch(preyAt({ speed: 4 }), 2);
  assert.equal(warden.state, 'lock');
  const around = { prey: preyAt(), visibleShare: () => 1, cloak: 1 };
  assert.ok(found(advance(warden, 4, around, () => warden.state !== 'lock')) < 1);
});

test('a rock breaks a lock after a while, and the warden goes back to its patrol', () => {
  const { warden } = watch(preyAt({ speed: 4 }), 2);
  const hidden = { prey: preyAt(), visibleShare: () => 0 };
  const lost = found(advance(warden, 10, hidden, () => warden.state !== 'lock'));
  assert.ok(lost > 1.5 && lost < 4, `lost after ${lost} s`);
  advance(warden, 25, { ...hidden, prey: preyAt({ exposed: false }) });
  assert.equal(warden.state, 'patrol');
  assert.ok(flatDistance(warden.position, hoverPose) < 1);
});

test('the storm shortens the light, then blinds it', () => {
  const far = preyAt({ z: 19, speed: 2 });
  const clear = watch(far, 4, { dustAt: () => 0 });
  const dusty = watch(far, 4, { dustAt: () => 0.5 });
  const storm = watch(preyAt({ z: 6, speed: 4 }), 5, { dustAt: () => 1, wind: { x: 14, y: 0, z: 4 } });
  assert.ok(dusty.warden.reach < clear.warden.reach * 0.7);
  assert.equal(dusty.lockedAfter, null);
  assert.equal(storm.lockedAfter, null);
  assert.ok(storm.warden.beam < 0.3);
  assert.ok(storm.warden.position.y > 1.2);
});

test('a warden told by another screen hunts and lets go', () => {
  const warden = new Warden({ id: 0, patrol: { poseAt: () => ({ ...hoverPose }) }, ground: flatGround });
  const around = { prey: preyAt(), visibleShare: () => 0, decidedElsewhere: true };
  warden.lockElsewhere();
  advance(warden, 5, around);
  assert.equal(warden.state, 'lock');
  warden.releaseElsewhere();
  advance(warden, 1, { ...around, prey: preyAt({ exposed: false }) });
  assert.equal(warden.state, 'patrol');
});

test('a hunt on another screen leaves no old suspicion behind', () => {
  const warden = new Warden({ id: 0, patrol: { poseAt: () => ({ ...hoverPose }) }, ground: flatGround });
  const around = { prey: preyAt({ exposed: false }), visibleShare: () => 0 };
  warden.suspicion = 0.9;
  warden.lockElsewhere();
  advance(warden, 2, { ...around, decidedElsewhere: true });
  warden.releaseElsewhere();
  const states = new Set<string>();
  advance(warden, 1, around, () => {
    states.add(warden.state);
    return false;
  });
  assert.deepEqual([...states], ['patrol']);
});

test('it stays in the air whatever the frames are', () => {
  const [patrol] = patrolsOf(valley, 1, [home]);
  const warden = new Warden({ id: 0, patrol: patrol!, ground: valley });
  const frames = [1 / 60, 0, 0.1, 1 / 240, 1e-6, 0.1, 0.033];
  let clock = 0;
  for (let i = 0; i < 6000; i++) {
    const dt = frames[i % frames.length]!;
    clock += dt;
    const prey = preyAt({ x: 12, z: -6, y: valley.height(12, -6) + 1.7, speed: (i >> 7) % 5, loudness: 14 });
    warden.update(dt, clock, {
      prey,
      visibleShare: () => (i >> 9) % 2,
      dustAt: () => ((i >> 10) % 3) * 0.5,
      wind: { x: 9, y: 0, z: -12 },
    });
    const { x, y, z } = warden.position;
    assert.ok([x, y, z, warden.yaw, warden.eyeYaw, warden.eyePitch, warden.beam].every(Number.isFinite));
    assert.ok(y - valley.height(x, z) > 0.9);
  }
});
