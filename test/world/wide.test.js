// The land around the middle: one surface with the middle, the same numbers everywhere, and the numbers of the picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openGround } from '../../src/world/ground.js';

const at = name => new URL(`../../public/world/${name}`, import.meta.url), file = name => readFileSync(at(name));
const cut = b => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), info = JSON.parse(file('top.json')), ground = openGround({ top: cut(file('top.bin')), info });
let seed = 5; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647, between = (a, b) => a + (b - a) * random();
// Anywhere between two squares around the middle.
const ring = (a, b) => { const m = between(a, b), s = between(-m, m); return random() < .5 ? [random() < .5 ? m : -m, s] : [s, random() < .5 ? m : -m]; };

test('the land is at least 440 m wide', () => assert.ok(ground.half >= 220));

test('the middle 120 m are what they were', () => {
  const first = name => readFileSync(new URL(`../../tools/world/first/${name}`, import.meta.url)), old = openOld(cut(first('top.bin')), JSON.parse(first('top.json')));
  for (let i = 0; i < 300000; i++) { const x = between(-60, 60), z = between(-60, 60); assert.equal(ground.base(x, z), old(x, z)); }
});

test('no step anywhere: at the seams of the grids, between pieces, between points', () => {
  let worst = 0, usual = 0, n = 0;
  for (const m of [60, 62.9375, 63, 230, 240, 248, 250]) for (let i = 0; i < 20000; i++) {
    const s = between(-m, m), e = 1e-5, [a, b, c, d] = random() < .5 ? [m - e, s, m + e, s] : [s, -m + e, s, -m - e], step = Math.abs(ground.base(a, b) - ground.base(c, d));
    if (step > .002) assert.fail(`${step.toFixed(4)} m at ${a.toFixed(2)}, ${b.toFixed(2)}`);
  }
  // Over six centimetres the ground may climb, but the strip where the middle hands over is no rougher than what lies on both sides.
  const climb = (a, b) => { let sum = 0; for (let i = 0; i < 60000; i++) { const [x, z] = ring(a, b); sum += Math.abs(ground.base(x + .0625, z) - ground.base(x, z)); } return sum / 60000 * 1000; };
  const all = [[50, 58], [58, 60], [60, 62], [62, 64], [64, 66], [66, 74], [100, 200]].map(([a, b]) => climb(a, b));
  console.log(`mean climb over 6 cm in mm, from 50 m outwards: ${all.map(v => v.toFixed(1)).join(' ')}`);
  for (const v of all) assert.ok(v > all[0] * .5 && v < all[0] * 2, `${all}`);
});

test('the shader reads the same height', () => {
  // The lines of `landHeight` in glsl.js, in the arithmetic of a graphics card.
  const f = Math.fround, [, B, C] = ground.grids.map(g => g.data), { shift, relief, step } = ground.pieces;
  const curve = t => [t * (-.5 + t * (1 - .5 * t)), 1 + t * t * (1.5 * t - 2.5), t * (.5 + t * (2 - 1.5 * t)), t * t * (.5 * t - .5)].map(f);
  const card = (x, z) => {
    const gx = f(x * 2 + 512), gz = f(z * 2 + 512), i = Math.floor(gx), j = Math.floor(gz), u = curve(f(gx - i)), v = curve(f(gz - j));
    let h = 0; for (let b = 0; b < 4; b++) { let r = 0; for (let a = 0; a < 4; a++) r = f(r + f(u[a] * B[(j + b - 1) * 1024 + i + a - 1])); h = f(h + f(r * v[b])); }
    const q = [f(x * .125 + 32), f(z * .125 + 32)], here = q.map(Math.floor), into = q.map((w, k) => f(f(w - here[k]) * 8)), own = into.map(w => { const k = Math.min(1, Math.max(0, f(Math.min(w, 8 - w) * .5 + .5))); return f(k * k * (3 - 2 * k)); }), next = here.map((c, k) => c + (into[k] < 4 ? -1 : 1));
    const of = (a, b) => { const k = (b * 64 + a) * 2; return relief[(Math.round(z * 16) + 4096 + shift[k + 1]) * 2048 + Math.round(x * 16) + 4096 + shift[k]] * step; };
    let r = of(here[0], here[1]) * own[0] * own[1];
    if (own[0] < 1) r += of(next[0], here[1]) * (1 - own[0]) * own[1]; if (own[1] < 1) r += of(here[0], next[1]) * own[0] * (1 - own[1]); if (own[0] < 1 && own[1] < 1) r += of(next[0], next[1]) * (1 - own[0]) * (1 - own[1]);
    return h + r;
  };
  let worst = 0;
  for (let i = 0; i < 60000; i++) { const [x, z] = ring(63.1, 229.5).map(v => Math.round(v * 16) / 16); worst = Math.max(worst, Math.abs(card(x, z) - ground.base(x, z))); }
  console.log(`page and card differ by ${(worst * 1000).toFixed(3)} mm at most`);
  assert.ok(worst < .0005 && C.length);
});

