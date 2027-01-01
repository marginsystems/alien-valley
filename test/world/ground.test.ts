import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
import { FILES } from '../../src/world/files.ts';
import type { RocksInfo } from '../../src/world/rocks.ts';

const at = (name: string) => new URL(`../../public/world/${name}`, import.meta.url);
const file = readFileSync(at('top.bin'));
const top = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
const info = JSON.parse(String(readFileSync(at('top.json')))) as GroundInfo;
const began = performance.now();
const ground = openGround({ top, info });
const took = performance.now() - began;

const meta = JSON.parse(String(readFileSync(at('rocks.json')))) as RocksInfo,
  geo = readFileSync(at('rocks.bin')),
  placed = readFileSync(at('placed.bin'));
function* vertices(limit: number) {
  for (let i = 0; i < placed.length / 32; i++) {
    const o = i * 32,
      x = placed.readFloatLE(o),
      y = placed.readFloatLE(o + 4),
      z = placed.readFloatLE(o + 8),
      s = placed.readFloatLE(o + 12);
    if (Math.max(Math.abs(x), Math.abs(z)) > limit) continue;
    const [a, b, c, w] = [16, 18, 20, 22].map((k) => placed.readInt16LE(o + k) / 32767),
      r = meta.rocks[placed.readUInt8(o + 24)],
      l = r.lods[0];
    for (let v = 0; v < l.vertices; v += 7) {
      const p = [0, 1, 2].map((k) => (geo.readInt16LE(l.position + v * 8 + k * 2) / 32767) * r.scale * s),
        m = [0, 1, 2].map((k) => geo.readInt8(l.normal + v * 4 + k) / 127);
      const tx = 2 * (b * p[2] - c * p[1]),
        ty = 2 * (c * p[0] - a * p[2]),
        tz = 2 * (a * p[1] - b * p[0]);
      yield [
        x + p[0] + w * tx + b * tz - c * ty,
        y + p[1] + w * ty + c * tx - a * tz,
        z + p[2] + w * tz + a * ty - b * tx,
        m[1] + w * 2 * (c * m[0] - a * m[2]) + c * 2 * (b * m[2] - c * m[1]) - a * 2 * (a * m[1] - b * m[0]),
      ];
    }
  }
}

test('the start screen knows the size of every file', () => {
  for (const [name, size] of Object.entries(FILES))
    assert.equal(statSync(at(name)).size, size, `${name}: run node tools/world/sizes.ts`);
});

test('ground and light come from one bake', () => {
  const baked = JSON.parse(String(readFileSync(new URL('../../tools/world/baked.json', import.meta.url)))) as Record<
    string,
    string
  >;
  assert.ok(Object.keys(baked).length > 7);
  for (const [name, mark] of Object.entries(baked))
    assert.equal(
      createHash('sha1')
        .update(readFileSync(at(name)))
        .digest('hex'),
      mark,
      `${name} is from another bake: tools/world/far.py, then places.ts and sizes.ts`,
    );
});

test('opens quickly', () => {
  console.log(`opened in ${took.toFixed(0)} ms`);
  assert.ok(took < 3000);
});

test('is finite everywhere, also outside and for nonsense', () => {
  const n = { x: 0, y: 0, z: 0 };
  for (let i = 0; i < 200000; i++) {
    const r = i % 4 === 0 ? 9000 : i % 4 === 1 ? 400 : 128;
    const x = (Math.random() - 0.5) * r,
      z = (Math.random() - 0.5) * r;
    if (!Number.isFinite(ground.height(x, z))) assert.fail(`${x} ${z}`);
    ground.normal(x, z, n, 0.02 + Math.random());
    if (!(Math.abs(Math.hypot(n.x, n.y, n.z) - 1) < 1e-6 && n.y > 0)) assert.fail(`${x} ${z}`);
  }
  for (const v of [Infinity, -Infinity, NaN, 1e9]) assert.ok(Number.isFinite(ground.height(v, 0)));
});

test('has no step where two grids meet', () => {
  for (const m of [63, 230, 250, 920, 1000])
    for (let i = 0; i < 4000; i++) {
      const s = (Math.random() * 2 - 1) * m,
        e = 1e-4;
      const d = Math.abs(ground.base(m - e, s) - ground.base(m + e, s));
      if (d > 0.03) assert.fail(`${d} at ${m}, ${s}`);
    }
});

