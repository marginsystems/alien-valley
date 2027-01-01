import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { bareGround, LANDED } from '../../src/opening/clearing.ts';
import { DOOR, TRENCH } from '../../src/opening/plan.ts';
import type { Vec3 } from '../../src/opening/plan.ts';
import { DEBRIS } from '../../src/opening/wreck/debris.ts';
import { TRENCH_LENGTH, fromTrench, toShip, toTrench, toWorld } from '../../src/opening/wreck/frames.ts';
import { solids } from '../../src/opening/wreck/solids.ts';
import { shapeGround } from '../../src/opening/wreck/trench.ts';
import type { Ground } from '../../src/opening/wreck/trench.ts';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
import type { Plant } from '../../src/world/types.ts';

const BODY = 0.3;

const world = (name: string): URL => new URL(`../../public/world/${name}`, import.meta.url);
const top = readFileSync(world('top.bin'));
const info = JSON.parse(readFileSync(world('top.json'), 'utf8')) as GroundInfo;

function open(): Ground {
  const bytes = top.buffer.slice(top.byteOffset, top.byteOffset + top.byteLength);
  return openGround({ top: bytes, info: structuredClone(info) }) as unknown as Ground;
}

const before = open();
const ground = open();
shapeGround(ground);

const near = (a: number, b: number, slack: number): boolean => Math.abs(a - b) < slack;

const fits = (circles: Vec3[], x: number, z: number): boolean =>
  circles.every(([a, b, radius]) => Math.hypot(a - x, b - z) > radius + BODY - 1e-6);

function range(from: number, to: number, step: number): number[] {
  return Array.from({ length: Math.ceil((to - from) / step) }, (_, i) => from + i * step);
}

test('the frames of ship and trench go there and back', () => {
  const ship = toShip(...toWorld(1.2, 0.4, -3));
  assert.ok(near(ship[0], 1.2, 1e-9) && near(ship[1], 0.4, 1e-9) && near(ship[2], -3, 1e-9));
  const along = toTrench(...fromTrench(20, 1.5));
  assert.ok(near(along[0], 20, 1e-9) && near(along[1], 1.5, 1e-9));
});

test('the ground is finite and changes only around the trench', () => {
  for (const x of range(40, 115, 0.37)) {
    for (const z of range(-32, 16, 0.37)) {
      const height = ground.base(x, z);
      assert.ok(Number.isFinite(height), `${x} ${z}`);
      const [u, v] = toTrench(x, z);
      const outside = u < -3 || u > TRENCH_LENGTH + 6 || Math.abs(v) > 8.5;
      const change = height - before.base(x, z);
      assert.ok(Math.abs(change) < (outside ? 1e-6 : 1.35), `${x} ${z}: ${change}`);
    }
  }
});

test('the trench is as deep as planned', () => {
  const [x, z] = fromTrench(23, 0);
  assert.ok(before.base(x, z) - ground.base(x, z) > TRENCH.deep * 0.8);
});

test('the fine and the coarse grid meet without a step', () => {
  const seam = (land: Ground): number =>
    Math.max(...range(-18, 2, 0.11).map((z) => Math.abs(land.base(62.999, z) - land.base(63.001, z))));
  assert.ok(seam(ground) < seam(before) + 0.01);
});

test('the ramp ends on ground a foot can step on', () => {
  const sill = toWorld(DOOR.hinge.x, DOOR.hinge.y, DOOR.z);
  const foot = toWorld(DOOR.hinge.x + 1.87, -0.55, DOOR.z);
  const drop = sill[1] - ground.base(foot[0], foot[2]);
  assert.ok(drop > 0.45 && drop < 0.65, `${drop} below the sill`);
});

test('no step on the way from the ramp into the valley is higher than a stair', () => {
  const heights = range(DOOR.hinge.x + 0.4, 14, 0.25).map((x) => {
    const at = toWorld(x, 0, DOOR.z);
    return ground.base(at[0], at[2]);
  });
  heights.slice(1).forEach((height, i) => assert.ok(near(height, heights[i], 0.25), `step ${i}: ${height}`));
});

test('the cabin, the hatch and the ramp stay free', () => {
  const circles = solids();
  for (const z of range(-2, 1.1, 0.1)) {
    const at = toWorld(0, 0, z);
    assert.ok(fits(circles, at[0], at[2]), `cabin at ${z}`);
  }
  for (const x of range(0, 9, 0.1)) {
    const at = toWorld(x, 0, DOOR.z);
    assert.ok(fits(circles, at[0], at[2]), `way out at ${x}`);
  }
});

test('nobody gets into the hull but through the hatch', () => {
  const circles = solids();
  const enters = (angle: number): boolean => {
    const startX = Math.cos(angle) * 7;
    const startZ = -1.8 + Math.sin(angle) * 9;
    for (const share of range(0, 1, 0.005)) {
      const x = startX * (1 - share);
      const z = startZ + (-1.8 - startZ) * share;
      const at = toWorld(x, 0, z);
      if (!fits(circles, at[0], at[2])) return false;
      const inHatch = x > 0 && Math.abs(z - DOOR.z) < 1;
      if (share > 0.85 && !inHatch) return true;
    }
    return false;
  };
  const holes = range(0, 2 * Math.PI, Math.PI / 360).filter(enters);
  assert.deepEqual(holes, []);
});

test('what broke off lies around the trench and not on the way out', () => {
  assert.ok(DEBRIS.length >= 25 && DEBRIS.length <= 60, `${DEBRIS.length} pieces`);
  for (const piece of DEBRIS) {
    const [x, z] = fromTrench(piece.u, piece.v);
    const at = toShip(x, ground.base(x, z), z);
    const onWay = at[0] > 1.6 && at[0] < 7 && Math.abs(at[2] - DOOR.z) < 1.1;
    assert.ok(!onWay, `${piece.name} lies on the way out`);
  }
});

test('all circles are finite and of a sensible size', () => {
  const circles = solids();
  assert.ok(circles.length < 90);
  for (const [x, z, radius] of circles) assert.ok(Number.isFinite(x + z) && radius > 0 && radius < 3);
});

test('nothing grows in the trench or around the crawlers, and every other plant stays where it was', () => {
  const bytes = top.buffer.slice(top.byteOffset, top.byteOffset + top.byteLength);
  const grown = (bare?: Vec3[]): Plant[] => {
    const { planted } = openGround({ top: bytes, info: { ...structuredClone(info), bare } });
    return Object.values(planted!.lists).flat();
  };
  const all = grown();
  const left = grown(bareGround());
  const places = new Set(all.map(String));
  assert.ok(left.length > all.length * 0.97 && left.length < all.length, `${left.length} of ${all.length}`);
  assert.ok(left.every((plant) => places.has(String(plant))));
  for (const [x, , z] of left) {
    assert.ok(near(ground.base(x, z), before.base(x, z), 0.05), `a plant at ${x} ${z} stands on moved ground`);
    for (const at of LANDED) assert.ok(Math.hypot(x - at.x, z - at.z) > 11);
  }
});