test('feet stand on the stones out there, not in them', () => {
  const meta = JSON.parse(file('rocks.json')), geo = file('rocks.bin'), s = ground.stones, q = [0, 0, 0, 1], off = [], inner = []; let under = 0, alone = 0;
  const near = new Map(), key = (x, z) => `${Math.floor(x / 4)},${Math.floor(z / 4)}`; for (let i = 0; i < s.count; i++) { const k = key(s.X[i], s.Z[i]); if (!near.has(k)) near.set(k, []); near.get(k).push(i); }
  const other = (x, z, own) => { for (let a = -4; a <= 4; a += 4) for (let b = -4; b <= 4; b += 4) for (const i of near.get(key(x + a, z + b)) ?? []) if (i !== own && Math.hypot(x - s.X[i], z - s.Z[i]) < s.S[i] * 1.3) return true; return false; };
  for (let n = 0; n < 6000; n++) {
    const i = Math.floor(random() * s.count), l = meta.rocks[s.K[i]].lods[0]; s.turn(i, q); const [a, b, c, w] = q;
    assert.ok(Math.abs(Math.hypot(...q) - 1) < 1e-4);
    for (let e = 0; e < 12; e++) {
      const v = Math.floor(random() * l.vertices), p = [0, 1, 2].map(k => geo.readInt16LE(l.position + v * 8 + k * 2) / 32767 * s.S[i]), m = [0, 1, 2].map(k => geo.readInt8(l.normal + v * 4 + k) / 127);
      const tx = 2 * (b * p[2] - c * p[1]), ty = 2 * (c * p[0] - a * p[2]), tz = 2 * (a * p[1] - b * p[0]);
      const x = s.X[i] + p[0] + w * tx + b * tz - c * ty, y = s.Y[i] + p[1] + w * ty + c * tx - a * tz, z = s.Z[i] + p[2] + w * tz + a * ty - b * tx, up = m[1] + w * 2 * (c * m[0] - a * m[2]) + c * 2 * (b * m[2] - c * m[1]) - a * 2 * (a * m[1] - b * m[0]);
      if (up < .7 || y < ground.base(x, z) + .02) continue;
      const d = y - ground.height(x, z), e = s.S[i] * .05; if (d < -.03) { under++; if (!other(x, z, i)) alone++; continue; }   // another stone, or a part of this one, lies over it
      off.push(Math.abs(d));
      // At its very rim a stone is a wall; what a foot stands on lies inside of that.
      if ([[e, 0], [-e, 0], [0, e], [0, -e]].every(([u, v]) => ground.stone(x + u, z + v) > .01)) inner.push(Math.abs(d));
    }
  }
  const at = (p, list = off) => list.sort((a, b) => a - b)[Math.floor(list.length * p)] * 1000;
  console.log(`${s.count} stones, ${off.length} points: median ${at(.5).toFixed(1)} mm, 90 % ${at(.9).toFixed(1)} mm, 99 % ${at(.99).toFixed(1)} mm; inside the rim ${inner.length} points, 99 % ${at(.99, inner).toFixed(1)} mm; ${under} points under something, ${alone} of them under a part of the stone itself`);
  assert.ok(off.length > 5000 && at(.9) < 10 && at(.99) < 40 && inner.length > 5000 && at(.99, inner) < 20 && under < off.length * .2 && alone < off.length * .06);
});

