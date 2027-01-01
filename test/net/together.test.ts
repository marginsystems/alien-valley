import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { openGround } from '../../src/world/ground.ts';
import { raise } from '../../src/animal/raise.ts';
import { Game } from '../../src/game/game.ts';
import { valley } from '../../src/game/valley.ts';
import { createStorm, createPod, createTool } from '../../src/game/standin.ts';
import { Room } from '../../src/net/room.ts';
import { Together } from '../../src/net/together.ts';
import { seeded } from '../../src/animal/random.ts';
import { Relay, type Line } from './relay.ts';
import type { Explorer, ExplorerOptions, ExplorerState, Look } from '../../src/people/types.ts';
import type { Mind } from '../../src/game/herd.ts';
import type { Keys } from '../../src/game/types.ts';
import type { Socket } from '../../src/net/types.ts';
import type { Grown, Wish } from '../../src/animal/types.ts';
import type { PlainSkin } from '../../src/skin/types.ts';
import type { GroundInfo } from '../../src/world/ground.ts';
import type { World } from '../../src/world/types.ts';

interface Face {
  name?: string;
  look?: Partial<Look> | null;
  frames: number;
  b?: ExplorerState;
  gone?: boolean;
  update(dt: number, b: ExplorerState): void;
  set(o: { name?: string; look?: Partial<Look> | null }): void;
  remove(): void;
}
interface Player extends Game {
  net: Together;
  socket: Line;
  name: string;
  log: Face[];
  asleep?: boolean;
}

const at = (p: string) => new URL('../../public/world/' + p, import.meta.url),
  ground = openGround({
    top: readFileSync(at('top.bin')),
    info: JSON.parse(String(readFileSync(at('top.json')))) as GroundInfo,
  }),
  bodies = new Map<string, Grown>();
const grow = async (seed: number, wish?: Wish): Promise<Grown> => {
  const k = JSON.stringify([seed, wish]);
  if (!bodies.has(k)) bodies.set(k, raise({ seed, wish, plain: true }));
  return { ...bodies.get(k)! };
};
const light = { sunDirection: { value: new T.Vector3(0.6, 0.4, 0.5).normalize() } },
  plain = () =>
    ({
      material: new T.MeshBasicMaterial(),
      eye: new T.MeshBasicMaterial(),
      update() {},
      dispose() {},
    }) as unknown as PlainSkin;
const still = (o: Partial<Keys> = {}): Keys => ({ x: 0, z: 0, turnX: 0, turnY: 0, hits: [], ...o });
class Party {
  declare relay: Relay;
  declare all: Player[];
  declare faces: Face[];
  constructor(seed = 1) {
    const r = seeded(seed);
    this.relay = new Relay();
    this.relay.delay = () => (r.chance(0.05) ? r.range(0.05, 0.2) : r.range(0.02, 0.05));
    this.all = [];
    this.faces = [];
  }
  async come(name: string, { begin = true } = {}): Promise<Player> {
    const scene = new T.Scene(),
      world = {
        ground,
        light,
        sun: { direction: light.sunDirection.value },
        step() {},
        clear() {},
        update() {},
      } as unknown as World,
      place = { x: 3, z: 32, heading: 1.15 },
      v = valley(1),
      { relay } = this;
    const g = new Game({
      scene,
      camera: new T.PerspectiveCamera(),
      world,
      storm: createStorm(),
      pod: createPod({ world, place }),
      tool: createTool(),
      valley: v,
      place,
      make: { skin: plain, grow },
    }) as Player;
    await g.prepare(0);
    g.populate(0);
    while (g.queue.length) g.queue.shift()!();
    g.ready = true;
    const room = new Room({
        ticket: async () => ({ server: 'x', ticket: name }),
        open: () => (g.socket = relay.socket(name)) as Line & Socket,
        now: () => relay.time,
        later: (f, s) => this.timers.push([relay.time + s, f]),
        forget() {},
      }),
      log: Face[] = [],
      people = {
        add: (o?: ExplorerOptions) => {
          const one: Face = {
            ...o,
            frames: 0,
            update(dt: number, b: ExplorerState) {
              this.frames++;
              this.b = b;
            },
            set(o) {
              Object.assign(this, o);
            },
            remove() {
              this.gone = true;
            },
          };
          log.push(one);
          return one as Face & Explorer;
        },
      };
    const net = new Together(room, { people });
    g.name = name;
    g.log = log;
    this.all.push(g);
    const joined = net.enter(g, { look: { suit: '#998' } as Look });
    await this.run(0.4);
    await joined;
    if (begin) g.begin();
    return g;
  }
  timers: [number, () => void][] = [];
  async run(secs: number, want: (g: Player) => Keys | null = () => null, dt = 1 / 30): Promise<void> {
    for (let t = 0, i = 0; t < secs; t += dt, i++) {
      this.relay.step(dt);
      for (const x of this.timers.filter((x) => x[0] <= this.relay.time)) {
        this.timers.splice(this.timers.indexOf(x), 1);
        x[1]();
      }
      for (const g of this.all) if (!g.asleep) g.advance(dt, want(g) ?? still());
      if (i % 12 === 0) await new Promise((r) => setTimeout(r));
    }
  }
  drop(g: Player): void {
    this.all.splice(this.all.indexOf(g), 1);
    g.net.leave();
  }
}
const ids = (g: Game) => g.minds.map((m) => m.id).sort((a, b) => a - b),
  apart = (a: Game, b: Game, only: (m: Mind) => boolean = () => true) => {
    const l = a.minds
      .filter(only)
      .map((m) => {
        const o = b.minds.find((o) => o.id === m.id);
        return o ? Math.hypot(o.w.x - m.w.x, o.w.z - m.w.z) : 99;
      })
      .sort((a, b) => a - b);
    return { middle: l[l.length >> 1], most: l.at(-1)!, n: l.length };
  };
