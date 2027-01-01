import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { Vector3 as V } from 'three';
import { PATHS, engines, play, record, type Frame } from './track.ts';
import { flat, slope, valley } from '../pod/ground.ts';
import { Body, J, LINK, REST, limb, reach, spots } from '../../src/people/body.ts';
import { AT, BIND, COUNT, drape } from '../../src/people/plan.ts';
import { Matrix4 } from 'three';
import { unpack } from '../../src/people/suit.ts';
import { Steer } from '../../src/people/steer.ts';
import { HIGH, LOW, SPAN, WIDE, survey } from '../../src/people/mirror.ts';
const ground = valley(),
  start = ground.starts[0],
  all = await engines(),
  here = { x: start.x, z: start.z, heading: 1 };
const HOLDS: Record<string, { middle: number; slide: number; off: number; turn: number }> = {
  made: { middle: 0.08, slide: 0.26, off: 0.2, turn: 75 },
  recorded: { middle: 0.004, slide: 0.02, off: 0.24, turn: 40 },
};
for (const e of all)
  for (const n in PATHS)
    test(`${e.name}: ${n}`, () => {
      const h = HOLDS[e.name],
        fast = n === 'run' || n === 'sharp' || n === 'pace';
      for (const [g, at] of [
        [flat, {}],
        [ground, here],
      ] as const)
        for (const jitter of n === 'walk' ? [0, 0.004] : [0]) {
          const r = play(e, g, record(g, PATHS[n], { ...at, jitter })),
            say = `${n} ${g === flat ? 'flat' : 'valley'} ${JSON.stringify(r, (k, v: unknown) => (k === 'slides' || k === 'floats' ? undefined : v))}`;
          assert.ok(r.middle < h.middle * (e.name === 'made' && fast ? 2 : 1), 'boots hold: ' + say);
          if (g === flat) assert.ok(r.slide < h.slide, 'no step slides: ' + say);
          assert.ok(r.off < h.off, 'stays with the player: ' + say);
          assert.ok(r.turn < h.turn, 'no joint jumps: ' + say);
          if (g === flat) assert.ok(r.sink < 0.012, 'not in the ground: ' + say);
          if (n === 'walk' || n === 'run') assert.ok(r.steps > 9 && r.steps < 20, 'steps: ' + say);
        }
    });
for (const e of all)
  test(`${e.name}: up and down a slope, boots on it`, () => {
    for (const k of [0.3, -0.3]) {
      const g = slope(0, k),
        r = play(e, g, record(g, PATHS.walk));
      assert.ok(r.sink < 0.05 && r.middle < HOLDS[e.name].middle, JSON.stringify({ ...r, slides: 0, floats: 0 }));
    }
  });
