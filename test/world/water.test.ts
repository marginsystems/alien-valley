import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
import { createPrints } from '../../src/world/prints.ts';
import type { Ground, Stream } from '../../src/world/types.ts';

const at = (n: string) => new URL(`../../public/world/${n}`, import.meta.url);
const open = (): Ground => {
  const b = readFileSync(at('top.bin'));
  return openGround({ top: b, info: JSON.parse(readFileSync(at('top.json'), 'utf8')) as GroundInfo });
};
const ground = open(),
  { river, pools, planted } = ground;

test('the river runs downhill, lies in its bed and is held by its banks', () => {
  assert.ok(river.length > 150);
  let dry = 0,
    out = 0,
    many = 0;
  for (let k = 0; k < river.length; k++) {
    const [x, z, level, half] = river[k];
    if (k) assert.ok(level <= river[k - 1][2] + 1e-6, 'never uphill');
    if (Math.max(Math.abs(x), Math.abs(z)) > 200) continue;
    many++;
    if (ground.base(x, z) > level - 0.04) dry++;
    const a = river[Math.max(0, k - 2)],
      b = river[Math.min(river.length - 1, k + 2)],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (const s of [-1, 1]) {
      let high = -9;
      for (let d = half; d < half + 9; d += 0.5)
        high = Math.max(high, ground.base(x - ((b[1] - a[1]) / l) * d * s, z + ((b[0] - a[0]) / l) * d * s));
      if (high < level + 0.04) out++;
    }
  }
  assert.ok(dry <= many * 0.02, `${dry} of ${many} dry`);
  assert.equal(out, 0, 'water without a bank');
});

test('the lake is level, and everybody can wade through all water', () => {
  const end = river.at(-1);
  assert.ok(end);
  const lake = river.filter(([, z]) => z < -210);
  assert.ok(lake.length > 8 && lake.every(([, , level]) => level === end[2]));
  let deepest = 0,
    wide = 0;
  for (let z = -250; z <= 250; z++)
    for (let x = -250; x <= 250; x++) {
      const d = ground.deep(x, z);
      deepest = Math.max(deepest, d);
      if (d > 0.5 && z < -205) wide++;
    }
  assert.ok(deepest < 1.5, `${deepest} m`);
  assert.ok(wide > 250, `${wide} square metres of lake`);
});

test('every pool ends at its shore, none in the air', () => {
  pools.forEach(([x, z, level, r], n) => {
    let deepest = 0;
    for (let a = -1.6 * r; a <= 1.6 * r; a += 0.1)
      for (let b = -1.6 * r; b <= 1.6 * r; b += 0.1) {
        const water = level - ground.base(x + a, z + b);
        if (water <= 0 || !ground.within(n, x + a, z + b, 1)) continue;
        deepest = Math.max(deepest, water);
        for (const [c, d] of [
          [a + 0.1, b],
          [a - 0.1, b],
          [a, b + 0.1],
          [a, b - 0.1],
        ])
          assert.ok(
            ground.within(n, x + c, z + d, 1) || ground.base(x + c, z + d) > level - 0.06,
            `${x + c} ${z + d}: ${ground.base(x + c, z + d)} under ${level}`,
          );
      }
    assert.ok(deepest > 0.05, `${x} ${z} holds no water`);
  });
});

test('the bank meets the water without a step', () => {
  let steps = 0,
    many = 0;
  for (let k = 8; k < river.length - 20; k += 2) {
    const [x, z, level, half] = river[k],
      a = river[k - 2],
      b = river[k + 2],
      l = Math.hypot(b[0] - a[0], b[1] - a[1]),
      u = -(b[1] - a[1]) / l,
      v = (b[0] - a[0]) / l;
    if (Math.max(Math.abs(x), Math.abs(z)) > 55) continue;
    for (const s of [-1, 1])
      for (let d = half * 0.6; d < half * 1.5; d += 0.0625) {
        const p = ground.base(x + u * s * d, z + v * s * d),
          q = ground.base(x + u * s * (d + 0.0625), z + v * s * (d + 0.0625));
        if (p > level || q < level) continue;
        many++;
        if (q - p > 0.035) steps++;
        break;
      }
  }
  assert.ok(many > 60);
  assert.ok(steps < many * 0.25, `${steps} of ${many}`);
});

test('the same valley grows everywhere, off the roads and out of the deep water', () => {
  const again = open().planted;
  assert.ok(planted && again);
  const { lists, big } = planted;
  assert.deepEqual(
    Object.values(again.lists).map((l) => l.length),
    Object.values(lists).map((l) => l.length),
  );
  assert.deepEqual(again.lists.tree, lists.tree);
  assert.ok(lists.tree.length > 40 && lists.pipes.length > 12 && lists.crystals.length > 8 && big.length < 400);
  for (const road of ground.roads)
    for (const p of road) for (const b of big) assert.ok(Math.hypot(p.x - b.x, p.z - b.z) > b.r, 'a road is free');
  for (const [x, , z] of lists.tree) {
    const s = ground.stream(x, z, {});
    assert.ok(!s || s.away > 3 || ground.base(x, z) > s.level - 0.1);
  }
  for (const [x, , z] of lists.tuft) assert.ok(!(ground.deep(x, z) > 0), `a tuft in the water at ${x}, ${z}`);
  assert.ok(planted.missed.length < 3, `no room for ${planted.missed.join()}`);
  const share = (f: (v: number) => boolean) => lists.tuft.filter((p) => f(p[0] * 0.8 + p[2] * 0.35)).length;
  assert.ok(share((v) => v > 120) < share((v) => v < 0) * 0.15);
});

test('water is where it is said to be, and nowhere else', () => {
  const out: Partial<Stream> = {};
  assert.equal(ground.stream(150, 60, out), null);
  const [x, z, level] = river[60],
    s = ground.stream(x, z, out);
  assert.ok(s && s.away < 0 && Math.abs(s.level - level) < 0.05 && Math.abs(Math.hypot(s.dx, s.dz) - 1) < 0.1);
  assert.ok(ground.deep(x, z) > 0.05);
  assert.equal(ground.deep(150, 60), 0);
  assert.ok(pools.length > 10);
});

test('the heavier the animal, the deeper its foot sinks in', () => {
  const sink = (mass: number): { share: number; metres: number } => {
    const prints = createPrints();
    prints.add(3, 3, 0, 0.2, 1, 1, { toes: 5, toe: undefined, side: 1, mass });
    const { data } = prints.texture.image;
    assert.ok(data);
    for (let o = 0; o < data.length; o += 8)
      if (data[o + 2] > 0) return { share: data[o + 5], metres: data[o + 5] * data[o + 2] };
    return { share: 0, metres: 0 };
  };
  const all = [12, 130, 900, 2700, 20000].map(sink);
  for (let i = 1; i < all.length; i++) assert.ok(all[i].share > all[i - 1].share * 1.08, JSON.stringify(all));
  assert.ok(all[0].metres > 0.01 && all[all.length - 1].metres < 0.2, JSON.stringify(all));
});