test('as many stones as in the middle, everywhere', () => {
  const middle = file('placed.bin').length / 32 / (124 * 124), s = ground.stones, squares = new Map();
  for (let i = -9; i < 9; i++) for (let j = -9; j < 9; j++) { const m = 24 * Math.max(Math.abs(i + .5), Math.abs(j + .5)); if (m > 72 && m < 216) squares.set(`${i},${j}`, 0); }   // every square of the ring, empty or not
  for (let i = 0; i < s.count; i++) { const m = Math.max(Math.abs(s.X[i]), Math.abs(s.Z[i])); if (m > 72 && m < 216) { const k = `${Math.floor(s.X[i] / 24)},${Math.floor(s.Z[i] / 24)}`; squares.set(k, (squares.get(k) ?? 0) + 1 / 576); } }
  const all = [...squares.values()].sort((a, b) => a - b); console.log(`stones a square metre: middle ${middle.toFixed(2)}, outside ${(all.reduce((a, b) => a + b) / all.length).toFixed(2)}, thinnest 24 m ${all[2].toFixed(2)}`);
  assert.ok(all.reduce((a, b) => a + b) / all.length > middle * .8);
});

test('height answers fast out there too', () => {
  const pick = Array.from({ length: 4096 }, () => ring(64, 220)); let s = 0;
  for (let i = 0; i < 1e5; i++) s += ground.height(...pick[i & 4095]);
  const t = performance.now(); for (let i = 0; i < 1e6; i++) { const p = pick[i & 4095]; s += ground.height(p[0], p[1]); }
  const ns = performance.now() - t; console.log(`${ns.toFixed(0)} ns a call`); assert.ok(Number.isFinite(s) && ns < 1500);
});

test('nobody walks on over flat sand at the end of the land', () => {
  // Straight outwards from anywhere near the end: a step or a bank that stops a walker lies before the last metre.
  let open = 0, n = 0;
  for (let i = 0; i < 1200; i++) {
    const s = between(-190, 190), side = Math.floor(random() * 4), go = d => side === 0 ? [d, s] : side === 1 ? [-d, s] : side === 2 ? [s, d] : [s, -d];
    let most = 0; for (let d = 196; d < 236; d += .25) most = Math.max(most, Math.abs(ground.base(...go(d + 1.5)) - ground.base(...go(d))));
    n++; if (most < 1.2) open++;
  }
  console.log(`${open} of ${n} ways out are open`); assert.ok(open / n < .06);
  const p = { x: 400, z: -20 }; assert.ok(ground.hold(p, 2) && p.x === ground.half - 2 && p.z === -20 && !ground.hold(p, 2));
  assert.ok(ground.end(0, 0) === 0 && ground.end(ground.half, 0) === 1);
});

test('places to go to: apart from each other, far from the pod, with room for a herd to walk around each', () => {
  assert.ok(ground.places.length === 8);
  for (const p of ground.places) {
    assert.ok(p.name && p.r > 5 && Math.hypot(p.x - 3, p.z - 32) > 100 && Math.max(Math.abs(p.x), Math.abs(p.z)) <= ground.half - 58, p.name);
    for (const q of ground.places) if (p !== q) assert.ok(Math.hypot(p.x - q.x, p.z - q.z) > p.r + q.r, `${p.name} and ${q.name}`);
  }
});

// The middle as the first version read it: the finest grid alone.
function openOld(top, info) {
  const g = info.grids[0], b = new Uint8Array(top), A = new Float32Array(g.n * g.n), row = new Int32Array(g.n); let bit = g.at * 8, k = 0, left = 0, corner = 0;
  const one = () => { const v = b[bit >> 3] >> (bit & 7) & 1; bit++; return v; }, many = n => { let v = 0; for (let i = 0; i < n; i++) v |= one() << i; return v; };
  for (let i = 0; i < A.length; i++) {
    const x = i % g.n; if (i % 32 === 0) k = many(4);
    let q = 0; while (q < 20 && one()) q++; const r = q < 20 ? q << k | many(k) : many(20), d = r & 1 ? -((r + 1) >> 1) : r >> 1, up = row[x], v = d + (i < g.n ? x ? left : 0 : x ? left + up - corner : up);
    corner = up; row[x] = left = v; A[i] = v * g.step + g.min;
  }
  return (x, z) => { const fx = x * 16 + 1024, fz = z * 16 + 1024, i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, k = j * 2048 + i; if (u + v < 1) return A[k] + (A[k + 1] - A[k]) * u + (A[k + 2048] - A[k]) * v; const c = A[k + 2049]; return c + (A[k + 2048] - c) * (1 - u) + (A[k + 1] - c) * (1 - v); };
}
