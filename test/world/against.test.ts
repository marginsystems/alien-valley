import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
import { Drive, S } from '../../src/ride/drive.ts';
import { HULL, K, WHEEL } from '../../src/ride/plan.ts';
import { Player } from '../../src/game/player.ts';
import { raise } from '../../src/animal/raise.ts';
import { Game } from '../../src/game/game.ts';
import { valley } from '../../src/game/valley.ts';
import { createStorm, createPod, createTool } from '../../src/game/standin.ts';
import type { Grown, Wish } from '../../src/animal/types.ts';
import type { Keys } from '../../src/game/types.ts';
import type { Ride } from '../../src/ride/types.ts';
import type { Skin } from '../../src/skin/types.ts';
import type { Circle, Place, Point, World } from '../../src/world/types.ts';

const at = (p: string) => new URL(`../../public/world/${p}`, import.meta.url),
  ground = openGround({
    top: readFileSync(at('top.bin')),
    info: JSON.parse(String(readFileSync(at('top.json')))) as GroundInfo,
  });
const four = ['rock arch', 'balanced rock', 'standing stones', 'bones'].map((name) =>
  ground.places.find((p) => p.name === name)!,
);
const of = (p: Point) =>
  ground.solids.filter((s) =>
    ground.places.every((q) => Math.hypot(q.x - s.x, q.z - s.z) >= Math.hypot(p.x - s.x, p.z - s.z)),
  );

test('on foot against every one of them: outside, always', () => {
  for (const p of four) {
    const list = of(p);
    let least = 9,
      walks = 0;
    assert.ok(list.length > 5, p.name);
    for (let k = 0; k < 40; k++) {
      const o = list[(k * 7) % list.length],
        a = k * 2.4,
        x = o.x + Math.sin(a) * 9,
        z = o.z + Math.cos(a) * 9;
      if (ground.room(x, z) < 0.5) continue;
      const one = new Player(ground, { x, z, heading: Math.atan2(o.x - x, o.z - z) });
      walks++;
      for (let i = 0; i < 420; i++) {
        one.update(1 / 60, { x: Math.sin(i * 0.01 + k) * 0.3, z: 1, run: k % 2 === 0, jump: i % 90 === 0 });
        if (i > 5) least = Math.min(least, ground.room(one.pos.x, one.pos.z));
      }
    }
    console.log(`${p.name}: ${walks} walks, nearest ${least.toFixed(2)} m`);
    assert.ok(walks > 12 && least > 0.2, `${p.name}: ${least}`);
  }
});

test('whoever steps into them is moved out of all of them at once, however they overlap', () => {
  let least = 9,
    steps = 0;
  const p = { x: 0, z: 0 };
  for (const radius of [0.3, 1.2])
    for (const o of ground.solids)
      for (let k = 0; k < 48; k++) {
        const a = (k * Math.PI) / 24,
          x = o.x + Math.sin(a) * (o.r + radius + 0.01),
          z = o.z + Math.cos(a) * (o.r + radius + 0.01);
        if (ground.room(x, z) < radius) continue;
        for (const [s, c] of [
          [0.25, 0],
          [0.18, 0.18],
          [0.18, -0.18],
        ]) {
          p.x = x - Math.sin(a) * s + Math.cos(a) * c;
          p.z = z - Math.cos(a) * s - Math.sin(a) * c;
          ground.push(p, radius);
          steps++;
          least = Math.min(least, ground.room(p.x, p.z) - radius);
        }
      }
  console.log(`${steps} steps, at most ${(-least * 100).toFixed(1)} cm too near`);
  assert.ok(steps > 5000 && least > -0.06, String(least));
});

