import test from 'node:test';
import assert from 'node:assert/strict';
import { grow, formNames } from '../../src/animal/genome.ts';
import { Walker } from '../../src/animal/walker.ts';
import { createRig } from '../../src/animal/rig.ts';
import { tubes, type Growth } from '../../src/animal/assemble.ts';
import { lighter, steps } from '../../src/animal/lighter.ts';
import { sculpt } from '../../src/animal/flesh.ts';
import { display } from '../../src/animal/morphology.ts';
import type { Form, Plan } from '../../src/animal/types.ts';

type Lists = Record<Exclude<keyof Growth, 'sheets'>, number[]> & { sheets?: number[] };

function parts(plan: Plan) {
  const walker = new Walker(plan, { half: 1e4, height: () => 0 });
  const { ids } = createRig(plan, walker),
    h = walker.head,
    L = plan.head.length;
  const P = (x: number, y: number, z: number) =>
    h.base
      .clone()
      .addScaledVector(h.up, y * L)
      .addScaledVector(h.dir, z * L)
      .setX(x * L);
  const out: Lists = { position: [], normal: [], grain: [], tone: [], part: [], bone: [], weight: [], index: [] };
  display(plan, { walker, ids, out, P, ...tubes(out) });
  return { out, ids, P };
}

test('each display is repeatable and uses the existing skin attributes', () => {
  for (const form of formNames) {
    const plan = grow(24, { form }),
      { out, P } = parts(plan);
    assert.deepEqual(parts(plan).out, out, form);
    const n = out.position.length / 3;
    assert.ok(n > 0 && out.position.every(Number.isFinite), form);
    assert.ok(out.index.length > 0 && out.index.length <= 3600 * 3, form);
    assert.ok(
      out.index.every((i) => Number.isInteger(i) && i >= 0 && i < n),
      form,
    );
    for (const a of [out.tone, out.part, out.weight]) {
      assert.equal(a.length, n * 4);
      assert.ok(
        a.every((v) => v >= 0 && v <= 1),
        form,
      );
    }
    for (const a of [out.grain, out.normal]) {
      assert.equal(a.length, n * 3);
      for (let i = 0; i < a.length; i += 3) {
        assert.ok(Math.abs(Math.hypot(a[i], a[i + 1], a[i + 2]) - 1) < 1e-5, form);
      }
    }
    if (form === 'giant') {
      const nose = P(0, -0.065, 0.985);
      for (let i = 2; i < out.position.length; i += 3) assert.ok(out.position[i] < nose.z);
    }
  }
});

test('each piece rides one bone, clear of the legs, lids and ears', () => {
  for (const form of formNames) {
    const { out, ids } = parts(grow(3, { form, young: 0.48 }));
    const anchors = new Set([ids.head, ids.jaw, ...ids.spine, ...ids.tail]);
    for (let i = 0; i < out.index.length; i += 3) {
      const bone = out.bone[out.index[i] * 4];
      assert.ok(anchors.has(bone), form);
      for (let j = i; j < i + 3; j++) {
        const k = out.index[j] * 4;
        assert.equal(out.bone[k], bone);
        assert.equal(out.weight[k], 1);
        assert.equal(out.weight[k + 1] + out.weight[k + 2] + out.weight[k + 3], 0);
      }
    }
  }
});

test('a hanging tail turns its fan up before reaching the floor', () => {
  for (const seed of [65, 177]) {
    const plan = grow(seed, { form: 'strider' }),
      { out } = parts(plan);
    for (let i = 1; i < out.position.length; i += 3) assert.ok(out.position[i] > 0);
  }
});

test('both faces of each membrane keep their own normals at every distance', () => {
  for (const form of ['hexer', 'strider', 'skink'] as Form[]) {
    const plan = grow(12, { form }),
      { out } = parts(plan);
    for (const step of steps(plan)) {
      const ids = lighter(out, step);
      const faces = new Set();
      for (let i = 0; i < ids.length; i += 3) {
        const face = out.sheets!.findLastIndex((k) => k <= ids[i]);
        faces.add(face);
        for (let j = 1; j < 3; j++)
          assert.equal(
            out.sheets!.findLastIndex((k) => k <= ids[i + j]),
            face,
          );
      }
      assert.equal(faces.size, form === 'strider' ? 2 : 4);
    }
  }
});

test('the valley two strider has flesh around the root of its fan', () => {
  const plan = grow(650021, { form: 'strider' });
  const walker = new Walker(plan, { half: 1e4, height: () => 0 });
  const flesh = sculpt(plan, walker, createRig(plan, walker));
  const { out } = parts(plan);
  const i = out.sheets![0] * 3;
  const [x, y, z] = out.position.slice(i, i + 3);
  assert.ok(flesh.full(x, y, z) < -flesh.cell * 0.5);
});