test('the drawn triangles lie within a centimetre of the height', () => {
  const g = ground.grids[0],
    d = g.data;
  let worst = 0,
    sum = 0;
  for (let i = 0; i < 300000; i++) {
    const c = 40 + Math.floor(Math.random() * (g.n - 80)),
      r = 40 + Math.floor(Math.random() * (g.n - 80));
    const u = Math.random(),
      v = Math.random(),
      k = r * g.n + c;
    const y =
      u + v < 1
        ? d[k] + (d[k + 1] - d[k]) * u + (d[k + g.n] - d[k]) * v
        : d[k + g.n + 1] + (d[k + g.n] - d[k + g.n + 1]) * (1 - u) + (d[k + 1] - d[k + g.n + 1]) * (1 - v);
    const e = Math.abs(y - ground.base((c + u - g.n / 2) * g.cell, (r + v - g.n / 2) * g.cell));
    worst = Math.max(worst, e);
    sum += e;
  }
  console.log(`soil: mean ${(sum / 300).toFixed(2)} mm, worst ${(worst * 1000).toFixed(1)} mm`);
  assert.ok(worst < 0.0005);
});

test('feet stand on the scanned rocks, not in them', () => {
  const off: number[] = [];
  for (const [x, y, z, up] of vertices(58)) {
    if (up < 0.7 || y < ground.base(x, z) + 0.02) continue;
    const e = y - ground.height(x, z);
    if (e > -0.03) off.push(Math.abs(e));
  }
  off.sort((a, b) => a - b);
  const q = (p: number) => off[Math.floor(off.length * p)];
  console.log(
    `rocks: ${off.length} points, away from the height: median ${(q(0.5) * 1000).toFixed(1)} mm, 90 % ${(q(0.9) * 1000).toFixed(1)} mm, 99 % ${(q(0.99) * 1000).toFixed(1)} mm`,
  );
  assert.ok(q(0.9) < 0.01);
});

test('the path is closed, stays inside and can be walked by the smallest animal', () => {
  const a = ground.path(0),
    b = ground.path(1),
    c = ground.path(0.999999);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 1e-6 && Math.hypot(a.x - c.x, a.z - c.z) < 0.01);
  const steps = 12000,
    n = { x: 0, y: 0, z: 0 };
  let last = ground.path(0),
    h = ground.height(last.x, last.z),
    long = 0,
    step = 0,
    steep = 0,
    where = '';
  for (let i = 1; i <= steps; i++) {
    const p = ground.path(i / steps),
      y = ground.height(p.x, p.z);
    assert.ok(Math.max(Math.abs(p.x), Math.abs(p.z)) < ground.half - 4);
    long += Math.hypot(p.x - last.x, p.z - last.z);
    if (Math.abs(y - h) > step) {
      step = Math.abs(y - h);
      where = `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`;
    }
    ground.normal(p.x, p.z, n, 0.4);
    steep = Math.max(steep, (Math.acos(n.y) * 180) / Math.PI);
    last = p;
    h = y;
  }
  console.log(
    `path: ${long.toFixed(0)} m, largest step over 2 cm of way ${(step * 100).toFixed(1)} cm at ${where}, steepest over 0.8 m ${steep.toFixed(0)} degrees`,
  );
  assert.ok(step < 0.1 && steep < 34);
});

test('the starts have room to run', () => {
  assert.ok(ground.starts.length >= 4);
  for (const s of ground.starts) {
    let most = 0;
    for (let d = 0; d < Math.min(s.run!, 30); d += 0.1) {
      const x = s.x + Math.sin(s.heading) * d,
        z = s.z + Math.cos(s.heading) * d;
      assert.ok(Math.max(Math.abs(x), Math.abs(z)) < ground.half);
      most = Math.max(most, ground.stone(x, z));
    }
    assert.ok(most < 0.16, `a rock of ${most.toFixed(2)} m on the lane from ${s.x}, ${s.z}`);
  }
});

test('height is fast enough for thousands of calls a second', () => {
  let s = 0;
  const t = performance.now();
  for (let i = 0; i < 1e6; i++) s += ground.height(((i * 0.37) % 100) - 50, ((i * 0.73) % 100) - 50);
  const ns = performance.now() - t;
  console.log(`${ns.toFixed(0)} ns a call`);
  assert.ok(Number.isFinite(s) && ns < 1500);
});
