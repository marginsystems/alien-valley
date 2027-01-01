import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { openGround } from '../../src/world/ground.ts';
import { raise } from '../../src/animal/raise.ts';
import { Game } from '../../src/game/game.ts';
import { Bot } from '../../src/game/bot.ts';
import { valley } from '../../src/game/valley.ts';
import { createStorm, createPod, createTool } from '../../src/game/standin.ts';
import type { Keys } from '../../src/game/types.ts';
import type { Grown, Wish } from '../../src/animal/types.ts';
import type { PlainSkin } from '../../src/skin/types.ts';
import type { GroundInfo } from '../../src/world/ground.ts';
import type { World } from '../../src/world/types.ts';

const at = (p: string) => new URL('../../public/world/' + p, import.meta.url),
  ground = openGround({
    top: readFileSync(at('top.bin')),
    info: JSON.parse(String(readFileSync(at('top.json')))) as GroundInfo,
  });
const bodies = new Map<string, Grown>(),
  grow = async (seed: number, wish?: Wish): Promise<Grown> => {
    const k = JSON.stringify([seed, wish]);
    if (!bodies.has(k)) {
      const g = raise({ seed, wish, plain: true });
      bodies.set(k, g);
    }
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
async function visit(number = 1) {
  const scene = new T.Scene(),
    world = {
      ground,
      light,
      sun: { direction: light.sunDirection.value },
      step() {},
      clear() {},
      update() {},
    } as unknown as World,
    place = { x: 3, z: 32, heading: 1.15 };
  const g = new Game({
    scene,
    camera: new T.PerspectiveCamera(),
    world,
    storm: createStorm(),
    pod: createPod({ world, place }),
    tool: createTool(),
    valley: valley(number),
    place,
    make: { skin: plain, grow },
  });
  await g.prepare(0);
  g.populate(0);
  g.ready = true;
  g.begin();
  return g;
}
const rest = () => new Promise((r) => setTimeout(r, 0)),
  sane = (g: Game) => {
    assert.ok(Number.isFinite(g.player.eye.x + g.player.eye.y + g.player.eye.z), 'the eye has a place');
    for (const m of g.minds) assert.ok(Number.isFinite(m.w.x + m.w.z + m.w.head.base.y), m.kind.form + ' has a place');
  };

test('a careful visitor fills the guide', async () => {
  const g = await visit(),
    bot = new Bot(g);
  let t = 0,
    charged = 0;
  for (; t < 1500 && g.state === 'play'; t++) {
    for (let i = 0; i < 60; i++) {
      g.advance(1 / 60, bot.update(1 / 60));
      if (g.player.down > 0) charged++;
    }
    sane(g);
    await rest();
  }
  console.log(
    `eight kinds in ${Math.floor(t / 60)} min ${t % 60} s, ${g.storms} storms, knocked down for ${(charged / 60).toFixed(1)} s`,
  );
  assert.equal(g.stored.size, 8);
  assert.equal(g.state, 'end');
  assert.ok(g.storms >= 2 && g.storms <= 5);
});
test('who stays outside wakes up in the pod and has lost what was carried', async () => {
  const g = await visit();
  const still: Keys = { x: 0, z: 0, turnX: 0, turnY: 0, hits: [] },
    k = g.valley.species[0];
  g.player.pos.set(-8, 0, 20);
  g.found.set(k, { page: null });
  g.known.add(k);
  g.next = 2;
  for (let i = 0; i < 60 * 95; i++) {
    g.advance(1 / 60, still);
    if (i % 60 === 0) await rest();
  }
  assert.equal(g.found.size, 0);
  assert.equal(g.known.size, 0);
  assert.ok(g.inside > 0.5, 'back in the pod');
  assert.ok(g.shut);
  assert.ok(g.air > 0.5);
});
test('nobody walks through the pod or falls through the ground', async () => {
  const g = await visit(3),
    p = g.player;
  g.pod.door(false);
  g.shut = true;
  g.turning = 0;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    p.pos.set(3 + Math.sin(a) * 9, 0, 32 + Math.cos(a) * 9);
    p.pos.y = ground.height(p.pos.x, p.pos.z);
    p.y = p.pos.y;
    p.yaw = a + Math.PI;
    for (let i = 0; i < 240; i++) {
      p.update(1 / 60, { x: 0, z: 1, run: true });
      assert.ok(!g.pod.inside(p.pos), 'the door is shut');
      assert.ok(p.pos.y > ground.height(p.pos.x, p.pos.z) - 0.3);
    }
  }
});
test('frames of any length, also none at all, leave everybody somewhere', async () => {
  const g = await visit(),
    bot = new Bot(g),
    r = [0, 1 / 60, 0, 1 / 240, 0.05, 1e-7, 1 / 30, 1 / 144, 0];
  for (let i = 0; i < 1500; i++) {
    const dt = r[i % r.length];
    g.advance(dt, bot.update(dt));
  }
  sane(g);
  assert.ok(g.time > 5);
});
test('the scanner sees through the window and the open door, over the roof, and through no wall', async () => {
  const g = await visit();
  const { x, z, heading: h } = g.home,
    y = ground.height(x, z),
    at = (ahead: number, side: number, up: number) =>
      new T.Vector3(x + Math.sin(h) * ahead + Math.cos(h) * side, y + up, z + Math.cos(h) * ahead - Math.sin(h) * side),
    stand = at(-0.75, 0, 2.4);
  g.pod.door(true);
  for (let i = 0; i < 300; i++) g.pod.update(1 / 60);
  assert.equal(g.wall(stand, at(-12, 1, 2.6)), false, 'through the window');
  assert.equal(g.wall(stand, at(-9, 0, 9)), true, 'not through the ceiling');
  assert.equal(g.wall(stand, at(0, 12, 2)), true, 'not through the side');
  assert.equal(g.wall(at(0.4, 0, 2.4), at(12, 0, 2)), false, 'through the open door');
  assert.equal(g.wall(at(9, 0, 1.7), at(-9, 0, 1.5)), true, 'not through the pod');
  assert.equal(g.wall(at(9, 0, 1.7), at(-9, 0, 7)), false, 'over the roof');
  assert.equal(g.wall(at(9, 4, 1.7), at(-9, 4, 1.5)), false, 'past it');
});
test('the first find stays near the pod, also when the ground before its door is under water', async () => {
  const g = await visit(1),
    { finds: f, home, solid } = g,
    dry = solid.deep,
    away = (x: number, z: number) => Math.hypot(x - home.x, z - home.z);
  for (const o of f.list) o.state = 'none';
  solid.deep = (x, z) => (away(x, z) < 16 ? 1 : dry(x, z));
  try {
    assert.ok(f.lay(0) > 0);
  } finally {
    solid.deep = dry;
  }
  const first = f.list.find((o) => o.state === 'lying')!,
    d = away(first.at.x, first.at.z);
  assert.ok(d >= 16 && d < 30, `it lies ${d.toFixed(1)} m away`);
});
test('things lie in the sand, can be picked up, kept and lost, and help the scanner', async () => {
  for (const number of [1, 2, 3]) {
    const g = await visit(number),
      { finds: f, player: p } = g,
      still = (hits: string[] = []): Keys => ({ x: 0, z: 0, turnX: 0, turnY: 0, hits });
    g.next = 1e9;
    assert.equal(f.list.length, 8);
    assert.equal(f.list.filter((o) => o.state === 'lying').length, 3);
    for (const o of f.list) {
      const G = o.mesh.geometry,
        P = G.attributes.position;
      for (let i = 0; i < P.array.length; i++) assert.ok(Number.isFinite(P.array[i]));
      const s = G.boundingBox!.getSize(new T.Vector3());
      assert.ok(Math.max(s.x, s.y, s.z) < 0.46 && Math.max(s.x, s.y, s.z) > 0.1, o.name + ' has a size for a hand');
    }
    for (const o of f.list.filter((o) => o.state === 'lying'))
      assert.ok(!((g.solid.deep?.(o.at.x, o.at.z) ?? 0) > 0), `${o.name} lies in the water of valley ${number}`);
    console.log(`valley ${number}:`, f.list.map((o) => `${o.kind.form} ${o.name}`).join(', '));
    const o = f.list.find((o) => o.state === 'lying')!;
    assert.ok(Math.hypot(o.at.x - g.home.x, o.at.z - g.home.z) > 6);
    assert.ok(Math.abs(o.middle.y - ground.height(o.at.x, o.at.z)) < 0.3);
    g.empty();
    g.turning = 0;
    p.pos.set(o.at.x - 1.2, 0, o.at.z);
    p.pos.y = p.y = ground.height(p.pos.x, p.pos.z);
    g.advance(1 / 60, still());
    p.yaw = Math.atan2(o.middle.x - p.eye.x, o.middle.z - p.eye.z);
    p.pitch = Math.atan2(o.middle.y - p.eye.y, Math.hypot(o.middle.x - p.eye.x, o.middle.z - p.eye.z));
    g.advance(1 / 60, still());
    assert.equal(f.near, o);
    g.advance(1 / 60, still(['KeyE']));
    assert.equal(o.state, 'carried');
    assert.ok(f.has(o.kind));
    f.lose();
    assert.equal(o.state, 'lying');
    g.advance(1 / 60, still(['KeyE']));
    assert.equal(o.state, 'carried');
    const cam = new T.PerspectiveCamera();
    for (let i = 0; i < 200; i++) {
      g.advance(1 / 60, still());
      f.draw(1 / 60, cam);
    }
    g.store();
    assert.equal(o.state, 'kept');
    for (let i = 0; i < 200; i++) f.draw(1 / 60, cam);
    assert.equal(f.lay(1), 3);
    assert.equal(f.lay(2), 2);
  }
});
test('what walks past the window in the thick of the storm can be scanned from inside', async () => {
  const g = await visit(),
    p = g.player,
    giant = g.valley.species.find((s) => s.form === 'giant')!;
  await g.prepare(1);
  await g.prepare(2);
  p.place(g.pod.stand, 0);
  g.next = 0.01;
  let near = 1e9,
    thick = 0;
  for (let i = 0; i < 60 * 200 && !g.known.has(giant); i++) {
    const o = g.passers.find((m) => m.kind === giant);
    if (o) {
      const f = o.a.focus,
        d = Math.hypot(f.x - p.eye.x, f.z - p.eye.z);
      p.yaw = Math.atan2(f.x - p.eye.x, f.z - p.eye.z);
      p.pitch = Math.min(0.2, Math.atan2(f.y - p.eye.y, d));
      near = Math.min(near, d);
      thick = Math.max(thick, g.storm.at(p.pos.x, p.pos.z));
    }
    g.advance(1 / 60, { x: 0, z: 0, turnX: 0, turnY: 0, hits: [], scan: !!o });
    if (i % 600 === 0) await rest();
  }
  assert.ok(near < 25, 'a giant came past');
  assert.ok(thick > 0.9, 'in thick dust');
  assert.ok(g.known.has(giant), 'and was scanned');
});
