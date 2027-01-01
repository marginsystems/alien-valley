import test from 'node:test';
import assert from 'node:assert/strict';
import { Drive, S } from '../../src/ride/drive.ts';
import { Follow, LATE, pack } from '../../src/ride/follow.ts';
import type { RideWant } from '../../src/ride/types.ts';
import type { Ground, Place } from '../../src/world/types.ts';
import { dice, flat, valley } from '../pod/ground.ts';

interface Line {
  ground: Ground;
  start: Place;
  seconds?: number;
  late?: number;
  jitter?: number;
  loss?: number;
  seed?: number;
  dt?: number;
  want?: (t: number) => RideWant;
}
interface Apart {
  far: number[];
  jerk: number;
  turn: number;
  hub: number;
  own: number;
  mid: number;
  most: number;
}

function together({
  ground,
  start,
  seconds = 30,
  late = 0.08,
  jitter = 0,
  loss = 0,
  seed = 3,
  dt = 1 / 60,
  want = (t) => ({ drive: 0.9, steer: Math.sin(t * 0.8) }),
}: Line) {
  const a = new Drive(ground, start),
    b = new Drive(ground, start),
    f = new Follow(),
    r = dice(seed),
    line: [number, number[]][] = [],
    past: number[][] = [],
    out = { far: [] as number[], jerk: 0, turn: 0, hub: 0, own: 0 } as Apart;
  let got: number[] | null = null,
    t = 0,
    send = 0,
    v: number[] | null = null,
    w: number | null = null,
    ov = [0, 0];
  for (; t < seconds; t += dt) {
    const o0 = Float64Array.from(a.seen);
    a.update(dt, want(t));
    const ox = (a.seen[S.x] - o0[S.x]) / dt,
      oz = (a.seen[S.z] - o0[S.z]) / dt;
    if (t > 1) out.own = Math.max(out.own, Math.hypot(ox - ov[0], oz - ov[1]));
    ov = [ox, oz];
    past.push([a.now[S.x], a.now[S.z], a.now[S.yaw], a.now[S.v]]);
    if (t >= send) {
      send += 0.1;
      if (r() >= loss) line.push([t + late + r() * jitter, pack(a, true)]);
    }
    line.sort((p, q) => p[0] - q[0]);
    while (line.length && line[0][0] <= t) {
      got = JSON.parse(JSON.stringify(line.shift()![1])) as number[];
      f.take(got);
    }
    const s0 = Float64Array.from(b.seen);
    f.run(b, got, dt);
    const s = b.seen,
      vx = (s[S.x] - s0[S.x]) / dt,
      vz = (s[S.z] - s0[S.z]) / dt,
      yaw = (s[S.yaw] - s0[S.yaw]) / dt;
    if (t > 2) {
      const back = past[past.length - 1 - Math.round((late + LATE + jitter * 0.1) / dt)];
      out.far.push(Math.hypot(s[S.x] - back[0], s[S.z] - back[1]));
      if (v) out.jerk = Math.max(out.jerk, Math.hypot(vx - v[0], vz - v[1]));
      if (w != null) out.turn = Math.max(out.turn, Math.abs(yaw - w));
      for (let i = 0; i < 8; i++) out.hub = Math.max(out.hub, Math.abs(s[S.hub + i] - s0[S.hub + i]));
    }
    v = [vx, vz];
    w = yaw;
  }
  out.far.sort((p, q) => p - q);
  out.mid = out.far[out.far.length >> 1];
  out.most = out.far.at(-1)!;
  return { ...out, a, b, f };
}
test('ten whole numbers, small ones', () => {
  const d = new Drive(flat, { x: 20, z: -31, heading: 9 });
  d.update(1, { drive: 1, steer: -1 });
  const p = pack(d, true);
  assert.ok(p.length <= 12 && p.every(Number.isInteger) && p.every((v) => Math.abs(v) < 2 ** 31));
});
test('on a good line the copy drives the same way, smoothly', () => {
  const o = together({ ground: valley(), start: valley().starts[0] });
  console.log(
    'good line',
    o.mid.toFixed(3),
    o.most.toFixed(3),
    'jerk',
    o.jerk.toFixed(2),
    'driver',
    o.own.toFixed(2),
    'turn',
    o.turn.toFixed(3),
  );
  assert.ok(o.mid < 0.12 && o.most < 0.6);
  assert.ok(o.jerk < Math.max(0.6, o.own * 1.1 + 0.1), `jumps by ${o.jerk} m/s`);
});
test('late by up to 120 ms and one in eight lost: still no jumps', () => {
  const o = together({ ground: valley(), start: valley().starts[2], jitter: 0.12, loss: 0.12, seconds: 60 });
  console.log(
    'bad line',
    o.mid.toFixed(3),
    o.most.toFixed(3),
    'jerk',
    o.jerk.toFixed(2),
    'driver',
    o.own.toFixed(2),
    'turn',
    o.turn.toFixed(3),
  );
  assert.ok(o.mid < 0.5 && o.most < 3);
  assert.ok(o.jerk < Math.max(0.8, o.own * 1.4), `jumps by ${o.jerk} m/s`);
});
test('its feet stand on its own ground', () => {
  const o = together({ ground: valley(), start: valley().starts[4], jitter: 0.05 });
  for (let i = 0; i < 8; i++) if (o.b.on[i]) assert.ok(Math.abs(o.b.now[S.hub + i] - o.b.under[i]) < 0.12);
});
test('silence: it rolls out and stands, and a far packet puts it there', () => {
  const g = flat,
    a = new Drive(g),
    b = new Drive(g),
    f = new Follow();
  let p: number[] | null = null;
  for (let i = 0; i < 180; i++) {
    a.update(1 / 60, { drive: 1 });
    if (i % 6 === 0) p = pack(a);
    f.run(b, p, 1 / 60);
  }
  const x = b.now[S.z];
  for (let i = 0; i < 240; i++) f.run(b, p, 1 / 60);
  assert.ok(b.now[S.z] - x < 9 && b.now[S.z] > x);
  const z = b.now[S.z];
  for (let i = 0; i < 60; i++) f.run(b, p, 1 / 60);
  assert.ok(b.now[S.z] - z < 0.05);
  a.place(-30, 20, 2);
  a.time += 10;
  f.run(b, pack(a), 1 / 60);
  assert.ok(Math.hypot(b.now[S.x] + 30, b.now[S.z] - 20) < 0.1);
  f.run(b, ['x', 1], 1 / 60);
  f.run(b, null, 1 / 60);
  assert.ok(Number.isFinite(b.now[S.y]));
});
test('far out in the wide valley it is followed as well', () => {
  const b = new Drive(flat),
    f = new Follow();
  f.run(b, [100, 215e3, -215e3, 0, 0, 0, 0, 0, 0, 0], 1 / 60);
  assert.ok(Math.hypot(b.now[S.x] - 215, b.now[S.z] + 215) < 0.1);
});
test('a packet from nowhere moves nothing', () => {
  const b = new Drive(flat),
    f = new Follow();
  f.run(b, [0, 2e9, 0, 0, 0, 0, 0, 0, 0, 0], 1 / 60);
  f.run(b, [100, 0, 0, 0, 9e6, 0, 0, 0, 0, 0], 1 / 60);
  assert.equal(f.seen.length, 0);
  assert.ok(Math.hypot(b.now[S.x], b.now[S.z]) < 0.1);
});
test('whoever takes the wheel goes on from where the copy was', () => {
  const o = together({ ground: valley(), start: valley().starts[1], seconds: 8 }),
    b = o.b,
    at = [b.now[S.x], b.now[S.z]];
  b.update(1 / 60, { drive: 1 });
  assert.ok(Math.hypot(b.now[S.x] - at[0], b.now[S.z] - at[1]) < 0.4);
  const p = pack(b);
  assert.ok(Math.abs(p[0] / 1000 - o.a.time) < 1);
});
