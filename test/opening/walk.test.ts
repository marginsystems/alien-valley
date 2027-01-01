import assert from 'node:assert/strict';
import test from 'node:test';
import * as T from 'three';
import { floorSpot, worldOf } from '../../src/opening/frame.ts';
import { DOOR } from '../../src/opening/plan.ts';
import { CabinWalk, restingAngle } from '../../src/opening/walk.ts';
import { Player } from '../../src/game/player.ts';
import { valley } from '../pod/ground.ts';

const ground = valley();
const height = (x: number, z: number): number => ground.height(x, z);
const angle = restingAngle(height);
const still = { x: 0, z: 0 };

test('the post, pedals, consoles and rear storage leave the aisle to the hatch clear', () => {
  const walk = new CabinWalk({ angle: () => angle, ground: height });
  const place = (x: number, z: number): { x: number; z: number } => {
    const spot = worldOf(x, 0, z, new T.Vector3());
    walk.walk(spot);
    return floorSpot(spot.x, spot.z, { x: 0, z: 0 });
  };
  assert.ok(place(0.1, 0.9).x >= 0.529);
  assert.ok(place(0.48, 0.42).x >= 0.784);
  assert.ok(place(-0.71, 0.23).z < 0.14);
  assert.ok(place(-0.65, -2.38).z >= -2.161);
  for (const z of [0.309, 0.311]) {
    const p = place(-0.71, z);
    assert.ok(p.x < -0.679 && p.z < 0.14);
  }
  for (const [x, z] of [
    [0.68, -0.29],
    [-0.68, -0.29],
    [0.485 + Math.sqrt(0.3 ** 2 - 0.29 ** 2), 0.9],
    [0.45, -2.16],
  ]) {
    for (const dx of [-0.001, 0.001]) {
      for (const dz of [-0.001, 0.001]) {
        const p = place(x + dx, z + dz);
        assert.ok(Math.hypot(p.x - x, p.z - z) < 0.003);
        const again = place(p.x, p.z);
        assert.ok(Math.hypot(again.x - p.x, again.z - p.z) < 1e-6);
      }
    }
  }
  for (let i = 0; i <= 120; i++) {
    const x = 0.86 + ((DOOR.inner - 0.86) * i) / 120;
    const z = 0.62 + ((DOOR.z - 0.62) * i) / 120;
    const p = place(x, z);
    assert.ok(Math.hypot(p.x - x, p.z - z) < 1e-6);
  }
});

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
