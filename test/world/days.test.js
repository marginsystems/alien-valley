import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { HOURS, lightOf, pieces, towards } from '../../src/world/days.js';

const at = n => new URL(`../../public/world/${n}`, import.meta.url), json = n => JSON.parse(readFileSync(at(n))), SOIL = [.30, .172, .092];
const hours = Array.from({ length: HOURS }, (_, i) => json(i ? `day${i}.json` : 'sky.json')), lum = c => c.r * .2126 + c.g * .7152 + c.b * .0722;

test('a picture goes over in pieces that cover every row once', () => {
  for (const [w, h, layers] of [[2048, 2048, 1], [1024, 1024, 3], [4096, 1088, 1], [100, 7, 2]]) {
    const all = pieces(w, h, layers), rows = new Uint8Array(h * layers);
    for (const p of all) for (let y = p.y; y < p.y + p.rows; y++) rows[p.layer * h + y]++;
    assert.ok(rows.every(n => n === 1)); assert.ok(all.every(p => p.rows * w * 4 <= 2 ** 21));
    assert.deepEqual(all.map(p => !!p.last), all.map((_, i) => i === all.length - 1));
  }
});

test('the sun sinks and moves on the same way, and its light gets warmer', () => {
  for (let i = 1; i < HOURS; i++) {
    const a = hours[i - 1], b = hours[i], p = lightOf(a, SOIL, 1), q = lightOf(b, SOIL, 1);
    assert.ok(b.sun.elevation < a.sun.elevation - .04); assert.ok(b.sun.azimuth > a.sun.azimuth);
    assert.ok(q.sun.b / q.sun.r < p.sun.b / p.sun.r, 'warmer'); assert.ok(q.sky.b > q.sky.r, 'the sky stays blue');
    // A photographer opens up as it gets darker: what the sun strikes stays within half a stop.
    assert.ok(lum(q.sun) / lum(p.sun) > .7 && lum(q.sun) <= lum(p.sun)); assert.ok(Math.abs(Math.log2(lum(q.sky) / lum(p.sky))) < .5);
  }
  const s = towards(hours[2].sun); assert.ok(Math.abs(s.length() - 1) < 1e-9 && s.y > .08 && s.y < .13);
});

test('every hour is there, fits the first one and stays small', () => {
  const stones = statSync(at('placed.bin')).size / 32;
  for (let i = 1; i < HOURS; i++) {
    const files = ['.json', '_sky.bin', '_sky.webp', '_near.webp', '_far.webp', '_stones.bin'].map(n => statSync(at(`day${i}${n}`)).size);
    assert.ok(files.reduce((a, b) => a + b) < 4e6, `${files}`); assert.equal(files[5], stones * 2);
    assert.deepEqual(hours[i].base, hours[0].base); assert.deepEqual(hours[i].source, hours[0].source); assert.equal(files[1], statSync(at('sky_base.bin')).size);
  }
});