const WIDE = (WHEEL.x + WHEEL.half) * K,
  NOSE = HULL.front * K,
  TAIL = HULL.back * K,
  clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const deep = (d: Drive) => {
  const s = d.now,
    c = Math.cos(s[S.yaw]),
    n = Math.sin(s[S.yaw]);
  let most = 0;
  for (const o of ground.solids) {
    const dx = o.x - s[S.x],
      dz = o.z - s[S.z],
      x = dx * c - dz * n,
      z = dx * n + dz * c;
    most = Math.max(most, o.r - Math.hypot(x - clamp(x, -WIDE, WIDE), z - clamp(z, TAIL, NOSE)));
  }
  return most;
};
test('the crawler against every one of them: it stops at the stone and gets away again', () => {
  for (const p of four) {
    const list = of(p);
    let most = 0,
      met = 0,
      drives = 0;
    for (let k = 0; k < 24; k++) {
      const o = list[(k * 7) % list.length],
        a = k * 2.4,
        x = o.x + Math.sin(a) * 34,
        z = o.z + Math.cos(a) * 34;
      if (ground.room(x, z) < 8 || Math.max(Math.abs(x), Math.abs(z)) > 205) continue;
      const d = new Drive(ground, { x, z, heading: a + Math.PI });
      drives++;
      for (let i = 0; i < 480; i++) {
        d.update(1 / 60, { drive: 1, boost: k % 2 === 0 });
        most = Math.max(most, deep(d));
      }
      if (ground.room(d.now[S.x], d.now[S.z]) > 7) continue;
      met++;
      const from = [d.now[S.x], d.now[S.z]],
        way = () => Math.hypot(d.now[S.x] - from[0], d.now[S.z] - from[1]);
      for (const w of [{ drive: -1 }, { drive: -1, steer: 1 }, { drive: 1, steer: 1 }, { drive: -1, steer: -1 }])
        if (way() < 4)
          for (let i = 0; i < 240; i++) {
            d.update(1 / 60, w);
            most = Math.max(most, deep(d));
          }
      assert.ok(way() >= 4, `${p.name}: stuck at ${from.map((v) => v.toFixed(1))}`);
    }
    console.log(`${p.name}: ${drives} drives, ${met} end at it, at most ${(most * 100).toFixed(1)} cm deep`);
    assert.ok(met > 3 && most < 0.05, `${p.name}: ${most}`);
  }
});

const bodies = new Map<string, Grown>(),
  grow = async (seed: number, wish: Wish) => {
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
    }) as unknown as Skin;
const want = (hits: string[] = []): Keys => ({ x: 0, z: 0, turnX: 0, turnY: 0, hits }),
  rest = () => new Promise<void>((r) => setTimeout(r, 0));
async function visit(number: number, rides?: { list: Ride[] }) {
  const world = {
      ground,
      light,
      sun: { direction: light.sunDirection.value },
      step() {},
      clear() {},
      update() {},
    } as unknown as World,
    place = { x: 3, z: 32, heading: 1.15 };
  const g = new Game({
    scene: new T.Scene(),
    camera: new T.PerspectiveCamera(),
    world,
    storm: createStorm(),
    pod: createPod({ world, place }),
    tool: createTool(),
    valley: valley(number),
    place,
    make: { skin, grow },
    rides,
  });
  await g.prepare(0);
  g.populate(0);
  g.ready = true;
  g.begin();
  g.next = 9999;
  return g;
}
const go = async (g: Game, secs: number, each?: () => void) => {
  for (let i = 0; i < secs * 30; i++) {
    g.advance(1 / 30, want());
    each?.();
    if (i % 30 === 0) await rest();
  }
};
const put = (g: Game, x: number, z: number) => {
  const p = { x, z };
  ground.free(p, 1);
  g.player.pos.set(p.x, ground.height(p.x, p.z), p.z);
  g.player.y = g.player.pos.y;
};

assert.ok(ground.planted);
const grown = new Set<Circle>(ground.planted.big),
  rocks = ground.solids.filter((s) => !grown.has(s)),
  stony = (x: number, z: number) => rocks.reduce((d, s) => Math.min(d, Math.hypot(x - s.x, z - s.z) - s.r), 20);

test('animals are born beside them, live beside them and run around them', async () => {
  const g = await visit(1),
    kinds = g.kindsOf(0).filter((k) => k.form !== 'crab');
  await go(g, 4);
  for (const [n, p] of four.entries()) {
    for (const m of [...g.minds]) g.lose(m);
    g.herds.length = 0;
    const kind = kinds[n % kinds.length],
      o = of(p)[3];
    put(g, p.x + 40, p.z);
    const h = g.settle(kind, { x: o.x, z: o.z });
    assert.ok(ground.room(h.x, h.z) >= 5);
    const seen = new Set();
    await go(g, 2, () => {
      for (const m of h.members)
        if (!seen.has(m)) {
          seen.add(m);
          assert.ok(
            ground.room(m.w.x, m.w.z) > 0.9,
            `${kind.form} born ${ground.room(m.w.x, m.w.z).toFixed(2)} m from a stone`,
          );
        }
    });
    assert.ok(h.members.length >= kind.many, `${h.members.length} ${kind.form} born`);
    let least = 9,
      body = 9,
      inside = 0,
      all = 0;
    const look = () => {
      for (const m of h.members) {
        const r = ground.room(m.w.x, m.w.z);
        least = Math.min(least, r);
        for (const s of m.w.spine) body = Math.min(body, stony(s.p.x, s.p.z));
        all++;
        if (r < 0) inside++;
      }
      assert.ok(ground.room(h.x, h.z) >= 5);
    };
    await go(g, 25, look);
    for (let i = 0; i < 6; i++) {
      const m = h.members[i % h.members.length];
      if (!m) break;
      put(g, m.w.x + Math.sin(i * 2.1) * 6, m.w.z + Math.cos(i * 2.1) * 6);
      g.player.vel.set(3, 0, 0);
      await go(g, 7, look);
    }
    console.log(
      `${p.name}: ${h.members.length} ${kind.form}, middle of an animal nearest ${least.toFixed(2)} m, any part ${body.toFixed(2)} m, inside ${((inside / all) * 100).toFixed(2)} %`,
    );
    assert.ok(inside === 0 && body > -0.05, `${p.name}: ${least.toFixed(2)} ${body.toFixed(2)}`);
  }
});