for (const e of all)
  test(`${e.name}: looks where the player looks, crouches, jumps, sits`, () => {
    const f = new V(),
      head = (b: Body, yaw: number, pitch: number) => {
        f.set(0, 0, 1).applyQuaternion(b.q[J.Head]);
        const want = new V(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
        return f.angleTo(want);
      };
    let worst = 0;
    play(e, flat, record(flat, PATHS.look), (i, b) => {
      worst = Math.max(worst, head(b, i.yaw, i.pitch));
    });
    assert.ok(worst < 0.45, `head ${worst}`);
    let low = 9,
      tall = 0;
    play(e, flat, record(flat, PATHS.crouch), (i, b, P) => {
      low = Math.min(low, P[J.Head].y);
      tall = Math.max(tall, P[J.Head].y);
    });
    assert.ok(tall > 1.5 && low < tall - 0.28, `${tall} ${low}`);
    let high = 0;
    play(
      e,
      flat,
      record(flat, [
        [0.4, {}],
        [0.1, { jump: true }],
        [1.2, {}],
      ]),
      (i, b, P, m, S) => {
        if (i.air) high = Math.max(high, Math.min(...S.flat().map((p) => p.y)));
      },
    );
    assert.ok(high > 0.5, `boots ${high} m up`);
    const seat = { eye: new V(1, 1.4, 2), turn: BIND.q[J.pelvis].clone() },
      frames = Array.from({ length: 60 }, (): Frame => ({
        dt: 1 / 60,
        x: 1,
        y: 0,
        z: 2,
        yaw: 0,
        pitch: 0,
        vx: 0,
        vz: 0,
        crouch: 0,
        air: false,
        scan: false,
        seat,
      }));
    let last!: V;
    play(e, flat, frames, (i, b, P, m) => {
      last = m.eye.clone();
    });
    assert.ok(last.distanceTo(seat.eye) < 0.09, `eye in the seat ${last.toArray()}`);
  });
test('hips never face backwards from the way and never spin', () => {
  const s = new Steer(0);
  let was = 0;
  for (let i = 0; i < 2000; i++) {
    const a = i / 120,
      face = s.update(1 / 60, { yaw: Math.sin(a), vx: 2 * Math.cos(a * 3), vz: 2 * Math.sin(a * 2) }).face;
    assert.ok(Math.abs(Math.atan2(Math.sin(face - was), Math.cos(face - was))) < 0.6);
    was = face;
  }
});
test('a limb reaches its goal and keeps its length', () => {
  const b = new Body(),
    P = b.place(spots()),
    l = limb('leg_l'),
    to = P[J.foot_l].clone().add(new V(0.05, 0.2, 0.15));
  assert.ok(reach(b, P, 'leg_l', to, new V(0, 0, 1)) < 0.001);
  assert.ok(P[J.foot_l].distanceTo(to) < 0.002);
  assert.ok(Math.abs(P[J.thigh_l].distanceTo(P[J.calf_l]) - l.A) < 1e-6);
  assert.ok(P[J.calf_l].z > P[J.thigh_l].z, 'knee ahead');
});
test('the suit in its own pose is the suit as made', () => {
  const m = drape(
      BIND,
      AT,
      Array.from({ length: COUNT }, () => new Matrix4()),
    ),
    I = new Matrix4();
  for (const a of m) a.elements.forEach((v, i) => assert.ok(Math.abs(v - I.elements[i]) < 1e-6));
  assert.equal(LINK.length, REST.length);
});
test(
  'suit.bin: three versions, every point carried by bones that exist',
  { skip: !existsSync('public/people/suit.bin') },
  () => {
    const b = readFileSync('public/people/suit.bin'),
      { geometry: g, levels } = unpack(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)),
      n = g.attributes.position.count;
    assert.ok(b.length < 1.6e6);
    assert.deepEqual(
      levels.map((l) => l.count > 0),
      [true, true, true],
    );
    assert.ok(levels[0].count / 3 < 95000 && levels[1].count / 3 < 26000 && levels[2].count / 3 < 5000);
    const { skinIndex: s, skinWeight: w, position: p } = g.attributes;
    for (let i = 0; i < n; i++) {
      let sum = 0;
      for (let k = 0; k < 4; k++) {
        assert.ok(s.array[i * 4 + k] < COUNT);
        sum += w.array[i * 4 + k];
      }
      assert.equal(sum, 255);
    }
    assert.ok(g.index!.array.every((i) => i < n));
    let top = 0;
    for (let i = 0; i < n; i++) top = Math.max(top, p.getY(i));
    assert.ok(top > 1.8 && top < 2.0, `tall ${top}`);
  },
);
test('the visor knows where the mountains stand', () => {
  const s = survey(ground, start);
  let r: IteratorResult<unknown, Uint8Array>;
  do r = s.next();
  while (!r.done);
  const d = r.value,
    tops = Array.from({ length: WIDE }, (_, i) => {
      let row = HIGH - 1;
      while (row >= 0 && !d[(row * WIDE + i) * 4 + 3]) row--;
      return LOW + ((row + 1) / HIGH) * SPAN;
    });
  assert.ok(Math.max(...tops) > 0.08 && Math.max(...tops) < LOW + SPAN - 0.02, `highest ${Math.max(...tops)}`);
  assert.ok(Math.min(...tops) > -0.12, `lowest ${Math.min(...tops)}`);
  const i = tops.indexOf(Math.max(...tops)),
    a = ((i + 0.5) / WIDE) * Math.PI * 2 - Math.PI,
    eye = ground.height(start.x, start.z) + 1.8;
  let most = -1;
  for (let m = 260; m < 5200; m += 5)
    most = Math.max(most, Math.atan2(ground.height(start.x + Math.sin(a) * m, start.z + Math.cos(a) * m) - eye, m));
  assert.ok(Math.abs(most - tops[i]) < 0.02, `${most} ${tops[i]}`);
});
