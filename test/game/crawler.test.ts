import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { openGround } from '../../src/world/ground.ts';
import { raise } from '../../src/animal/raise.ts';
import { Game } from '../../src/game/game.ts';
import { valley } from '../../src/game/valley.ts';
import { createStorm, createPod, createTool } from '../../src/game/standin.ts';
import type { SeatAt } from '../../src/net/types.ts';
import type { Together } from '../../src/net/together.ts';
import type { Keys } from '../../src/game/types.ts';
import type { Ride, RideWant, Seat } from '../../src/ride/types.ts';
import type { Grown, Wish } from '../../src/animal/types.ts';
import type { PlainSkin } from '../../src/skin/types.ts';
import type { GroundInfo } from '../../src/world/ground.ts';
import type { Point, World } from '../../src/world/types.ts';

interface Machine extends Pick<Ride, 'pos' | 'speed' | 'solid' | 'update' | 'pack' | 'leave' | 'near'> {
  yaw: number;
  left: number;
  group?: T.Group;
  to?(): [number, number];
  follow(): void;
  keep(): void;
  view(): void;
  seat(place?: number, side?: number): Pick<Seat, 'eye' | 'turn'> & { out: Point; side?: number };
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
  skin = () =>
    ({
      material: new T.MeshBasicMaterial(),
      eye: new T.MeshBasicMaterial(),
      update() {},
      dispose() {},
    }) as unknown as PlainSkin;
const { Drive } = await import('../../src/ride/drive.ts'),
  S = (await import('../../src/ride/drive.ts')).S;
function machine(x: number, z: number, yaw: number): Machine {
  const d = new Drive(ground);
  d.place(x, z, yaw);
  const r: Machine = {
    pos: new T.Vector3(x, ground.height(x, z), z),
    yaw,
    solid: [{ x, z, r: 1.5 }],
    left: 0,
    get speed() {
      return d.now[S.v];
    },
    update(dt: number, want: RideWant | null) {
      d.update(dt, want ?? { drive: 0, steer: 0, brake: true });
      r.pos.set(d.now[S.x], d.now[S.y], d.now[S.z]);
      r.yaw = d.now[S.yaw];
      Object.assign(r.solid[0], { x: r.pos.x, z: r.pos.z });
    },
    follow() {},
    pack: () => [0],
    leave() {
      r.left++;
    },
    keep() {},
    view() {},
    near: (p: Point, taken: number[] = []) => {
      const seat = [0, 1, 2, 3].find((k) => !taken.includes(k));
      return seat === undefined || Math.hypot(p.x - r.pos.x, p.z - r.pos.z) > 6 ? null : { seat };
    },
    seat: () => ({
      eye: r.pos.clone().add(new T.Vector3(0, 3, 0)),
      turn: new T.Quaternion(),
      out: { x: r.pos.x + 3.4 * Math.cos(r.yaw), z: r.pos.z - 3.4 * Math.sin(r.yaw) },
    }),
  };
  return r;
}
const want = (o: Partial<Keys> = {}): Keys => ({ x: 0, z: 0, turnX: 0, turnY: 0, hits: [], ...o }),
  rest = () => new Promise((r) => setTimeout(r, 0));
interface Sat {
  order: number;
  body: { seat: SeatAt; out: boolean };
  drive: null;
}
async function visit() {
  const world = {
      ground,
      light,
      sun: { direction: light.sunDirection.value },
      step() {},
      clear() {},
      update() {},
    } as unknown as World,
    place = { x: 3, z: 32, heading: 1.15 },
    r = machine(12.5, 39, 0.8);
  const g = new Game({
    scene: new T.Scene(),
    camera: new T.PerspectiveCamera(),
    world,
    storm: createStorm(),
    pod: createPod({ world, place }),
    tool: createTool(),
    valley: valley(1),
    place,
    make: { skin, grow },
    rides: { list: [r as Machine & Ride] },
  });
  await g.prepare(0);
  g.populate(0);
  g.ready = true;
  g.begin();
  g.next = 9999;
  g.player.place({ x: 12.5 + 3.2 * Math.cos(0.8), z: 39 - 3.2 * Math.sin(0.8), heading: 0 });
  return { g, r };
}
const go = async (g: Game, secs: number, w: Partial<Keys> = {}) => {
  const n = Math.round(secs * 30);
  for (let i = 0; i < n; i++) {
    g.advance(1 / 30, want({ ...w, hits: i ? [] : (w.hits ?? []) }));
    if (i % 30 === 0) await rest();
  }
};

test('in, off, and out again at speed: it brakes first', async () => {
  const { g, r } = await visit();
  await go(g, 0.5);
  await go(g, 0.3, { hits: ['KeyE'] });
  assert.equal(g.seat?.place, 0);
  const x = r.pos.x,
    z = r.pos.z;
  await go(g, 5, { z: 1 });
  assert.ok(r.speed > 5, 'fast: ' + r.speed);
  assert.ok(Math.hypot(r.pos.x - x, r.pos.z - z) > 15);
  await go(g, 0.2, { hits: ['KeyE'] });
  assert.ok(g.seat, 'not while it is fast');
  await go(g, 5);
  assert.equal(g.seat, null);
  assert.equal(r.left, 1);
  assert.ok(Math.hypot(g.player.pos.x - r.pos.x, g.player.pos.z - r.pos.z) < 7, 'next to it');
  await go(g, 0.3, { hits: ['KeyE'] });
  assert.ok(g.seat);
  await go(g, 4, { z: 1 });
  await go(g, 0.1, { hits: ['KeyE'] });
  await go(g, 3, { z: 1 });
  assert.ok(g.seat, 'changed their mind');
});
test('the cabin keeps the storm out, far from the pod', async () => {
  const { g } = await visit();
  await go(g, 0.3, { hits: ['KeyE'] });
  await go(g, 7, { z: 1 });
  g.next = 0.1;
  let least = 1,
    thick = 0;
  for (let i = 0; i < 130; i++) {
    await go(g, 1);
    least = Math.min(least, g.air);
    thick = Math.max(thick, g.storm.at(g.player.pos.x, g.player.pos.z));
    assert.ok(g.seat, 'still in the seat');
  }
  assert.ok(thick > 0.9, 'the storm was here');
  assert.ok(least > 0.98, 'air ' + least);
  assert.equal(g.faint > 0, false);
});
test('two at one wheel: the later one moves over, or gets out when no seat is free', async () => {
  const { g, r } = await visit(),
    sat = (place: number): Sat => ({ order: 1 + place, body: { seat: { ride: 0, place }, out: true }, drive: null }),
    net = {
      leads: true,
      order: 9,
      crowded: false,
      out: [] as Sat[],
      rest: [],
      marks: [],
      sky: null,
      update() {},
      door() {},
      cry() {},
      hit() {},
      mark() {},
      now: () => 0,
    };
  await go(g, 0.3, { hits: ['KeyE'] });
  g.net = net as unknown as Together;
  net.out = [sat(0)];
  await go(g, 0.2);
  assert.deepEqual({ ...g.seat }, { ride: 0, place: 1 });
  g.seat = { ride: 0, place: 0 };
  net.out = [0, 1, 2, 3].map(sat);
  await go(g, 0.2);
  assert.equal(g.seat, null);
  assert.equal(r.left, 1);
  await go(g, 1);
});

test('a climber uses the near ladder, then gets the controls and can climb back out', async () => {
  const { g, r } = await visit();
  r.to = () => [-3, 0];
  r.group = new T.Group();
  const original = r.seat;
  r.seat = (i?: number, side?: number) => ({ ...original(), side });
  const key = (...hits: string[]) => go(g, 1 / 30, { hits });
  await go(g, 0.5);
  await key('KeyE');
  await go(g, 0.7, { hits: ['KeyV', 'KeyE', 'BracketLeft'], z: 1 });
  assert.equal(g.climb?.side, -1);
  assert.equal(g.climb?.ladder, true);
  assert.equal(g.chase, false);
  assert.equal(g.gear, 0);
  assert.ok(Math.abs(r.speed) < 0.1);
  await go(g, 1.3);
  assert.equal<unknown>(g.climb, null);
  await key('KeyV', 'BracketLeft', 'KeyH');
  assert.equal(g.chase, true);
  assert.equal(g.showKeys, 0);
  assert.equal(g.gear, 1);
  await key('KeyV', 'BracketRight', 'KeyH');
  assert.equal(g.chase, false);
  assert.equal(g.gear, 2);
  assert.ok(g.showKeys > 0);
  await key('Digit0');
  assert.equal(g.gear, 0);
  await key('KeyE');
  assert.equal(g.seat, null);
  assert.equal(g.climb?.side, -1);
  await go(g, 2, { hits: ['KeyE'] });
  assert.equal(g.seat, null);
  assert.equal<unknown>(g.climb, null);
});