test('what somebody can find never lies in them, and nobody climbs out into one', async () => {
  for (const n of [1, 7, 23]) {
    const g = await visit(n);
    for (const wave of [1, 2]) g.finds.lay(wave);
    const l = g.finds.list.filter((f) => f.state === 'lying');
    assert.ok(l.length > 2, `${l.length} lie there`);
    for (const f of l) assert.equal(ground.deep(f.at.x, f.at.z), 0, `${f.name} in the water`);
    for (const f of l) assert.ok(ground.room(f.at.x, f.at.z) > 1, `${f.name} at ${f.at.x} ${f.at.z}`);
  }
  let out: Place | null = null,
    doors = 0;
  const ride = {
      pos: new T.Vector3(),
      yaw: 0,
      speed: 0,
      solid: [],
      follow() {},
      keep() {},
      pack: () => [0],
      near: () => null,
      seat: () => ({ eye: new T.Vector3(), turn: new T.Quaternion(), out }),
      update() {},
      view() {},
      leave() {},
      warm: [],
    } as unknown as Ride,
    g = await visit(1, { list: [ride] });
  const there = ground.solids.filter((o) => Math.max(Math.abs(o.x), Math.abs(o.z)) < ground.half - 6);
  for (const o of there) {
    out = { x: o.x + o.r * 0.3, z: o.z - o.r * 0.2, heading: 0 };
    g.seat = { ride: 0, place: 0 };
    g.getOut(true);
    doors++;
    const { pos } = g.player;
    assert.ok(!g.seat && ground.room(pos.x, pos.z) >= 0.34, `${pos.x} ${pos.z}`);
    assert.ok(Math.hypot(pos.x - o.x, pos.z - o.z) < o.r + 12);
  }
  assert.equal(doors, there.length);
});

test('over the end of the land at full speed: it comes to rest and drives home', () => {
  const lost: string[] = [],
    n = { out: 0, over: 0, rocks: 0 };
  let high = 0;
  for (const [nx, nz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    for (let m = -200; m <= 200; m += 16) {
      const x = nx * 172 + nz * m,
        z = nz * 172 + nx * m;
      if (ground.room(x, z) < 8) continue;
      n.out++;
      const d = new Drive(ground, { x, z, heading: Math.atan2(nx, nz) }),
        far = () => Math.max(Math.abs(d.now[S.x]), Math.abs(d.now[S.z]));
      for (let i = 0; i < 480; i++) {
        d.update(1 / 60, { drive: 1, boost: true });
        high = Math.max(high, d.now[S.y] - ground.height(d.now[S.x], d.now[S.z]));
      }
      if (far() < 204) continue;
      n.over++;
      let lo = 1e9,
        hi = -1e9;
      for (let i = 0; i < 600; i++) {
        d.update(1 / 60, { brake: true });
        if (i > 540) {
          lo = Math.min(lo, d.now[S.y]);
          hi = Math.max(hi, d.now[S.y]);
        }
      }
      if (hi - lo > 0.05) n.rocks++;
      let still = 0,
        back = 0,
        way = 1,
        home = false;
      for (let i = 0; i < 3600 && !home; i++) {
        const a = Math.atan2(-d.now[S.x], -d.now[S.z]) - d.now[S.yaw],
          turn = Math.atan2(Math.sin(a), Math.cos(a));
        still = Math.abs(d.now[S.v]) < 0.7 ? still + 1 : 0;
        if (still > 50) {
          back = 100 + 60 * (i % 3);
          still = 0;
          way = -way;
        }
        back--;
        d.update(
          1 / 60,
          back > 0
            ? { drive: -1, steer: way }
            : back > -50
              ? { drive: 1, steer: way }
              : { drive: 1, steer: Math.max(-1, Math.min(1, turn * 1.5)) },
        );
        home = far() < 186;
      }
      if (!home) lost.push(`${x} ${z}: ${d.now[S.x].toFixed(0)} ${d.now[S.z].toFixed(0)}`);
    }
  console.log(
    `${n.over} of ${n.out} get beyond 204 m, hull at most ${high.toFixed(1)} m over the ground, still rocking after 9 s: ${n.rocks}, not home within a minute: ${lost.join(', ') || 'none'}`,
  );
  assert.ok(n.over > 5 && high < 7 && n.rocks === 0);
  assert.ok(lost.length <= n.over * 0.1, lost.join(', '));
});
