import test from 'node:test';
import assert from 'node:assert/strict';
import { createDoor } from '../../src/pod/door.ts';
import { stand, type Soil } from '../../src/pod/level.ts';
import { createWalk, sweep, type Walk } from '../../src/pod/walk.ts';
import { DOOR, FLOOR, HULL, LEG, MAN, RAMP, ROOM, strut } from '../../src/pod/plan.ts';
import type { Place, Point } from '../../src/world/types.ts';
import { flat, slope, valley, dice } from './ground.ts';

const DT = 1 / 60;
const setUp = (ground: Soil = flat, place: Place = { x: 0, z: 0, heading: 0 }, open = true) => {
  const spot = stand(ground, place),
    door = createDoor(open),
    walk = createWalk({ spot, angle: () => door.angle });
  return { spot, door, walk };
};
const hall = (q: Point) => q.x > ROOM.right && q.x < ROOM.left && q.z > ROOM.back && q.z < ROOM.front;

function stuck(walk: Walk, q: Point, r: number, eps = 0.004) {
  const rr = r - eps,
    n = 48;
  for (let i = 0; i < n; i++)
    for (const k of [1, 0.5]) {
      const x = q.x + Math.sin((i / n) * 6.2832) * rr * k,
        z = q.z + Math.cos((i / n) * 6.2832) * rr * k;
      const gate = Math.abs(x) < DOOR.half && z >= ROOM.front - 1e-9 && z < HULL.deep + 0.5;
      if (walk.outside(x, z) < 0 && !gate && !hall({ x, z })) return `wall at ${x.toFixed(2)}, ${z.toFixed(2)}`;
    }
  for (const t of walk.things) {
    const dx = t.bx - t.ax,
      dz = t.bz - t.az,
      l = dx * dx + dz * dz,
      k = l ? Math.min(1, Math.max(0, ((q.x - t.ax) * dx + (q.z - t.az) * dz) / l)) : 0;
    if (Math.hypot(q.x - t.ax - dx * k, q.z - t.az - dz * k) < rr + t.r) return 'leg or rail';
  }
}
function cut(angle: number, walk: Walk, q: Point, r: number, eps = 0.02) {
  if (Math.abs(q.x) > DOOR.leaf.half) return false;
  const { hinge: h, leaf: l } = DOOR,
    c = Math.cos(angle),
    s = Math.sin(angle),
    foot = walk.feet(q.z);
  for (let i = 0; i <= 80; i++)
    for (const w of [-l.plug, 0, l.out]) {
      const u = (l.drop * i) / 80,
        y = h.y - u * c + w * s,
        z = h.z + u * s + w * c;
      if (y > foot + 0.05 && y < foot + MAN.tall - 0.02 && Math.abs(z - q.z) < r - eps) return true;
    }
  return false;
}

test('the door takes 2.4 s both ways, starts and stops softly', () => {
  for (const to of [true, false]) {
    const d = createDoor(!to);
    d.ask(to);
    let t = 0,
      was = d.open,
      v = 0,
      jerk = 0;
    while (d.open !== +to && t < 5) {
      d.update(DT);
      t += DT;
      const n = (d.open - was) / DT;
      jerk = Math.max(jerk, Math.abs(n - v));
      v = n;
      was = d.open;
    }
    assert.ok(Math.abs(t - DOOR.time) < 0.12, `${to ? 'open' : 'shut'} after ${t.toFixed(2)} s`);
    assert.ok(jerk < 0.1, `speed jumps by ${jerk.toFixed(3)}`);
  }
});
test('the door can turn back halfway without a jump', () => {
  const d = createDoor(false);
  d.ask(true);
  for (let i = 0; i < 70; i++) d.update(DT);
  const at = d.open;
  assert.ok(at > 0.3 && at < 0.7, `${at}`);
  d.ask(false);
  let was = d.angle,
    v: number | null = null,
    worst = 0,
    t = 0;
  while (d.open > 0 && t < 5) {
    d.update(DT);
    t += DT;
    const n = d.angle - was;
    if (v !== null) worst = Math.max(worst, Math.abs(n - v));
    v = n;
    was = d.angle;
  }
  assert.equal(d.open, 0);
  assert.ok(worst < 0.004, `angle speed jumps by ${worst}`);
});
test('the door moves the same whatever the frame rate', () => {
  const run = (dt: number) => {
    const d = createDoor(false);
    d.ask(true);
    for (let t = 0; t < 1.2 - 1e-6; t += dt) d.update(dt);
    return d.open;
  };
  assert.ok(Math.abs(run(1 / 30) - run(1 / 120)) < 0.006);
});
test('the struts can be built: one rod in one sleeve, never pushed too far in or pulled out', () => {
  let was = 0,
    short = 9,
    long = 0;
  for (let i = 0; i <= 60; i++) {
    const { length } = strut((DOOR.angle * i) / 60);
    assert.ok(length > was, 'gets longer all the way');
    was = length;
    short = Math.min(short, length);
    long = Math.max(long, length);
  }
  assert.ok(long < 2 * short - 0.2, `${short.toFixed(2)} to ${long.toFixed(2)} m`);
  const a = strut(0),
    h = DOOR.hinge,
    f = DOOR.strut.foot,
    arm = Math.abs((a.y - f.y) * (h.z - f.z) - (a.z - f.z) * (h.y - f.y)) / a.length;
  assert.ok(arm > 0.12, `lever ${arm.toFixed(3)} m`);
});

