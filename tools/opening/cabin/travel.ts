import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import * as T from 'three';
import { Controls, shoulder, type Pivots } from '../../../src/opening/cabin/controls.ts';
import { readCabin } from '../../../src/opening/cabin/mesh.ts';
import { BANG, BLACK_OUT, SWAP, beat } from '../../../src/opening/story.ts';
import { FlightPath } from '../../../src/opening/path.ts';
import { Head } from '../../../src/opening/head.ts';
import { emptyMood, setBeat } from '../../../src/opening/light.ts';
import { EYE, ROOM } from '../../../src/opening/plan.ts';

const bytes = gunzipSync(await readFile('public/opening/cabin/cabin.bin'));
const { geometry, joints } = readCabin(Uint8Array.from(bytes).buffer);
const linkage = geometry.get('linkage');
assert.ok(linkage);
const positions = linkage.getAttribute('position');
const tags = linkage.getAttribute('tag');
assert.ok(positions instanceof T.BufferAttribute && tags instanceof T.BufferAttribute);
const names = Object.keys(joints) as (keyof Pivots)[];
const group = (name: keyof Pivots): number => names.indexOf(name);
const counts = names.map(() => 0);
const point = new T.Vector3();
const indices = linkage.getIndex();
assert.ok(indices);
for (let i = 0; i < indices.count; i += 3) {
  const index: number = tags.getW(indices.getX(i)) - 2;
  assert.ok(names[index]);
  counts[index]++;
  for (const j of [1, 2]) assert.equal(tags.getW(indices.getX(i + j)) - 2, index);
}
assert.ok(counts.every((count) => count > 0));

const sweep = (controls: Controls): void => {
  for (let i = 0; i < positions.count; i++) {
    const index = tags.getW(i) - 2;
    const { x, y, z } = point.fromBufferAttribute(positions, i).applyMatrix4(controls.matrices[index]);
    assert.ok(y >= 0 && z >= ROOM.back && z <= ROOM.nose, names[index]);
    for (let j = 1; j < ROOM.side.length; j++) {
      const [a, b] = ROOM.side[j - 1];
      const [c, d] = ROOM.side[j];
      assert.ok((Math.abs(x) - a) * (d - b) <= (y - b) * (c - a), names[index]);
    }
  }
};

const path = new FlightPath(() => 0);
const pose = { at: new T.Vector3(), turn: new T.Quaternion() };
for (const side of [-1, 1]) {
  const head = new Head();
  const mood = emptyMood();
  for (const offset of [null, -0.2, 0.2]) {
    const seat = new T.Vector3(...EYE.seat);
    if (offset !== null) seat.x += offset;
    let last = seat.x;
    for (let i = 0; i <= 500; i++) {
      const angle = Math.min(i, 500 - i) * 0.01;
      head.look.yaw = side * angle;
      head.update(1 / 60, { time: 8, shake: 0, drag: 0, slack: 0, rise: 0 });
      const sight = point.set(0, 0, 1).applyQuaternion(head.turn);
      const eye = offset === null ? head.place : seat;
      const x = shoulder(eye, sight, mood.screen);
      if (angle <= 1.46) assert.equal(x, eye.x);
      if (i === 250) assert.ok(x * side > 0.32);
      assert.ok(Math.abs(x - last) < (offset === null ? 0.007 : 0.01));
      last = x;
    }
  }
  mood.screen.speed = 0;
  mood.screen.time = 40;
  const standing = head.place.clone().setX(0.2);
  const back = point.set(side, 0, -1).normalize();
  assert.equal(shoulder(standing, back, mood.screen), standing.x);
}
const skip = new Controls(joints);
const idle = emptyMood();
const socket = skip.spark.clone();
for (const time of [26.4, 36, 44, 0, 8]) {
  setBeat(idle, beat(time), time, path.pose(time, pose).turn);
  skip.update(1 / 60, idle.screen, idle.weight);
  assert.ok(socket.equals(skip.spark));
}
for (let i = 0; i < 60; i++) {
  const time = BLACK_OUT + i / 60;
  setBeat(idle, beat(time), time, path.pose(time, pose).turn);
  skip.update(1 / 60, idle.screen, idle.weight);
}
assert.ok(skip.spark.y < socket.y - 0.33);
assert.ok(point.setFromMatrixPosition(skip.matrices[group('breakers')]).length() > 0.012);

for (const rate of [30, 60, 120]) {
  const controls = new Controls(joints);
  const mood = emptyMood();
  const turn = new T.Quaternion();
  const before = controls.spark.clone();
  const previous = before.clone();
  let fastest = 0;
  const angle = new T.Euler(0, 0, 0, 'YXZ');
  for (let i = 0; i <= rate * 44; i++) {
    const time = i / rate;
    const state = beat(time);
    const attitude =
      time < SWAP ? turn.setFromEuler(angle.set(state.pitch, state.heading, state.roll)) : path.pose(time, pose).turn;
    setBeat(mood, state, time, attitude);
    if (i === Math.round(BANG * rate) || i === Math.round((BANG + 0.35) * rate)) controls.trip();
    controls.update(1 / rate, mood.screen, mood.weight);
    if (i % (rate / 10) === 0 && rate === 60) sweep(controls);
    const speed = previous.distanceTo(controls.spark) * rate;
    fastest = Math.max(fastest, speed);
    previous.copy(controls.spark);
    const pop = point.setFromMatrixPosition(controls.matrices[group('breakers')]).length();
    if (time < BANG) {
      assert.equal(pop, 0);
      assert.ok(before.equals(controls.spark));
    }
    if (time > BANG + 0.12) assert.ok(Math.abs(pop - 0.013) < 1e-6);
    if (time > BANG + 0.8) assert.ok(controls.spark.y < before.y - 0.33);
    assert.ok(Math.abs(controls.matrices[group('driver')].elements[12]) <= 0.086);
    for (const m of controls.matrices) assert.ok(Math.abs(m.determinant() - 1) < 1e-6);
  }
  assert.ok(fastest < 4 && fastest > 1);
  console.log(rate, 'Hz, fastest cable tip', fastest.toFixed(3), 'm/s');
}
