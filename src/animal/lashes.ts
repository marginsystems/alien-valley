import { Vector3 } from 'three';
import { seeded } from './random.ts';
import type { Growth, Share, Tubes } from './assemble.ts';
import type { Flesh } from './flesh.ts';
import type { Plan, RigIds } from './types.ts';

interface Root {
  score: number;
  i: number;
  c: number;
  w: number;
}

export function lashes(
  plan: Plan,
  f: Flesh,
  ids: RigIds,
  out: Growth,
  weights: Float32Array,
  bones: number,
  bothSides: Tubes['bothSides'],
): void {
  if (plan.stance !== 'upright' && plan.stance !== 'column') return;
  const random = seeded(plan.seed ^ 0x5e7ae);
  const delta = new Vector3();
  for (const [e, eye] of f.eyes.entries()) {
    const lid = ids.lids[e * 2],
      count = e ? 7 : 11,
      slots = Array<Root | undefined>(count);
    for (let i = 0; i < f.total; i++) {
      const w = weights[i * bones + lid];
      if (w < 0.76) continue;
      delta
        .fromArray(f.pos, i * 3)
        .sub(eye.p)
        .divideScalar(eye.r);
      const c = delta.dot(eye.along),
        a = delta.dot(eye.out),
        b = delta.dot(eye.up);
      if (a < 0.53 || b < 0.19 || Math.abs(c) > 0.81) continue;
      const s = ((c + 0.81) * count) / 1.62,
        j = Math.min(count - 1, Math.floor(s));
      const score = Math.abs(b - (0.66 - 0.38 * c * c - 0.12 * c)) + 0.04 * Math.abs(s - j - 0.5) - 0.3 * a;
      if (!slots[j] || score < slots[j]!.score) slots[j] = { score, i, c, w };
    }
    for (const root of slots) {
      if (!root) continue;
      const { i, c, w } = root;
      const length = eye.r * random.range(0.35, 0.56) * (1 - 0.29 * c);
      const lean = c * 0.47 + random.range(-0.47, -0.19);
      const point = (a: number, b: number) =>
        new Vector3()
          .fromArray(f.pos, i * 3)
          .addScaledVector(eye.out, length * a)
          .addScaledVector(eye.up, length * b)
          .addScaledVector(eye.along, length * a * lean);
      const follow = (id: number) => (): Share[] => [
        [id, w],
        [ids.head, 1 - w],
      ];
      (out.sheets ??= []).push(out.position.length / 3);
      bothSides(
        [point(-0.08, 0), point(0.44, 0.02), point(0.93, 0.34)],
        (t) => eye.r * (0.029 - 0.026 * t),
        { weights: follow(lid), side: eye.up, long: length, rings: 5, sides: 5 },
        { weights: follow(ids.lids[e * 2 + 1]) },
      );
    }
  }
}
