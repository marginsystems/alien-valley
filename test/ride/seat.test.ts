import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Group, Matrix4, PerspectiveCamera, Quaternion, Vector3 } from 'three';
import { Body, J, spots } from '../../src/people/body.ts';
import { Motion } from '../../src/people/motion.ts';
import type { ExplorerState } from '../../src/people/types.ts';
import { COUNT, drape } from '../../src/people/plan.ts';
import { unpack } from '../../src/people/suit.ts';
import { atBrace, atWheel, grips } from '../../src/ride/hands.ts';
import { BELT, K, HELM, LADDER, PACE, PEDAL, RANGES, SEATS, shift, type Triple } from '../../src/ride/plan.ts';
import type { Ride } from '../../src/ride/types.ts';
import { Drive, S } from '../../src/ride/drive.ts';
import { Boarding } from '../../src/ride/boarding.ts';

test('each hand follows the steering rim at every lock on a pitched crawler', () => {
  const motion = Object.assign(Object.create(Motion.prototype) as Motion, {
    body: new Body(),
    sit: new Body(),
    seat: 1,
    spots: spots(),
  });
  const hands = grips(),
    turn = new Quaternion().setFromAxisAngle(new Vector3(-1, 0.4, 0.2).normalize(), 0.41);
  const eye = new Vector3(...SEATS[0])
    .multiplyScalar(K)
    .applyQuaternion(turn)
    .add(new Vector3(21, 2.7, -19));
  for (let step = -20; step <= 20; step++) {
    atWheel(hands, step / 20);
    motion.ride(0, { seat: { hands, eye, turn }, yaw: 0.4, pitch: -0.1 } as Partial<ExplorerState> as ExplorerState);
    hands.forEach(({ wrist }, i) => {
      const want = wrist.clone().applyQuaternion(turn).add(eye);
      assert.ok(want.distanceTo(motion.spots[i ? J.hand_r : J.hand_l]) < 0.001, 'grip slipped at ' + step);
    });
  }
});

test('passengers brace against their own fixed handles', () => {
  const turn = new Quaternion();
  for (const i of [1, 2, 3]) {
    const motion = Object.assign(Object.create(Motion.prototype) as Motion, {
      body: new Body(),
      sit: new Body(),
      seat: 1,
      spots: spots(),
    });
    const hands = atBrace(i),
      eye = new Vector3(...SEATS[i]).multiplyScalar(K);
    motion.ride(0, { seat: { hands, eye, turn }, yaw: 0.12, pitch: -0.45 } as Partial<ExplorerState> as ExplorerState);
    hands.forEach(({ wrist }, j) => {
      const gap = wrist
        .clone()
        .add(eye)
        .distanceTo(motion.spots[j ? J.hand_r : J.hand_l]);
      assert.ok(gap < 0.001, 'seat ' + i + ' wrist ' + j + ' off by ' + gap);
    });
  }
});

