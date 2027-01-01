import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
import type { Circle, Point } from '../../src/world/types.ts';

const file = (name: string) => readFileSync(new URL(`../../public/world/${name}`, import.meta.url)),
  cut = (b: NonSharedBuffer) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const ground = openGround({
    top: cut(file('top.bin')),
    info: JSON.parse(String(file('top.json'))) as GroundInfo,
  }),
  far = (p: Point) => Math.max(Math.abs(p.x), Math.abs(p.z)),
  degrees = (r: number) => (Math.atan(r) * 180) / Math.PI;
const room = (x: number, z: number) =>
  ground.solids.reduce((d, s) => Math.min(d, Math.hypot(x - s.x, z - s.z) - s.r), 1e9);
function* along(points: Point[]) {
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      b = points[i],
      l = Math.hypot(b.x - a.x, b.z - a.z),
      n = Math.max(1, Math.round(l * 4));
    for (let k = 0; k < n; k++)
      yield {
        x: a.x + ((b.x - a.x) * k) / n,
        z: a.z + ((b.z - a.z) * k) / n,
        dx: (b.x - a.x) / l,
        dz: (b.z - a.z) / l,
      };
  }
}

test('what stands there is listed, and only out there', () => {
  assert.ok(ground.solids.length > 40);
  assert.ok(ground.planted);
  const grown = new Set<Circle>(ground.planted.big);
  assert.ok(ground.solids.length - grown.size > 40);
  for (const s of ground.solids) {
    if (grown.has(s)) continue;
    assert.ok(far(s) > 70 && s.r > 0.1 && s.r < 6);
    assert.ok(
      ground.places.some((p) => Math.hypot(p.x - s.x, p.z - s.z) < p.r + 14),
      `${s.x}, ${s.z} belongs to no place`,
    );
  }
  const lone = ground.solids.find((s) => [...grown].every((g) => Math.hypot(g.x - s.x, g.z - s.z) > g.r + s.r + 3));
  assert.ok(lone);
  const p = { x: lone.x + 0.01, z: lone.z };
  for (let i = 0; i < 60 && ground.push(p, 0.4); i++);
  assert.ok(room(p.x, p.z) > 0.39);
  for (let i = 0; i < 4000; i++) {
    const s = ground.solids[i % ground.solids.length],
      x = s.x + Math.sin(i) * (i % 41),
      z = s.z + Math.cos(i * 1.7) * (i % 37);
    assert.ok(Math.abs(ground.room(x, z) - Math.min(20, room(x, z))) < 1e-9);
  }
  assert.ok(ground.room(0, 0) > 5);
  const m = { ...ground.solids[0] };
  assert.ok(ground.push(m, 0.3) && Number.isFinite(m.x) && Number.isFinite(m.z));
});

test('one can walk through the arch, 5 m wide and more', () => {
  const a = ground.places.find((p) => p.name === 'rock arch')!;
  let best = 0;
  for (let k = 0; k < 36; k++) {
    const b = (k * Math.PI) / 36,
      s = Math.sin(b),
      c = Math.cos(b);
    for (let o = -4; o <= 4; o += 0.5) {
      let least = 99;
      for (let d = -12; d <= 12; d += 0.25) least = Math.min(least, room(a.x + c * d - s * o, a.z + s * d + c * o));
      best = Math.max(best, least);
    }
  }
  console.log(`the arch leaves ${(best * 2).toFixed(1)} m`);
  assert.ok(best > 2.6);
});

test('a vehicle 5 m wide gets to every place', () => {
  const ends = ground.roads.flatMap((r) => [r[0], r[r.length - 1]]);
  for (const p of ground.places)
    assert.ok(
      ends.some((e) => Math.hypot(e.x - p.x, e.z - p.z) < p.r + 14),
      `no road to the ${p.name}`,
    );
  const seen = new Set([0]);
  for (let more = true; more;) {
    more = false;
    ground.roads.forEach((r, i) => {
      if (
        !seen.has(i) &&
        [...seen].some((k) =>
          [r[0], r.at(-1)!].some((a) =>
            [ground.roads[k][0], ground.roads[k].at(-1)!].some((b) => Math.hypot(a.x - b.x, a.z - b.z) < 6),
          ),
        )
      ) {
        seen.add(i);
        more = true;
      }
    });
  }
  assert.equal(seen.size, ground.roads.length);
  let climb = 0,
    lean = 0,
    bump = 0,
    stone = 0,
    long = 0,
    at = '';
  for (const [i, road] of ground.roads.entries())
    for (const { x, z, dx, dz } of along(road)) {
      long += 0.25;
      assert.ok(
        far({ x, z }) < ground.half - 8 && room(x, z) > 2.5,
        `road ${i} at ${x.toFixed(1)}, ${z.toFixed(1)} runs into something`,
      );
      if (far({ x, z }) < 66) continue;
      const h = (a: number, s: number) => {
        let sum = 0;
        for (let k = -2; k <= 2; k++)
          sum += ground.base(x + dx * (a + k * 0.2) - dz * s, z + dz * (a + k * 0.2) + dx * s);
        return sum / 5;
      };
      const c = Math.abs(h(3, 0) - h(-3, 0)) / 6;
      if (c > climb) {
        climb = c;
        at = `road ${i}, ${x.toFixed(0)}, ${z.toFixed(0)}`;
      }
      lean = Math.max(lean, Math.abs(h(0, 2) - h(0, -2)) / 4);
      bump = Math.max(bump, Math.abs(h(0, 0) - (h(2, 0) + h(-2, 0)) / 2));
      for (let s = -2.5; s <= 2.5; s += 0.5) stone = Math.max(stone, ground.stone(x - dz * s, z + dx * s));
    }
  console.log(
    `${ground.roads.length} roads, ${long.toFixed(0)} m: steepest over 6 m ${degrees(climb).toFixed(0)} degrees (${at}), leans ${degrees(lean).toFixed(0)}, highest bump under a wheel base of 4 m ${(bump * 100).toFixed(0)} cm, highest stone ${(stone * 100).toFixed(0)} cm`,
  );
  assert.ok(degrees(climb) < 20 && degrees(lean) < 20 && bump < 0.5 && stone < 0.22);
});

test('the round of the herds is closed, long and easy to walk', () => {
  const a = ground.roam(0),
    b = ground.roam(1),
    n = 6000;
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-6);
  let long = 0,
    steep = 0,
    stone = 0,
    last = a,
    at = '';
  const o = { x: 0, y: 0, z: 0 };
  for (let i = 1; i <= n; i++) {
    const p = ground.roam(i / n);
    long += Math.hypot(p.x - last.x, p.z - last.z);
    last = p;
    assert.ok(far(p) > 60 && far(p) < ground.half - 8 && room(p.x, p.z) > 1.5, `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
    ground.normal(p.x, p.z, o, 1);
    const s = (Math.acos(o.y) * 180) / Math.PI;
    if (s > steep) {
      steep = s;
      at = `${p.x.toFixed(0)}, ${p.z.toFixed(0)}`;
    }
    stone = Math.max(stone, ground.stone(p.x, p.z));
  }
  console.log(
    `round of the herds: ${long.toFixed(0)} m, steepest over 2 m ${steep.toFixed(0)} degrees at ${at}, highest stone ${(stone * 100).toFixed(0)} cm`,
  );
  assert.ok(long > 700 && steep < 30 && stone < 0.35);
});
