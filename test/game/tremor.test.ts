import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { clearPod, Tremor } from '../../src/game/tremor.ts';

test('a passing tremor gives a bearing, then leaves the sightline clear', () => {
  const camera = new PerspectiveCamera(64, 16 / 9, 0.03, 4000);
  const t = new Tremor(),
    strokes: { volume: number; pan: number }[] = [],
    player = { shake: 0 };
  const sound = { tremor: (volume: number, pan: number) => strokes.push({ volume, pan }) };
  const path = { rise: new Vector3(-72, 0, 24) };
  const step = (age: number) => t.update({ age, path }, camera, player, sound);
  step(-2.8);
  assert.ok(t.cue && t.cue.x < 0.15 && t.cue.name.includes('‹'));
  assert.equal(strokes.length, 1);
  assert.ok(strokes[0].pan < 0);
  camera.lookAt(path.rise);
  camera.updateMatrixWorld();
  step(-1.2);
  assert.ok(Math.abs(t.cue.x - 0.5) < 0.01 && t.cue.arrow);
  step(0.02);
  assert.equal(t.cue, null);
  assert.ok(player.shake > 0);
  for (let i = 0; i < 100; i++) step(i / 30 + 0.1);
  assert.equal(strokes.length, 2);
  assert.ok(strokes[0].volume < strokes[1].volume);
  t.update(null, camera, player);
  step(3.8);
  assert.equal(strokes.length, 2, 'joining part way through must not repeat the warning');
});

test('the cue stays on the phone screen and clears when the event ends', () => {
  const camera = new PerspectiveCamera(74, 0.46, 0.03, 4000);
  const t = new Tremor(),
    player = { shake: 0 },
    path = { rise: new Vector3(124, 2, 80) };
  t.update({ age: 2, path }, camera, player);
  assert.ok(t.cue && t.cue.x < 0.83 && t.cue.x > 0.72 && t.cue.name.includes('›'));
  t.update(null, camera, player);
  assert.equal(t.cue, null);
});

test('a rumble in line with home leaves both labels readable at game zoom', () => {
  for (const [w, h] of [
    [320, 568],
    [568, 320],
    [390, 844],
    [1280, 720],
    [2560, 1600],
  ]) {
    const zoom = Math.max(1, Math.min(1.6, h / 820, w / 1300));
    for (const x of [0.06, 0.5, 0.94])
      for (const y of [0.31, 0.42, 0.5, 0.58]) {
        const cue = { x, y };
        clearPod(cue, { x, y }, w, h);
        assert.ok(Math.min(cue.x, 1 - cue.x) * w >= 59);
        const bottom = cue.y * h;
        assert.ok(bottom - 52 >= 69 && bottom < h - 38);
        assert.ok(bottom < y * h - 22 * zoom || bottom - 52 > y * h + 22 * zoom);
      }
  }
});
