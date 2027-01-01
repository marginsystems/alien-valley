import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CLEARING,
  REDDEN,
  LASTING,
  boltAt,
  boltsOf,
  closed,
  columns,
  density,
  depth,
  flicker,
  glow,
  lost,
  lullAt,
  reachOf,
  inside,
  plan,
  stateAt,
  thickAt,
  windAt,
  type StormPlan,
} from '../../src/storm/front.ts';
import type { Point3 } from '../../src/world/types.ts';

const SUN = Math.sin(0.33364),
  FLAT = Math.cos(0.33364);
const lightAt = (p: StormPlan, t: number, s: number) => {
  const st = stateAt(p, t),
    c = columns(st, s, 1.7, [FLAT * 0.5, SUN]);
  return {
    sun: REDDEN.map((k) => Math.exp(-c[0] * st.thick * k)),
    glow: [0, 1, 2].map((i) => glow(c[1] * st.thick, i, depth(c[0] * st.thick, c[1] * st.thick))),
    open: Math.exp(-c[1] * st.thick * 0.35),
  };
};

test('the wall reaches the middle after `warn`, stays for `hold` and is gone after the clearing', () => {
  for (const warn of [20, 60, 90])
    for (const hold of [0, 40]) {
      const p = plan({ from: 1, warn, hold });
      assert.ok(Math.abs(stateAt(p, warn).front) < 1e-9);
      assert.equal(stateAt(p, warn - 0.01).phase, 'coming');
      if (hold) assert.equal(stateAt(p, warn + 0.01).phase, 'here');
      assert.equal(stateAt(p, warn + hold + 0.01).phase, 'passing');
      assert.equal(stateAt(p, warn + hold + CLEARING).phase, 'calm');
      assert.equal(p.end, warn + hold + CLEARING);
    }
});

test('thickness is 0 to 1, grows towards the storm and never jumps', () => {
  const p = plan({ from: 0 });
  let last = 0;
  for (let t = 0; t <= p.end; t += 1 / 30) {
    const st = stateAt(p, t),
      v = thickAt(st, -st.front);
    assert.ok(v >= 0 && v <= 1);
    assert.ok(Math.abs(v - last) < 0.06, `a jump of ${Math.abs(v - last)} at ${t}`);
    assert.ok(thickAt(st, 100) >= thickAt(st, 0));
    last = v;
  }
  assert.ok(thickAt(stateAt(p, 80), 600) > 0.95);
  assert.ok(last < 0.01);
});

test('light fades and comes back without a jump: gold, dull red, a brown gloom', () => {
  const p = plan({ from: 0 });
  let last = lightAt(p, 0, -1800);
  assert.ok(last.sun[0] > 0.999 && last.open > 0.999);
  for (let t = 0; t <= p.end; t += 1 / 60) {
    const st = stateAt(p, t),
      now = lightAt(p, t, -st.front);
    for (let i = 0; i < 3; i++) {
      assert.ok(Math.abs(now.sun[i] - last.sun[i]) < 0.05, `sun ${t}`);
      assert.ok(Math.abs(now.glow[i] - last.glow[i]) < 0.05, `glow ${t}`);
    }
    assert.ok(Math.abs(now.open - last.open) < 0.05, `sky ${t}`);
    if (now.sun[0] < 0.9) assert.ok(now.sun[0] >= now.sun[2]);
    last = now;
  }
  assert.ok(last.sun[2] > 0.97 && last.open > 0.97, 'clean air at the end');
  const deep = lightAt(p, 80, 600);
  assert.ok(deep.sun[0] < 1e-6, 'no sun in the thick of it');
  assert.ok(deep.glow[0] > 0.06 && deep.glow[0] < 0.16 && deep.glow[0] > 3 * deep.glow[2], `${deep.glow}`);
});

test('the wall is as high as the cliffs and closed at the ground', () => {
  const st = stateAt(plan({}), 50);
  assert.ok(st.high > 240 && st.high < 330);
  assert.ok(inside(st, -50, 0) < 0 && inside(st, 50, 0) > 0 && inside(st, 600, st.high + 5) < 0);
  assert.ok(density(st, -200, 2) < 0.002, 'only fine dust ahead of the wall');
  assert.ok(density(st, -200, 2) * 50 < density(st, 200, 2));
  assert.ok(density(st, 200, 2) > density(st, 200, 80));
});

