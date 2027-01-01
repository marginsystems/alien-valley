import test from 'node:test';
import assert from 'node:assert/strict';
import { fitBody, layOut, scalesAt, scale, shapeOf } from '../../src/skin/fit.ts';
import { standIn } from '../../tools/skin/body.ts';

const { geometry } = standIn(null, null, 0.022),
  a = (name: string) => geometry.attributes[name].array;
const body = {
  position: a('position'),
  normal: a('normal'),
  index: geometry.index!.array,
  tone: a('tone'),
  part: a('part'),
  grain: a('grain'),
};
const skin = { kind: 'scales' as const, grain: 0.022, seed: 5 };
const started = performance.now(),
  fit = fitBody(body, skin),
  took = performance.now() - started,
  laid = fit.scales!;

test('the distance along the body grows with the grain', () => {
  let sum = 0,
    off = 0;
  for (let t = 0; t < body.index.length; t += 3) {
    const i = body.index[t],
      j = body.index[t + 1],
      d = [0, 1, 2].map((m) => body.position[j * 3 + m] - body.position[i * 3 + m]),
      want = d.reduce((s, v, m) => s + (v * (body.grain[i * 3 + m] + body.grain[j * 3 + m])) / 2, 0),
      got = fit.data[j * 4] - fit.data[i * 4];
    sum += want * want;
    off += (got - want) ** 2;
  }
  assert.ok(off / sum < 0.12, `the slope misses the grain by ${(off / sum).toFixed(3)}`);
});

test('horns count from the skin to the tip', () => {
  let base = 1,
    tip = 0;
  for (let i = 0; i < fit.vertices; i++) {
    const y = body.position[i * 3 + 1];
    if (body.part[i * 4] > 0.9 && y > 1.6) {
      if (y > 1.92) tip = Math.max(tip, fit.data[i * 4 + 1]);
      if (y < 1.76) base = Math.min(base, fit.data[i * 4 + 1]);
    }
  }
  assert.ok(tip > 0.7 && base < 0.2, `misses: tip ${tip}, base ${base}`);
});

test('scales cover the skin, and the table finds every one of them', () => {
  assert.ok(laid.many > 1500 && laid.many < 60000, `${laid.many} scales`);
  const all = Array.from({ length: laid.many }, (_, e) => scale(laid, e)),
    cell = 0.06,
    bins = new Map<string, number[]>(),
    key = (x: number, y: number, z: number) =>
      `${Math.floor(x / cell)},${Math.floor(y / cell)},${Math.floor(z / cell)}`;
  all.forEach((s, e) => {
    const k = key(s.x, s.y, s.z);
    bins.has(k) ? bins.get(k)!.push(e) : bins.set(k, [e]);
  });
  let asked = 0,
    bare = 0,
    missed = 0,
    near = 0;
  for (let t = 0; t < body.index.length; t += 3 * 7) {
    const v = [0, 1, 2].map((k) => body.index[t + k]);
    if (v.some((i) => body.part[i * 4] > 0.3 || body.part[i * 4 + 1] > 0.5)) continue;
    const [x, y, z] = [0, 1, 2].map((m) => v.reduce((s, i) => s + body.position[i * 3 + m] / 3, 0));
    asked++;
    const found = new Set(scalesAt(laid, x, y, z));
    let close = false;
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++)
        for (let k = -1; k <= 1; k++)
          for (const e of bins.get(key(x + i * cell, y + j * cell, z + k * cell)) || []) {
            const s = all[e],
              d = Math.hypot(s.x - x, s.y - y, s.z - z) / s.size;
            if (d < 0.62) close = true;
            if (d < shapeOf(s.lap).side * 0.95) {
              near++;
              if (!found.has(e)) missed++;
            }
          }
    if (!close) bare++;
  }
  assert.ok(asked > 500);
  assert.ok(bare / asked < 0.03, `${bare} of ${asked} places are bare`);
  assert.ok(missed / near < 0.01, `${missed} of ${near} scales were not found`);
});

test('scales are larger on the back than on the feet', () => {
  const back = [0, 0],
    foot = [0, 0];
  for (let e = 0; e < laid.many; e++) {
    const s = scale(laid, e);
    if (s.y < 0.15) {
      foot[0] += s.size;
      foot[1]++;
    } else if (Math.abs(s.x) < 0.08 && s.y > 1.3 && Math.abs(s.z) < 0.3) {
      back[0] += s.size;
      back[1]++;
    }
  }
  assert.ok(back[1] > 5 && foot[1] > 50);
  assert.ok(back[0] / back[1] > (foot[0] / foot[1]) * 1.6, `${back} ${foot}`);
});

test('the same seed lays the same scales', () => {
  const again = fitBody(body, skin).scales!;
  assert.equal(again.many, laid.many);
  assert.deepEqual(again.spots.slice(0, 4000), laid.spots.slice(0, 4000));
});

test('a giant gets larger scales instead of too many', () => {
  const huge = fitBody(body, { ...skin, grain: 0.0022 }).scales!;
  assert.ok(huge.many <= 60000 && huge.grow > 1, `${huge.many} scales, grown ${huge.grow}`);
});
console.log(
  `note: ${fit.vertices} vertices, ${laid.many} scales, ${laid.cells} cells, ${laid.lost} left out, ${Math.round(took)} ms`,
);
test('a layout made in a worker is the layout made on the page', () => {
  const made = structuredClone(layOut({ skin }, body));
  assert.equal(made.vertices, fit.vertices);
  assert.deepEqual(made.scales!.spots, laid.spots);
  assert.ok(made.buffers!.length === 4 && made.buffers!.every((b) => b instanceof ArrayBuffer));
});

test('legs count from the hip to the toes, and the skin is loose around a joint', () => {
  const made = fitBody(body, { ...skin, kind: 'hide', leg: 1 }, { scales: false }),
    at = (i: number, k: number) => made.data[i * 4 + k],
    tone = (i: number) => body.tone[i * 4 + 2];
  let toe = 0,
    toes = 0,
    trunk = 0,
    trunks = 0,
    joint = 0,
    joints = 0,
    open = 0,
    opens = 0;
  for (let i = 0; i < made.vertices; i++) {
    if (body.part[i * 4] > 0.3) continue;
    const y = body.position[i * 3 + 1];
    if (y < 0.05) {
      toe += at(i, 1);
      toes++;
    }
    if (y > 1.35 && Math.abs(body.position[i * 3]) < 0.1) {
      trunk += at(i, 1);
      trunks++;
    }
    if (tone(i) > 0.3) {
      joint += at(i, 2);
      joints++;
    } else if (tone(i) < 0.02) {
      open += at(i, 2);
      opens++;
    }
  }
  assert.ok(toe / toes > 0.85 && trunk / trunks < 0.05, `toes ${toe / toes}, trunk ${trunk / trunks}`);
  assert.ok(
    joints > 50 && joint / joints > 0.15 && open / opens < (joint / joints) * 0.3,
    `joints ${joint / joints}, open skin ${open / opens}`,
  );
});