test('stands level on every open place of the valley, with all pads on the ground', () => {
  const ground = valley();
  let worst = 0,
    steep = 0;
  for (const s of ground.starts)
    for (let h = 0; h < 6.2; h += 0.8) {
      const spot = stand(ground, { ...s, heading: h });
      for (const l of spot.legs) {
        worst = Math.max(worst, Math.abs(l.gap));
        assert.ok(l.slide >= -LEG.in - 1e-6 && l.slide <= LEG.out + 1e-6);
      }
      steep = Math.min(steep, spot.ramp.lean);
      for (let i = -6; i <= 6; i++)
        for (let k = -6; k <= 6; k++)
          assert.ok(spot.at(i * 0.25, k * 0.23) < spot.y + 0.3, 'the belly is clear of the ground');
      let high = -9;
      for (let i = -6; i <= 6; i++) high = Math.max(high, spot.at((i * RAMP.half) / 6, spot.ramp.end) - spot.y);
      assert.ok(
        Math.abs(high - spot.ramp.toe) < 0.08,
        `the toe is ${(spot.ramp.toe - high).toFixed(2)} m off the ground`,
      );
    }
  assert.ok(worst < 0.06, `a pad hangs ${worst.toFixed(3)} m`);
  assert.ok(steep > -0.5, `ramp ${(steep * 57.3).toFixed(0)} degrees`);
});