test('wind freshens ahead of the wall, blows with it, and is the same every time', () => {
  const p = plan({ from: 1.2 }),
    out = {} as Point3,
    again = {} as Point3,
    before = {} as Point3;
  windAt(p, stateAt(p, 80), 80, 600, out);
  const along = -(out.x * p.x + out.z * p.z);
  assert.ok(along > 15 && along < 40, `${along} m/s`);
  windAt(p, stateAt(p, 80), 80, 600, again);
  assert.deepEqual(out, again);
  windAt(null, null, 5, 0, out);
  assert.ok(Math.hypot(out.x, out.z) < 3);
  windAt(p, stateAt(p, 0), 0, -1800, before);
  windAt(null, null, 0, 0, out);
  assert.ok(Math.hypot(out.x - before.x, out.z - before.z) < 1e-6, 'a storm begins in the air that was there');
  let last: Point3 | null = null;
  for (let t = 0; t < p.end; t += 1 / 60) {
    const st = stateAt(p, t),
      w = windAt(p, st, t, -st.front, {} as Point3);
    if (last) assert.ok(Math.hypot(w.x - last.x, w.z - last.z) < 0.7, `wind jumps at ${t}`);
    last = w;
  }
});

test('lightning rises and dies without a jump, and the same storm brings the same bolts', () => {
  for (let n = 1; n < 40; n++) {
    let most = 0,
      last = 0,
      peak = 0,
      at = 0;
    for (let t = 0; t <= LASTING + 0.1; t += 1 / 120) {
      const v = flicker(t, n);
      most = Math.max(most, Math.abs(v - last));
      if (v > peak) {
        peak = v;
        at = t;
      }
      last = v;
    }
    assert.ok(peak > 0.7 && peak < 1.8, `peak ${peak}`);
    assert.ok(most < peak * 0.28, `step ${most} of ${peak}`);
    assert.equal(last, 0);
    assert.ok(at < 0.5);
    assert.equal(flicker(0, n), 0);
  }
  const p = plan({ from: 5.4, warn: 56, hold: 34 }),
    a = boltsOf(p);
  assert.deepEqual(a, boltsOf(plan({ from: 5.4, warn: 56, hold: 34 })));
  assert.ok(a.filter((b) => b.here).length >= 3 && a.filter((b) => !b.here).length >= 3);
  for (const b of a) assert.ok(b.t > 0 && b.t < 90);
  assert.equal(boltsOf(plan({ from: 5.4, lightning: 0 })).length, 0);
  assert.ok(boltAt(14, reachOf(34)) > 3.5 * boltAt(33, reachOf(34)));
});

test('gusts close the view to about 6 m, lulls open it to 20 and more, several times while the storm is here', () => {
  const sight = (lull: number) => 2.6 / (lost(1.7) * closed(lull));
  assert.ok(sight(0) < 7 && sight(0) > 4, `${sight(0)}`);
  assert.ok(sight(1) > 20, `${sight(1)}`);
  let open = 0,
    shut = 0,
    was = 0;
  for (let t = 56; t < 90; t += 0.05) {
    const v = lullAt(t);
    if (v > 0.7 && was !== 1) {
      open++;
      was = 1;
    }
    if (v < 0.3 && was !== -1) {
      shut++;
      was = -1;
    }
  }
  assert.ok(open >= 3 && shut >= 3, `${open} lulls, ${shut} gusts`);
});

test('a low sun does not make the thick of the storm darker', async () => {
  const { depth, glow } = await import('../../src/storm/front.ts'),
    noon = 0.3275;
  for (const low of [0.1747, 0.1253])
    for (const up of [2, 6, 12]) {
      const sun = up / low,
        was = glow(up, 0, depth(up / noon, up)),
        is = glow(up, 0, depth(sun, up, low / noon));
      assert.ok(Math.abs(is / was - 1) < 0.01, `${low} ${up}: ${is} instead of ${was}`);
    }
});

test('the approach and two breaks recur from the shared clock, with time for every tail', () => {
  const p = plan({ warn: 56, hold: 32 }),
    seen = new Set<number>();
  let previous = 0,
    peaks = 0,
    held = 0;
  for (let j = 0; j < p.end * 60; j++) {
    const { surge } = stateAt(p, j / 60);
    const open = surge?.opening ?? 0;
    assert.ok(Math.abs(open - previous) < 0.011);
    if (open && !previous) peaks++;
    if (open === 1) held++;
    if (surge && !seen.has(surge.index)) {
      seen.add(surge.index);
      assert.ok(surge.age <= -2.98);
      assert.equal(stateAt(p, j / 60 + 21).surge?.index, surge.index);
    }
    previous = open;
  }
  assert.deepEqual([...seen], [0, 1, 2]);
  assert.equal(peaks, 2);
  assert.ok(held >= 420);
  assert.equal(stateAt(p, p.end).surge, null);
  const short = plan({ warn: 2, hold: 6 });
  for (let i = 0; i <= short.end; i++) assert.equal(stateAt(short, i).surge, null);
});
