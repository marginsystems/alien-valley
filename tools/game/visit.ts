import { readFileSync } from 'node:fs';
import * as T from 'three';
import { openGround } from '../../src/world/ground.ts';
import { raise } from '../../src/animal/raise.ts';
import type { Grown, Seedling } from '../../src/animal/types.ts';
import type { PlainSkin } from '../../src/skin/types.ts';
import type { GroundInfo } from '../../src/world/ground.ts';
import type { World } from '../../src/world/types.ts';
import { Game } from '../../src/game/game.ts';
import { Bot } from '../../src/game/bot.ts';
import { valley } from '../../src/game/valley.ts';
import { createStorm, createPod, createTool } from '../../src/game/standin.ts';
const at = (p: string) => new URL('../../public/world/' + p, import.meta.url),
  ground = openGround({
    top: readFileSync(at('top.bin')),
    info: JSON.parse(String(readFileSync(at('top.json')))) as GroundInfo,
  }),
  bodies = new Map<string, Grown>();
const light = { sunDirection: { value: new T.Vector3(0.6, 0.4, 0.5).normalize() } },
  plain = () =>
    ({
      material: new T.MeshBasicMaterial(),
      eye: new T.MeshBasicMaterial(),
      update() {},
      dispose() {},
    }) as unknown as PlainSkin;
for (const number of (process.argv[2] ?? '1').split(',').map(Number)) {
  const grow = async (seed: number, wish: Seedling['wish']) => {
    const k = JSON.stringify([seed, wish]);
    if (!bodies.has(k)) bodies.set(k, raise({ seed, wish, plain: true }));
    return { ...bodies.get(k)! };
  };
  const world = { ground, light, sun: { direction: light.sunDirection.value }, step() {}, clear() {}, update() {} },
    place = { x: 3, z: 32, heading: 1.15 };
  const g = new Game({
    scene: new T.Scene(),
    camera: new T.PerspectiveCamera(),
    world: world as unknown as World,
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
  const bot = new Bot(g);
  let last = -1,
    t = 0;
  console.log(`valley ${number}: ${g.valley.species.map((s) => s.form + ' ' + s.seed).join(', ')}`);
  for (; t < ((process.argv[3] ?? 15) as string | number as number) * 60 && g.state === 'play'; t++) {
    for (let i = 0; i < 60; i++) g.advance(1 / 60, bot.update(1 / 60));
    await new Promise((r) => setTimeout(r, 0));
    const fresh = g.found.size !== last;
    last = g.found.size;
    if (fresh || t % 20 === 0) {
      const p = g.player.pos,
        by: Record<string, string[]> = {};
      for (const m of g.minds)
        (by[m.kind.form] ??= []).push(m.do + '@' + Math.hypot(m.w.x - p.x, m.w.z - p.z).toFixed(0));
      console.log(
        `${t}s wave ${g.wave} found ${g.found.size} stored ${g.stored.size} ${g.storm.phase} next ${g.next.toFixed(0)} goal ${bot.goal?.kind?.form ?? bot.goal ?? '-'} at ${p.x.toFixed(0)},${p.z.toFixed(0)} | ${Object.entries(
          by,
        )
          .map(([k, v]) => k + ' ' + v.slice(0, 4).join(' '))
          .join(' | ')}`,
      );
    }
  }
  console.log(
    `valley ${number}: ${g.stored.size} of 8 after ${t} s, ${g.storms} storms; missing ${g.valley.species.filter((s) => !g.stored.has(s)).map((s) => s.form)}`,
  );
}