test('the dressed knees clear the wheel, heels touch the deck and toes meet both treads', () => {
  const bytes = readFileSync('public/people/suit.bin');
  const { geometry: g, seated } = unpack(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength));
  const motion = Object.assign(Object.create(Motion.prototype) as Motion, {
    body: new Body(),
    sit: new Body(),
    seat: 1,
    spots: spots(),
  });
  motion.ride(0, {
    seat: { eye: new Vector3(...SEATS[0]).multiplyScalar(K), turn: new Quaternion(), hands: atWheel(grips(), 0) },
    yaw: 0,
    pitch: 0,
  } as Partial<ExplorerState> as ExplorerState);
  const mats = Array.from({ length: COUNT }, () => new Matrix4());
  drape(motion.body, motion.spots, mats, 0);
  const ring = new Matrix4()
    .makeRotationX(HELM.tilt)
    .setPosition(...(HELM.at.map((x) => x * K) as Triple))
    .invert();
  const pads = PEDAL.pads.map(([x, w]) => ({
    inv: new Matrix4()
      .makeRotationX(PEDAL.tilt)
      .setPosition(x * K, PEDAL.y * K, PEDAL.z * K)
      .invert(),
    half: 0.5 * w,
    gap: Infinity,
  }));
  let gap = Infinity,
    floor = Infinity;
  const p = new Vector3(),
    v = new Vector3(),
    tmp = new Vector3();
  const { position, skinWeight, skinIndex } = g.attributes;
  assert.ok(seated.legs > 0 && seated.legs < seated.left && seated.left < seated.both);
  for (const i of new Set(g.index!.array.subarray(0, seated.legs))) {
    v.fromBufferAttribute(position, i);
    p.set(0, 0, 0);
    for (let j = 0; j < 4; j++) {
      const weight = skinWeight.getComponent(i, j);
      if (weight) p.addScaledVector(tmp.copy(v).applyMatrix4(mats[skinIndex.getComponent(i, j)]), weight);
    }
    floor = Math.min(floor, p.y);
    tmp.copy(p).applyMatrix4(ring);
    gap = Math.min(gap, Math.hypot(Math.hypot(tmp.x, tmp.y) - HELM.radius * K, tmp.z) - 0.027 * K);
    for (const pad of pads) {
      tmp.copy(p).applyMatrix4(pad.inv);
      pad.gap = Math.min(
        pad.gap,
        Math.max(Math.abs(tmp.x) - pad.half * K, Math.abs(tmp.y) - PEDAL.half * K, Math.abs(tmp.z) - PEDAL.depth * K),
      );
    }
  }
  assert.ok(gap > 0.025, 'knee clearance ' + gap);
  assert.ok(Math.abs(floor - 0.21 * K) < 0.002, 'heel ' + floor);
  for (const pad of pads) assert.ok(pad.gap >= -0.001 && pad.gap < 0.009, 'rubber tread ' + pad.gap);
});

test('the ladder stays between both tracks over full travel and both eyes stay out of the shell', () => {
  assert.ok(BELT.z - (BELT.span + BELT.r) - LADDER.half > 0.23);
  for (const side of [-1, 1])
    for (const inward of [false, true]) {
      const camera = new PerspectiveCamera(),
        group = new Group();
      group.rotation.set(0.12, 0.75, -0.04);
      group.position.set(-40, 2, 35);
      group.updateMatrixWorld();
      const climb = new Boarding({ group } as Ride, side, inward, camera);
      let frames = 0,
        above = false,
        below = false;
      while (!climb.step(1 / 60)) {
        if (!climb.ladder) continue;
        climb.pose(camera);
        const p = group.worldToLocal(camera.position.clone());
        assert.ok(p.x * side > (LADDER.x + 0.48) * K);
        above ||= p.y > 0.85;
        below ||= p.y < -0.5;
        for (const hand of climb.hands) assert.ok(hand.matrix.elements.every(Number.isFinite));
        assert.ok(++frames < 100);
      }
      assert.ok(above && below && frames > 86);
    }
});

test('manual ranges brake progressively and automatic keeps the original top, reverse and boost', () => {
  const d = new Drive({ half: 2000, height: () => 0 }, { x: 0, z: 0, heading: 0 });
  const travel = (gear: number, boost = false, drive = 1) => {
    for (let i = 0; i < 6 * 60; i++) d.update(1 / 60, { gear, drive, boost });
    return d.now[S.v];
  };
  let gear = shift(0, 'BracketLeft', 0);
  for (let i = 1; i <= 3; i++) {
    assert.equal(gear, i);
    assert.ok(Math.abs(travel(gear) - RANGES[i]) < 0.02);
    gear = shift(gear, 'BracketRight', d.now[S.v]);
  }
  assert.equal(gear, 3);
  const before = d.now[S.v];
  d.update(1 / 60, { gear: 1, drive: 1 });
  assert.ok(before - d.now[S.v] < 0.12);
  assert.ok(Math.abs(travel(1) - RANGES[1]) < 0.02);
  assert.equal(shift(gear, 'Digit0', 4), 0);
  assert.ok(Math.abs(travel(0, true) - PACE.boost) < 0.02);
  assert.ok(Math.abs(travel(1, false, -1) + PACE.back) < 0.02);
});