test('running into every wall at 6 m/s from inside never leaves the room', () => {
  for (const open of [false, true])
    for (const r of [0.25, 0.3, 0.35])
      for (const dt of [1 / 144, 1 / 60, 1 / 20]) {
        const { walk } = setUp(flat, undefined, open);
        for (let a = 0; a < 72; a++) {
          const q = { x: 0, y: FLOOR, z: 0 },
            dx = Math.sin(a * 0.0873),
            dz = Math.cos(a * 0.0873);
          for (let t = 0; t < 1.5; t += dt) {
            q.x += dx * 6 * dt;
            q.z += dz * 6 * dt;
            walk.solve(q, r);
            const s = stuck(walk, q, r);
            assert.ok(!s, `${s}, way ${a * 5}, radius ${r}, dt ${dt.toFixed(3)}`);
            if (!open) assert.ok(q.z < 1.4, 'got out through a wall');
          }
        }
      }
});
test('running at the pod from outside at 6 m/s never gets in except through the open door', () => {
  const ground = valley(),
    place = ground.starts[0];
  for (const open of [false, true])
    for (const dt of [1 / 60, 1 / 20]) {
      const { walk } = setUp(ground, place, open);
      for (let a = 0; a < 90; a++)
        for (const off of [-1.2, -0.5, 0, 0.4, 0.9]) {
          const w = a * 0.0698,
            dx = -Math.sin(w),
            dz = -Math.cos(w),
            q = { x: Math.sin(w) * 5 + dz * off, y: 0, z: Math.cos(w) * 5 - dx * off };
          for (let t = 0; t < 2; t += dt) {
            q.x += dx * 6 * dt;
            q.z += dz * 6 * dt;
            const px = q.x,
              pz = q.z;
            walk.solve(q, 0.3);
            const s = stuck(walk, q, 0.3);
            assert.ok(!s, `${s}, way ${a * 4}, off ${off}`);
            assert.ok(Math.hypot(q.x - px, q.z - pz) < 6 * dt + 0.32, 'thrown aside');
            if (hall(q) && !open) assert.fail('through a closed door');
          }
        }
    }
});
test('sliding along a wall works: running at a slant still moves on', () => {
  const { walk } = setUp(flat, undefined, false),
    q = { x: 0, y: FLOOR, z: 0 };
  for (let i = 0; i < 60; i++) {
    q.x += 4 * DT;
    q.z -= 1 * DT;
    walk.solve(q, 0.3);
  }
  assert.ok(q.x > 0.6 && q.z < -0.5);
});
test('up the ramp and in at the door, the floor under the feet has no step', () => {
  const ground = valley();
  for (const place of ground.starts) {
    const { walk, spot } = setUp(ground, place),
      q = { x: 0.1, y: 0, z: 5 };
    let was: number | null = null,
      worst = 0;
    let n = 0;
    while (q.z > 0.2 && n++ < 400) {
      q.z -= 2 * DT;
      walk.solve(q, 0.3);
      const h = walk.height(q) ?? spot.at(q.x, q.z) - spot.y;
      if (was !== null) worst = Math.max(worst, Math.abs(h - was));
      was = h;
    }
    assert.equal(was, FLOOR);
    assert.ok(worst < 0.09, `a step of ${worst.toFixed(3)} m`);
  }
});
test('a door that closes on somebody pushes them in or out, softly and never through', () => {
  const { spot } = setUp();
  for (const to of [false, true])
    for (let i = 0; i < 60; i++)
      for (const x of [-0.36, -0.1, 0, 0.2, 0.35])
        for (const dt of [1 / 60, 1 / 30]) {
          const door = createDoor(!to),
            walk = createWalk({ spot, angle: () => door.angle }),
            q = { x, y: 0, z: 0.3 + i * 0.06 };
          walk.solve(q, 0.3);
          door.ask(to);
          let worst = 0;
          for (let t = 0; t < 2.6; t += dt) {
            door.update(dt);
            const a = q.x,
              b = q.z;
            walk.solve(q, 0.3);
            worst = Math.max(worst, Math.hypot(q.x - a, q.z - b));
            assert.ok(!stuck(walk, q, 0.3), 'pushed into a wall');
            assert.ok(
              !cut(door.angle, walk, q, 0.3),
              `slab through a body at ${q.z.toFixed(2)}, open ${door.open.toFixed(2)}, from ${(0.3 + i * 0.06).toFixed(2)}`,
            );
          }
          assert.ok(
            worst < 5.5 * dt,
            `moved ${(worst / dt).toFixed(1)} m/s from ${(0.3 + i * 0.06).toFixed(2)}, ${to ? 'opening' : 'closing'}`,
          );
          if (!to) assert.ok(hall(q) || q.z > DOOR.hinge.z + DOOR.leaf.out + 0.29, 'left in the doorway');
        }
});
test("the open door is in nobody's way", () => {
  for (const lean of [-0.1, -0.3, -0.5])
    for (const r of [0.2, 0.3, 0.4])
      assert.equal(
        sweep(DOOR.angle, r, (z) => (z < 1.5 ? FLOOR : FLOOR + (z - 1.5) * Math.tan(lean))),
        null,
      );
});
test('running against the moving door at 6 m/s does not get through it', () => {
  const { spot } = setUp(),
    roll = dice(7);
  for (let n = 0; n < 400; n++) {
    const door = createDoor(true),
      walk = createWalk({ spot, angle: () => door.angle }),
      q = { x: (roll() - 0.5) * 0.6, y: 0, z: 5 * roll() },
      way = roll() < 0.5 ? 1 : -1;
    walk.solve(q, 0.3);
    door.ask(false);
    for (let t = 0; t < 3; t += DT) {
      door.update(DT);
      q.z += way * 6 * DT * (q.z > 6 && way > 0 ? 0 : 1);
      walk.solve(q, 0.3);
      assert.ok(!cut(door.angle, walk, q, 0.3), `through the slab, open ${door.open.toFixed(2)} z ${q.z.toFixed(2)}`);
      assert.ok(!stuck(walk, q, 0.3));
    }
  }
});
test('inside goes smoothly from 0 to 1 over the threshold', () => {
  const { walk } = setUp();
  let was: number | null = null;
  for (let z = 3; z > 0; z -= 0.02) {
    const v = walk.inside({ x: 0, y: FLOOR, z });
    if (was !== null) assert.ok(v >= was && v - was < 0.12);
    was = v;
  }
  assert.equal(was, 1);
  assert.equal(walk.inside({ x: 3, y: 0.5, z: 0 }), 0);
  assert.equal(walk.inside({ x: 0, y: 0.5, z: 2 }), 0);
});
test('a slanted ground keeps the pod level', () => {
  const s = stand(slope(0.12, -0.08), { x: 3, z: 4, heading: 1 });
  assert.ok(s.legs.every((l) => Math.abs(l.gap) < 0.02));
});
