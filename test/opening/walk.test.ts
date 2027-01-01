import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { worldOf } from '../../src/opening/frame.ts';
import { DOOR } from '../../src/opening/plan.ts';
import { CabinWalk, restingAngle } from '../../src/opening/walk.ts';
import { Player } from '../../src/game/player.ts';
import { valley } from '../pod/ground.ts';

const ground = valley();
const height = (x: number, z: number): number => ground.height(x, z);
const angle = restingAngle(height);
const still = { x: 0, z: 0 };

function somebody(x: number, z: number, heading: number, open = angle) {
  const walk = new CabinWalk({ angle: () => open, ground: height });
  const at = worldOf(x, 0, z, new T.Vector3());
  const player = new Player(ground, { x: at.x, z: at.z, heading });
  player.pod = walk;
  player.place({ x: at.x, y: at.y, z: at.z, heading }, 0);
  return { player, walk };
}

test('the leaf comes to rest on the ground as a walkable ramp', () => {
  const steep = T.MathUtils.radToDeg(angle) - 90;
  assert.ok(steep > 2 && steep < 28, `it stands ${steep.toFixed(1)} degrees from level`);
});

test('somebody walks from the seat down the ramp into the open without a jump', () => {
  const out = new T.Vector3(1, 0, 0).applyQuaternion(new T.Quaternion().setFromEuler(new T.Euler(0, -1.48, 0)));
  const { player, walk } = somebody(0.82, DOOR.z, Math.atan2(out.x, out.z));
  const start = player.pos.clone();
  let last = player.pos.y;
  for (let i = 0; i < 60 * 4; i++) {
    player.update(1 / 60, { x: 0, z: 1 });
    const step = Math.abs(player.pos.y - last);
    assert.ok(step < 0.2, `the floor jumps by ${step.toFixed(2)} m after ${(i / 60).toFixed(2)} s`);
    last = player.pos.y;
  }
  assert.ok(player.pos.distanceTo(start) > 6, `came only ${player.pos.distanceTo(start).toFixed(1)} m far`);
  assert.equal(walk.inside(player.pos), 0);
});

test('the closed leaf and the walls hold', () => {
  for (let turn = 0; turn < 12; turn++) {
    const { player, walk } = somebody(0.82, 0.6, (turn * Math.PI) / 6, 0);
    for (let i = 0; i < 90; i++) player.update(1 / 60, { x: 0, z: 1, run: true });
    for (let i = 0; i < 20; i++) player.update(1 / 60, still);
    assert.ok(walk.inside(player.pos) > 0.9, `got out towards ${turn * 30} degrees`);
  }
});
