import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { HOURS, lightOf, pieces, towards, type SkyInfo } from '../../src/world/days.ts';
import type { Color } from 'three';
import type { Rgb } from '../../src/world/types.ts';

type BakedSky = SkyInfo & { source: [number, number] };

const at = (n: string) => new URL(`../../public/world/${n}`, import.meta.url),
  json = (n: string) => JSON.parse(String(readFileSync(at(n)))) as BakedSky,
  SOIL: Rgb = [0.3, 0.172, 0.092];
const hours = Array.from({ length: HOURS }, (_, i) => json(i ? `day${i}.json` : 'sky.json')),
  lum = (c: Color) => c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;

test('a picture goes over in pieces that cover every row once', () => {
  for (const [w, h, layers] of [
    [2048, 2048, 1],
    [1024, 1024, 3],
    [4096, 1088, 1],
    [100, 7, 2],
  ]) {
    const all = pieces(w, h, layers),
      rows = new Uint8Array(h * layers);
    for (const p of all) for (let y = p.y; y < p.y + p.rows; y++) rows[p.layer * h + y]++;
    assert.ok(rows.every((n) => n === 1));
    assert.ok(all.every((p) => p.rows * w * 4 <= 2 ** 21));
    assert.deepEqual(
      all.map((p) => !!p.last),
      all.map((_, i) => i === all.length - 1),
    );
  }
});

test('the day opens with a low sun, it sinks further and its light gets warmer; the next morning is higher and whiter', () => {
  for (let i = 1; i < HOURS - 1; i++) {
    const a = hours[i - 1],
      b = hours[i],
      p = lightOf(a, SOIL, 1),
      q = lightOf(b, SOIL, 1);
    assert.ok(b.sun.elevation < a.sun.elevation - 0.04);
    assert.ok(b.sun.azimuth > a.sun.azimuth);
    assert.ok(q.sun.b / q.sun.r < p.sun.b / p.sun.r, 'warmer');
    assert.ok(q.sky.b > q.sky.r, 'the sky stays blue');
    assert.ok(lum(q.sun) / lum(p.sun) > 0.7 && lum(q.sun) <= lum(p.sun));
    assert.ok(Math.abs(Math.log2(lum(q.sky) / lum(p.sky))) < 0.5);
  }
  const s = towards(hours[1].sun),
    [low, , high] = hours;
  assert.ok(Math.abs(s.length() - 1) < 1e-9 && s.y > 0.08 && s.y < 0.13);
  assert.ok(low.sun.elevation < 0.19);
  const p = lightOf(low, SOIL, 1),
    q = lightOf(high, SOIL, 1);
  assert.ok(high.sun.elevation > low.sun.elevation + 0.1 && q.sun.b / q.sun.r > p.sun.b / p.sun.r);
  assert.ok(Math.abs(Math.log2(lum(q.sun) / lum(p.sun))) < 0.8 && Math.abs(Math.log2(lum(q.sky) / lum(p.sky))) < 0.8);
});

test('every hour is there, fits the first one and stays small', () => {
  const stones = statSync(at('placed.bin')).size / 32;
  for (let i = 1; i < HOURS; i++) {
    const files = ['.json', '_sky.bin', '_sky.webp', '_near.webp', '_far.webp', '_stones.bin'].map(
      (n) => statSync(at(`day${i}${n}`)).size,
    );
    assert.ok(files.reduce((a, b) => a + b) < 4e6, `${files}`);
    assert.equal(files[5], stones * 2);
    assert.deepEqual(hours[i].base, hours[0].base);
    assert.deepEqual(hours[i].source, hours[0].source);
    assert.equal(files[1], statSync(at('sky_base.bin')).size);
  }
});
