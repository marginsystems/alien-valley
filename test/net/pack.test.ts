import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pack, open } from '../../src/net/pack.ts';
import { Track, LATE } from '../../src/net/track.ts';
import { Room, type RoomOptions } from '../../src/net/room.ts';
import { seeded } from '../../src/animal/random.ts';
import type { BodyState, PageMessage, PublicProfile, Sky, Socket } from '../../src/net/types.ts';

const near = (a: number, b: number, d: number, what: string) =>
  assert.ok(Math.abs(a - b) <= d, `${what}: ${a} for ${b}`);
test('a state says the same after its way over the wire', () => {
  const r = seeded(4),
    body = {
      awake: true,
      out: true,
      air: false,
      scan: true,
      heat: false,
      shut: false,
      down: false,
      seat: { ride: 1, place: 3 },
      x: -201.234,
      y: -3.21,
      z: 199.99,
      yaw: 9.1,
      pitch: -0.4,
      vx: 3.3,
      vz: -5.41,
      crouch: 0.4,
    };
  const animals = Array.from({ length: 60 }, (_, i) => ({
    id: i ? r.int(0, 4095) : 4095,
    kind: r.int(0, 15),
    young: r.chance(0.5),
    passer: r.chance(0.5),
    x: r.range(-320, 320),
    z: r.range(-320, 320),
    yaw: r.range(-7, 7),
    speed: r.range(0, 24),
    what: r.int(0, 4),
  }));
  const sky = {
      wave: 2,
      trouble: true,
      called: true,
      storms: 7,
      from: 4.71,
      since: 61.23,
      next: 180,
      day: 2,
      open: true,
      count: 60,
      beat: 300,
    },
    full = pack(
      body,
      { ride: 1, pack: [1e6, -2, 3, 4, 5, 6, 7, 8, 9, 10] },
      { sky, parked: [{ ride: 0, pack: [1, 2, 3] }], animals: animals.slice(0, 24) },
    );
  assert.ok(full.length <= 240, 'fits: ' + full.length);
  assert.ok(JSON.stringify({ t: 'state', s: full }).length < 2000);
  const o = open(JSON.parse(JSON.stringify(full)) as unknown)!;
  near(o.body.x, body.x, 0.006, 'x');
  near(o.body.z, body.z, 0.006, 'z');
  near(Math.sin(o.body.yaw), Math.sin(body.yaw), 0.001, 'yaw');
  assert.deepEqual(o.body.seat, { ride: 1, place: 3 });
  assert.ok(o.body.scan && !o.body.heat && o.body.out);
  assert.equal(o.drive!.ride, 1);
  assert.equal(o.drive!.pack.length, 10);
  assert.deepEqual(o.keep!.parked, [{ ride: 0, pack: [1, 2, 3] }]);
  assert.deepEqual(
    [o.keep!.sky.wave, o.keep!.sky.storms, o.keep!.sky.called, o.keep!.sky.open, o.keep!.sky.beat],
    [2, 7, true, true, 44],
  );
  near(o.keep!.sky.since, 61.23, 0.006, 'since');
  animals.slice(0, 24).forEach((a, i) => {
    const b = o.keep!.animals[i];
    assert.deepEqual([b.id, b.kind, b.young, b.passer, b.what], [a.id, a.kind, a.young, a.passer, a.what]);
    near(b.x, a.x, 0.021, 'x');
    near(b.z, a.z, 0.021, 'z');
    near(b.speed, a.speed, 0.051, 'speed');
    near(Math.sin(b.yaw), Math.sin(a.yaw), 0.01, 'yaw');
  });
});
test('every seat of every machine survives the way', () => {
  for (let ride = 0; ride < 4; ride++)
    for (let place = 0; place < 4; place++) {
      const b = open(
        pack({
          awake: true,
          out: true,
          x: 1,
          y: 2,
          z: 3,
          yaw: 0,
          pitch: 0,
          vx: 0,
          vz: 0,
          crouch: 0,
          seat: { ride, place },
        }),
      )!.body;
      assert.deepEqual(b.seat, { ride, place });
      assert.ok(b.awake && b.out && !b.drives && !b.keeps);
    }
});
test('not one number of a packet can be out of its bounds', () => {
  const body = {
      awake: true,
      out: true,
      x: 1,
      y: 2,
      z: 3,
      yaw: 0,
      pitch: 0,
      vx: 0,
      vz: 0,
      crouch: 0,
      seat: { ride: 3, place: 0 },
    },
    sky = {
      wave: 2,
      trouble: true,
      called: true,
      storms: 3,
      from: 1,
      since: 3,
      next: 80,
      day: 2,
      open: true,
      count: 4,
      beat: 255,
    },
    animals = [
      { id: 4095, kind: 15, young: true, passer: true, x: 5, z: 5, yaw: 1, speed: 25.5, what: 4 },
      { id: 0, kind: 0, x: 0, z: 0, yaw: -3, speed: 0, what: 0 },
    ];
  const s = pack(body, { ride: 3, pack: [1, 2, 3] }, { sky, parked: [{ ride: 0, pack: [4, 5] }], animals }),
    free = new Set([11, 12, 13, 26, 27]),
    o = open(s)!;
  assert.deepEqual([o.body.seat, o.keep!.sky.day, o.keep!.animals.length], [{ ride: 3, place: 0 }, 2, 2]);
  assert.deepEqual(
    [...free].map((i) => s[i]),
    [1, 2, 3, 4, 5],
  );
  for (let i = 0; i < s.length; i++)
    if (!free.has(i))
      for (const v of [Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER, NaN, 0.5, null]) {
        const t: (number | null)[] = [...s];
        t[i] = v;
        assert.equal(open(t), null, `number ${i} as ${v}`);
      }
  for (const seat of [17, 31, 32]) assert.equal(open([512 * seat, 0, 0, 0, 0, 0, 0, 0, 0]), null);
  assert.deepEqual(open([512 * 16, 0, 0, 0, 0, 0, 0, 0, 0])!.body.seat, { ride: 3, place: 3 });
});
test('nobody is faster or further than the valley allows', () => {
  const s = pack({ awake: true, out: true, x: 1, y: 2, z: 3, yaw: 3.1, pitch: -1.4, vx: 12, vz: -12, crouch: 1 }),
    sky = {
      wave: 0,
      trouble: false,
      called: false,
      storms: 0,
      from: 0,
      since: 0,
      next: 60,
      day: 0,
      open: true,
      count: 1,
      beat: 0,
    },
    beast = { id: 4095, kind: 7, young: true, passer: true, x: -223, z: 223, yaw: 3.1, speed: 20, what: 4 },
    body = { awake: true, out: true, x: 1, y: 2, z: 3, yaw: 0, pitch: 0, vx: 0, vz: 0, crouch: 0 };
  assert.ok(open(s));
  for (const i of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const t = [...s];
    t[i] = Number.MAX_SAFE_INTEGER;
    assert.equal(open(t), null, 'number ' + i);
  }
  const k = pack(body, null, { sky, parked: [], animals: [beast] });
  assert.equal(open(k)!.keep!.animals[0].id, 4095);
  assert.ok(Math.abs(open(k)!.keep!.animals[0].x + 223) < 0.05);
  for (const i of [3, 2, 1])
    for (const v of [-1, i === 3 ? 262144 : 2 ** 40, Number.MAX_SAFE_INTEGER]) {
      const t = [...k];
      t[t.length - i] = v;
      assert.equal(open(t), null);
    }
  for (const what of [5, 6, 7]) assert.equal(open([...k.slice(0, -1), k.at(-1)! - 4 + what]), null);
});
test('a storm that would never come is not believed', () => {
  const b = { awake: true, out: true, x: 1, y: 2, z: 3, yaw: 0, pitch: 0, vx: 0, vz: 0, crouch: 0 },
    sky = {
      wave: 1,
      trouble: false,
      called: false,
      storms: 1,
      from: 4.7,
      since: 3,
      next: 80,
      day: 0,
      open: true,
      count: 0,
      beat: 1,
    },
    at = (o: Partial<Sky>) => open(pack(b, null, { sky: { ...sky, ...o }, parked: [], animals: [] }));
  assert.equal(at({})!.keep!.sky.next, 80);
  assert.equal(at({ next: 9999 })!.keep!.sky.next, 9999);
  assert.equal(at({ next: 1e12 }), null);
  assert.equal(at({ since: 1e9 }), null);
  assert.equal(at({ wave: 9 }), null);
});
test('nonsense from outside is nothing', () => {
  for (const s of [
    null,
    {},
    [],
    [1, 2],
    Array(9).fill(NaN),
    [1, 1e9, 0, 0, 0, 0, 0, 0, 0],
    [129, 0, 0, 0, 0, 0, 0, 0, 0],
    [129, 0, 0, 0, 0, 0, 0, 0, 0, 0, 99],
    [257, 0, 0, 0, 0, 0, 0, 0, 0, 1],
    ['1', 0, 0, 0, 0, 0, 0, 0, 0],
    [-1, 0, 0, 0, 0, 0, 0, 0, 0],
    [1.5, 0, 0, 0, 0, 0, 0, 0, 0],
  ])
    assert.equal(open(s), null, JSON.stringify(s));
});
test('packets that come in bursts still make an even walk', () => {
  const t = new Track(),
    r = seeded(9),
    at = (s: number): BodyState => ({
      x: Math.sin(s * 0.3) * 12,
      y: 0,
      z: s * 1.5,
      yaw: s * 2,
      pitch: 0,
      vx: Math.cos(s * 0.3) * 3.6,
      vz: 1.5,
      crouch: 0,
      out: true,
    }),
    mail: [number, number][] = [];
  for (let i = 0; i < 200; i++)
    if (!r.chance(0.06)) mail.push([i * 0.1 + 0.04 + (r.chance(0.15) ? r.range(0, 0.12) : r.range(0, 0.01)), i * 0.1]);
  mail.sort((a, b) => a[0] - b[0]);
  let was: { x: number; z: number } | null = null,
    worst = 0,
    off = 0;
  for (let now = 0; now < 20; now += 1 / 60) {
    while (mail.length && mail[0][0] <= now) {
      const [, s] = mail.shift()!;
      t.take(at(s), 7000 + s, 100 + now);
    }
    const o = t.at(100 + now);
    if (!o || now < 1) {
      was = null;
      continue;
    }
    if (was) worst = Math.max(worst, Math.hypot(o.x - was.x, o.z - was.z) * 60);
    was = { x: o.x, z: o.z };
    const s = now - 0.04 - LATE,
      a = at(s);
    off = Math.max(off, Math.hypot(o.x - a.x, o.z - a.z));
  }
  assert.ok(worst < 5.2, `never faster than ${worst.toFixed(2)} m/s, walked at most 3.9`);
  assert.ok(off < 0.25, `at most ${off.toFixed(2)} m off`);
});
test('a jump is a jump, silence ends in standing still', () => {
  const t = new Track();
  for (let i = 0; i < 5; i++)
    t.take({ x: i * 0.5, y: 0, z: 0, yaw: 3, pitch: 0, vx: 5, vz: 0, crouch: 0 }, i * 0.1, i * 0.1);
  t.take({ x: 60, y: 0, z: 0, yaw: -3, pitch: 0, vx: 0, vz: 0, crouch: 0 }, 0.5, 0.5);
  assert.equal(t.at(0.7)!.x, 60);
  const u = new Track();
  for (let i = 0; i < 5; i++)
    u.take({ x: i * 0.5, y: 0, z: 0, yaw: 0, pitch: 0, vx: 5, vz: 0, crouch: 0 }, i * 0.1, i * 0.1);
  const o = { ...u.at(9)! };
  assert.ok(o.x < 3.6 && o.vx < 0.1, 'stands at ' + o.x);
});
test('a page that was too busy to hear the answer asks again, one without a server does not', async () => {
  for (const [hope, asked] of [
    [true, 3],
    [false, 1],
  ] as const) {
    let n = 0,
      opened = 0;
    const timers: [() => void, number][] = [],
      room = new Room({
        hope: () => hope,
        ticket: async () => (++n < 3 ? null : { server: 'x', ticket: 't' }),
        open: () => {
          opened++;
          return { readyState: 0, send() {}, close() {} } as unknown as Socket;
        },
        now: () => 0,
        later: (f, s) => timers.push([f, s]),
        forget() {},
      });
    void room.join('1', {});
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r));
      timers.shift()?.[0]();
    }
    assert.equal(n, asked);
    assert.equal(opened, hope ? 1 : 0);
  }
  let n = 0;
  const timers: (() => void)[] = [],
    room = new Room({
      hope: () => true,
      ticket: async () => {
        n++;
        return null;
      },
      open() {},
      now: () => 0,
      later: (f: () => void) => timers.push(f),
      forget() {},
    } as unknown as RoomOptions);
  void room.join('1', {});
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r));
    timers.shift()?.();
  }
  assert.equal(n, 7, 'not for ever');
});
interface Wire {
  sent: PageMessage[];
  onopen(): void;
  onmessage(event: { data: string }): void;
  onclose(event: { code: number }): void;
}
test('the room comes back after a cut, and stays away when it is told to', async () => {
  const sockets: Wire[] = [],
    timers: [() => void, number][] = [];
  let tickets = 0;
  const room = new Room({
      ticket: async () => {
        tickets++;
        return tickets === 3 ? null : { server: 'wss://x', ticket: 't' };
      },
      open: () => {
        const s = {
          readyState: 1,
          sent: [] as PageMessage[],
          send(this: Wire, x: string) {
            this.sent.push(JSON.parse(x) as PageMessage);
          },
          close() {},
        } as unknown as Wire;
        sockets.push(s);
        return s as unknown as Socket;
      },
      now: () => 0,
      later: (f, s) => {
        timers.push([f, s]);
        return 1;
      },
      forget() {},
    }),
    log: string[] = [];
  room.on = { join: (o) => log.push('+' + o.name), leave: (o) => log.push('-' + o.name) };
  const beat = () => new Promise((r) => setTimeout(r)),
    done = room.join('valley-1', { a: 1 } as PublicProfile);
  await beat();
  sockets[0].onopen();
  assert.deepEqual(sockets[0].sent[0], { t: 'hello', v: 1, ticket: 't', world: 'valley-1', profile: { a: 1 } });
  sockets[0].onmessage({
    data: JSON.stringify({
      t: 'welcome',
      id: '2',
      tickMs: 100,
      players: [{ id: '1', name: 'Ada', profile: {}, state: [] }],
    }),
  });
  await done;
  assert.ok(room.live && room.send([1]));
  sockets[0].onclose({ code: 1006 });
  assert.ok(!room.live && !room.send([1]));
  assert.deepEqual(log, ['+Ada', '-Ada']);
  assert.equal(timers.length, 1);
  timers[0][0]();
  await beat();
  sockets[1].onclose({ code: 1006 });
  assert.ok(timers[1][1] > timers[0][1], 'waits longer');
  timers[1][0]();
  await beat();
  assert.equal(timers.length, 3, 'also when the arcade had no answer this time');
  timers[2][0]();
  await beat();
  sockets[2].onclose({ code: 4409 });
  assert.equal(timers.length, 3);
  assert.equal(room.state, 'elsewhere');
});
