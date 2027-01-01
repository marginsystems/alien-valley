import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as T from 'three';
import { openGround } from '../../src/world/ground.ts';
import { raise } from '../../src/animal/raise.ts';
import { Game } from '../../src/game/game.ts';
import { valley } from '../../src/game/valley.ts';
import { createStorm, createPod, createTool } from '../../src/game/standin.ts';
import type { Keys, You } from '../../src/game/types.ts';
import type { Grown, Wish } from '../../src/animal/types.ts';
import type { PlainSkin } from '../../src/skin/types.ts';
import type { GroundInfo } from '../../src/world/ground.ts';
import type { Point, World } from '../../src/world/types.ts';

const at = (p: string) => new URL('../../public/world/' + p, import.meta.url),
  ground = openGround({
    top: readFileSync(at('top.bin')),
    info: JSON.parse(String(readFileSync(at('top.json')))) as GroundInfo,
  });
const bodies = new Map<string, Grown>(),
  grow = async (seed: number, wish?: Wish): Promise<Grown> => {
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
const still: Keys = { x: 0, z: 0, turnX: 0, turnY: 0, hits: [] },
  rest = () => new Promise((r) => setTimeout(r, 0));
async function visit(number: number) {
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
  });
  await g.prepare(0);
  g.populate(0);
  g.ready = true;
  g.begin();
  g.next = 9999;
  return g;
}
const go = async (g: Game, secs: number) => {
    for (let i = 0; i < secs * 30; i++) {
      g.advance(1 / 30, still);
      if (i % 30 === 0) await rest();
    }
  },
  put = (g: Game, x: number, z: number) => {
    g.player.pos.set(x, ground.height(x, z), z);
    g.player.y = g.player.pos.y;
  },
  around = (g: Game, p: Point, r: number) => g.minds.filter((m) => Math.hypot(m.w.x - p.x, m.w.z - p.z) < r);

for (const n of [1, 3])
  test(`valley ${n}: a herd at every far place, gone when one has left`, async () => {
    const g = await visit(n),
      home = g.minds.length,
      seen = new Set<string>();
    assert.ok(g.far.spots.length >= 4, 'places');
    await go(g, 3);
    const middle = g.minds.length;
    for (const s of g.far.spots) {
      const l = Math.hypot(s.x, s.z),
        f = 1 - 118 / l;
      put(g, s.x * f, s.z * f);
      const before = new Set(g.minds);
      await go(g, 4);
      const there = around(g, s, 75);
      assert.ok(there.length > 0, `nobody lives at ${s.x.toFixed()}, ${s.z.toFixed()}`);
      for (const m of there) {
        seen.add(m.kind.form);
        assert.ok(
          before.has(m) || Math.hypot(m.w.x - g.player.pos.x, m.w.z - g.player.pos.z) > 60,
          'nobody appears close by',
        );
      }
      assert.ok(g.minds.length <= 40, 'not too many');
    }
    const s = g.far.spots[0];
    put(g, s.x * 0.55, s.z * 0.55);
    await go(g, 5);
    const h = g.herds.find((h) => h.members.length && Math.hypot(h.x - s.x, h.z - s.z) < 62);
    assert.ok(h?.round, 'a round of its own');
    await go(g, 60);
    for (const m of h!.members) {
      assert.ok(Math.hypot(m.w.x - s.x, m.w.z - s.z) < 95, 'they stay');
      assert.ok(Math.max(Math.abs(m.w.x), Math.abs(m.w.z)) < ground.half, 'inside the land');
    }
    put(g, 3, 40);
    await go(g, 6);
    assert.ok(
      g.far.spots.every((p) => Math.hypot(p.x - 3, p.z - 40) < 190 || around(g, p, 60).length === 0),
      'gone when everybody has left',
    );
    assert.ok(g.minds.length >= middle - 1, 'the ones around the pod are still there');
    assert.ok(seen.size >= 2, 'different kinds: ' + [...seen]);
    console.log('valley', n, 'middle', home, 'kinds out there', [...seen].join(' '), 'now', g.minds.length);
  });

test('a watched herd may leave in a storm but never disappears under the scanner', async () => {
  const g = await visit(1);
  await go(g, 1);
  const m = g.minds[0];
  let seen = true;
  g.unseen = () => !seen;
  g.scanner.target = m;
  g.empty(true);
  assert.ok(g.minds.includes(m));
  assert.equal(g.scanner.target, m);
  assert.ok(m.w.want.speed > 0);
  seen = false;
  g.weather(0.02);
  assert.ok(!g.minds.includes(m));
  assert.equal(g.scanner.target, null);
});

test('a departing giant stays while watched past 44 metres and when the sky clears', async () => {
  const g = await visit(1);
  await g.prepare(2);
  g.storms = 1;
  g.pass();
  const m = g.passers[0];
  m.w.place(62, 32, 1.5);
  const camera = g.camera;
  camera.position.set(36, ground.height(36, 32) + 4, 32);
  const watch = (x: number) => {
    camera.lookAt(x, ground.height(62, 32) + 4, 32);
    camera.updateMatrixWorld();
    g.planes = new T.Frustum().setFromProjectionMatrix(
      new T.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    g.weather(0.02);
  };
  watch(62);
  assert.ok(g.passers.includes(m));
  watch(0);
  assert.ok(!g.passers.includes(m));
  assert.equal(m.a.group.parent, null);
});

test('distance to a herd’s home cannot overrule visibility', async () => {
  const g = await visit(1);
  await go(g, 1);
  const m = g.minds[0],
    spot = g.far.spots[0];
  m.herd!.x = spot.x;
  m.herd!.z = spot.z;
  g.crowd = [{ x: spot.x + 250, z: spot.z } as You];
  g.unseen = () => false;
  g.far.update(1, g);
  assert.ok(g.minds.includes(m));
  g.unseen = () => true;
  g.far.update(1, g);
  assert.ok(!g.minds.includes(m));
});