const same = (a: Game, b: Game) => {
  for (const m of a.minds) {
    const o = b.minds.find((o) => o.id === m.id);
    assert.ok(o, `${m.kind.form} ${m.id} is there`);
    assert.equal(o.kind.form, m.kind.form);
    assert.equal(!!o.young, !!m.young);
    assert.equal(o.a.plan.skin.seed, m.a.plan.skin.seed, 'and looks the same');
  }
  assert.equal(a.minds.length, b.minds.length);
};

test('two people see the same animals, and each other', async () => {
  const p = new Party(),
    a = await p.come('Ada');
  await p.run(20);
  const b = await p.come('Bea');
  await p.run(12);
  assert.ok(a.net.leads && !b.net.leads);
  same(a, b);
  const since = new Map(a.minds.map((m) => [m.id, -9]));
  let worst = 0,
    sum = 0,
    n = 0;
  for (let i = 0; i < 40; i++) {
    await p.run(1, (g) => still({ z: 1, turnX: g === a ? 0.004 : -0.006 }));
    for (const m of a.minds) if (!since.has(m.id)) since.set(m.id, i);
    const d = apart(a, b, (m) => i - since.get(m.id)! >= 6);
    worst = Math.max(worst, d.most);
    sum += d.middle;
    n++;
  }
  assert.ok(since.size > 14, 'other herds came');
  console.log(
    `animals: half of them within ${(sum / n).toFixed(2)} m of where they are for the other, the worst ${worst.toFixed(1)} m; ${(p.relay.bytes / p.relay.time / 1000).toFixed(1)} kB a second out of the relay`,
  );
  assert.ok(sum / n < 1, 'close: ' + sum / n);
  assert.ok(worst < 9, 'never far: ' + worst);
  assert.equal(b.log.length, 1);
  assert.equal(b.log[0].name, 'Ada');
  assert.ok(Math.hypot(b.log[0].b!.x - a.player.pos.x, b.log[0].b!.z - a.player.pos.z) < 1.2);
  assert.deepEqual(p.relay.refused, []);
  assert.ok(p.relay.bytes / p.relay.time < 40000);
});
test('when the first one leaves, the next one keeps the same animals', async () => {
  const p = new Party(2),
    a = await p.come('Ada');
  await p.run(6);
  const b = await p.come('Bea'),
    c = await p.come('Cyd');
  await p.run(10);
  same(a, b);
  same(a, c);
  const had = ids(a),
    where = new Map(b.minds.map((m) => [m.id, { x: m.w.x, z: m.w.z }]));
  p.drop(a);
  await p.run(2);
  assert.deepEqual([b.net.leads, c.net.leads], [true, false]);
  assert.deepEqual(ids(b), had);
  for (const m of b.minds)
    assert.ok(Math.hypot(m.w.x - where.get(m.id)!.x, m.w.z - where.get(m.id)!.z) < 12, 'nobody jumped');
  await p.run(15);
  same(b, c);
  assert.ok(apart(b, c).middle < 1);
  assert.equal(b.log.find((o) => o.name === 'Ada')!.gone, true);
  b.net.leaveScreen(true);
  b.asleep = true;
  await p.run(4);
  assert.ok(c.net.leads);
  assert.equal(c.net.crowded, false);
  b.asleep = false;
  b.net.leaveScreen(false);
  await p.run(12);
  assert.deepEqual([b.net.leads, c.net.leads], [false, true]);
  same(c, b);
});
test('storm, door and new herds are the same for all, also for somebody who comes in the middle of it', async () => {
  const p = new Party(3),
    a = await p.come('Ada'),
    b = await p.come('Bea');
  await p.run(3);
  for (const w of [1, 2]) {
    await a.prepare(w);
    await b.prepare(w);
  }
  a.next = 1;
  for (const g of [a, b]) g.player.place(g.pod.stand, 0);
  await p.run(30);
  assert.equal<unknown>(a.storm.phase, 'coming');
  assert.equal(b.storm.phase, 'coming');
  assert.ok(Math.abs(a.storm.eta - b.storm.eta) < 1.5, `${a.storm.eta} and ${b.storm.eta}`);
  const c = await p.come('Cyd');
  await p.run(6);
  assert.equal(c.storm.phase, a.storm.phase);
  assert.ok(Math.abs(a.storm.eta - c.storm.eta) < 1.5, `${a.storm.eta} and ${c.storm.eta}`);
  assert.equal(c.storms, 1);
  b.toggleDoor();
  await p.run(1);
  const shut = b.shut;
  assert.equal(a.shut, shut);
  assert.equal(c.shut, shut);
  if (!shut) {
    a.toggleDoor();
    await p.run(1);
    assert.ok(b.shut);
  }
  let t = 0;
  while (a.storm.phase !== 'calm' && t++ < 150) {
    await p.run(1);
    for (const g of [a, b, c]) assert.ok(g.storms === 1 && Number.isFinite(g.player.eye.x));
  }
  await p.run(8);
  for (const g of [a, b, c]) {
    assert.equal(g.storm.phase, 'calm', g.name);
    assert.equal(g.wave, 1);
    assert.ok(!g.trouble);
    assert.equal(g.passers.length, 0);
  }
  same(a, b);
  same(a, c);
  assert.ok(a.minds.some((m) => m.kind.wave === 1));
  await p.run(20);
  assert.equal(b.storms, 1, 'and it does not begin again');
});
test('a page that is put aside while it still loads says nothing yet', async () => {
  const relay = new Relay(),
    room = new Room({
      ticket: async () => ({ server: 'x', ticket: 'Ada' }),
      open: () => relay.socket('Ada') as Line & Socket,
      now: () => relay.time,
      later() {},
      forget() {},
    }),
    net = new Together(room);
  void net.join(1, { look: {} as Look });
  for (let i = 0; i < 20; i++) {
    await new Promise((r) => setTimeout(r));
    relay.step(0.05);
  }
  assert.ok(room.live);
  net.leaveScreen(true);
  net.leaveScreen(false);
  net.leaveScreen(true);
  assert.equal(net.away, true);
});
test('without a server, or after a cut, everybody goes on alone', async () => {
  const p = new Party(5),
    a = await p.come('Ada'),
    b = await p.come('Bea');
  await p.run(5);
  assert.ok(!b.net.leads);
  b.socket.cut();
  await p.run(0.5);
  assert.ok(b.net.leads);
  const had = ids(b);
  await p.run(1);
  assert.deepEqual(ids(b), had);
  await p.run(9);
  assert.ok(b.net.room.live, 'came back');
  assert.ok(!b.net.leads);
  await p.run(6);
  same(a, b);
});

test('a watched animal can keep walking beyond packet range through a keeper change', async () => {
  const p = new Party(),
    a = await p.come('Ada'),
    b = await p.come('Bea');
  await p.run(6);
  const m = a.minds[0],
    follower = b.minds.find((o) => o.id === m.id);
  assert.ok(follower);
  b.unseen = () => false;
  a.depart(m);
  m.w.place(339, 28, Math.PI / 2);
  await p.run(4);
  assert.ok(!b.net.flock.has(m.id));
  assert.ok(b.net.strays.includes(follower));
  p.drop(a);
  await p.run(1);
  assert.ok(b.net.leads && follower.departing && !follower.herd!.members.includes(follower));
  assert.ok(follower.w.want.speed > 0 && b.minds.includes(follower));
  b.unseen = () => true;
  await p.run(0.2);
  assert.ok(!b.minds.includes(follower));
  assert.deepEqual(p.relay.refused, []);
});
