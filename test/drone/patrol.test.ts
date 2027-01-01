import assert from 'node:assert/strict';
import { test } from 'node:test';
import { flatDistance } from '../../src/drone/math.ts';
import { Patrol, keepAwayFromHomes, keepAwayFromObstacles, patrolsOf } from '../../src/drone/patrol.ts';
import { FLIGHT } from '../../src/drone/tuning.ts';
import { flatGround, home, valley } from './valley.ts';

test('a way right over a home is pushed out to the full distance', () => {
  for (const aside of [0, 0.01, 0.3, 12]) {
    const point = { x: home.x + aside, z: home.z };
    keepAwayFromHomes(point, [home]);
    assert.ok(Math.abs(flatDistance(point, home) - FLIGHT.homeDistance) < 1e-6);
  }
});

test('a way that bends round a home stays outside after it is smoothed', () => {
  const around = (share: number, out: { x: number; z: number }): void => {
    const angle = share * Math.PI;
    out.x = home.x + Math.cos(angle) * FLIGHT.homeDistance;
    out.z = home.z + Math.sin(angle) * FLIGHT.homeDistance;
  };
  const { track } = new Patrol({ ground: valley, way: around, homes: [home] });
  for (const point of track) assert.ok(flatDistance(point, home) > FLIGHT.homeDistance - 1e-6);
});

test('a way right through a solid is pushed out of it, also from its middle', () => {
  const solid = { ...flatGround, room: (x: number, z: number) => Math.hypot(x, z) - 2 };
  for (const x of [0, 0.5, -3]) {
    const point = { x, z: 0 };
    keepAwayFromObstacles(point, solid);
    assert.ok(solid.room(point.x, point.z) > 3);
  }
  const bend = (share: number, out: { x: number; z: number }): void => {
    const angle = share * Math.PI;
    out.x = Math.cos(angle) * 5.1;
    out.z = Math.sin(angle) * 5.1;
  };
  const { track } = new Patrol({ ground: solid, way: bend, share: 0.9 });
  for (const { x, z } of track) assert.ok(solid.room(x, z) > 3);
});

test('a solid on the border of a home is passed without entering either', () => {
  const edge = { x: home.x + FLIGHT.homeDistance, z: home.z };
  const ground = { ...flatGround, room: (x: number, z: number) => flatDistance({ x, z }, edge) - 2 };
  const along = (share: number, out: { x: number; z: number }): void => {
    out.x = home.x + 20;
    out.z = home.z + (share - 0.5) * 120;
  };
  const { track } = new Patrol({ ground, way: along, share: 0.99, homes: [home] });
  for (const point of track) {
    assert.ok(ground.room(point.x, point.z) > 3);
    assert.ok(flatDistance(point, home) > FLIGHT.homeDistance - 1e-3);
  }
});

test('a patrol with a single stop hovers there', () => {
  const patrol = new Patrol({ ground: valley, way: valley.roam, share: 0.3, stops: 1 });
  const place = patrol.at(patrol.stops[0]!.travelled, { x: 0, y: 0, z: 0 });
  for (let clock = 0; clock < 60; clock += 7) assert.ok(flatDistance(patrol.poseAt(clock), place) < 3);
});

for (const number of [1, 2, 3, 7]) {
  test(`valley ${number}: everybody sees the same patrols`, () => {
    const mine = patrolsOf(valley, number, [home]);
    const yours = patrolsOf(valley, number, [home]);
    assert.ok(mine.length >= 4);
    for (const { x, z } of mine.flatMap((patrol) => patrol.track)) assert.ok(valley.room(x, z) > 3);
    mine.forEach((patrol, i) => {
      for (let clock = 0; clock < patrol.period; clock += 3.7) {
        assert.deepEqual(patrol.poseAt(clock), yours[i]!.poseAt(clock));
      }
    });
  });

  test(`valley ${number}: patrols keep off the ground, away from the pod, and never jump`, () => {
    patrolsOf(valley, number, [home]).forEach((patrol, i) => {
      let before = patrol.poseAt(0);
      for (let clock = 0; clock < patrol.period * 1.02; clock += 0.5) {
        const pose = patrol.poseAt(clock);
        const above = pose.y - valley.height(pose.x, pose.z);
        assert.ok(above > 2, `patrol ${i} is ${above.toFixed(2)} m over the ground`);
        assert.ok(flatDistance(pose, home) > 24, `patrol ${i} comes to the pod`);
        const step = Math.hypot(pose.x - before.x, pose.y - before.y, pose.z - before.z);
        assert.ok(step < FLIGHT.pace * 1.6, `patrol ${i} jumps ${step.toFixed(1)} m in half a second`);
        before = pose;
      }
    });
  });
}

test('a hover starts at the time the timetable gives', () => {
  const [patrol] = patrolsOf(valley, 1, [home]);
  for (const stop of patrol!.stops) assert.equal(patrol!.poseAt(patrol!.startOf(stop) + 0.1).stop, stop);
});
