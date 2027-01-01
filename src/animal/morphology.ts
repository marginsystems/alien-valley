import { Vector3 } from 'three';
import { lerp, seeded, smooth } from './random.ts';
import type { Growth, Tubes } from './assemble.ts';
import type { Flesh } from './flesh.ts';
import type { Plan, Random, RigIds } from './types.ts';
import type { Walker } from './walker.ts';

interface PanelPoint {
  p: Vector3;
  sky: number;
  back: number;
  fold: number;
  horn: number;
  thin: number;
}

export interface DisplayContext extends Tubes {
  walker: Walker;
  ids: RigIds;
  out: Growth;
  P: Flesh['P'];
}

function panel(
  out: Growth,
  bone: number,
  rows: number,
  cols: number,
  thickness: number,
  sample: (u: number, v: number) => PanelPoint,
) {
  const points: PanelPoint[] = [],
    stride = cols + 1;
  for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) points.push(sample(i / rows, j / cols));
  const along = new Vector3(),
    across = new Vector3(),
    normal = new Vector3();
  for (const side of thickness ? [1, -1] : [1]) {
    const base = out.position.length / 3;
    if (thickness) (out.sheets ??= []).push(base);
    for (let i = 0; i <= rows; i++)
      for (let j = 0; j <= cols; j++) {
        const k = i * stride + j,
          { p, sky, back, fold, horn, thin } = points[k];
        along.subVectors(points[i < rows ? k + stride : k].p, points[i ? k - stride : k].p).normalize();
        across.subVectors(points[j < cols ? k + 1 : k].p, points[j ? k - 1 : k].p);
        normal.crossVectors(along, across).normalize().multiplyScalar(side);
        const h = thickness * (1 - i / rows) * (1 - ((2 * j) / cols - 1) ** 6);
        out.position.push(p.x + h * normal.x, p.y + h * normal.y, p.z + h * normal.z);
        out.normal.push(normal.x, normal.y, normal.z);
        out.grain.push(along.x, along.y, along.z);
        out.tone.push(sky, back, fold, 1);
        out.part.push(horn, 0, thin, 0);
        out.bone.push(bone, 0, 0, 0);
        out.weight.push(1, 0, 0, 0);
        if (!i || !j) continue;
        const a = base + k - stride - 1,
          b = a + stride;
        if (side > 0) out.index.push(a, b, a + 1, b, b + 1, a + 1);
        else out.index.push(a, a + 1, b, b, a + 1, b + 1);
      }
  }
}

function shell(plan: Plan, walker: Walker, ids: RigIds, out: Growth, r: Random) {
  const crab = plan.form === 'crab',
    W = plan.width / 2,
    D = plan.depth;
  const dome = r.range(0.22, 0.31) * (crab ? 1 : 0.72);
  for (let i = 1; i < walker.parts - 1; i++) {
    const a = walker.spine[i].p,
      b = walker.spine[i + 1].p;
    const size = Math.sin((Math.PI * (i + 0.5)) / walker.parts);
    panel(out, ids.spine[i], 9, 24, 0, (u, v) => {
      const x = 2 * v - 1,
        angle = x * 1.45;
      const arch = Math.cos(angle),
        keel = Math.cos(angle * 8) ** 6;
      const lip = smooth(0, 0.26, u) * (1 - smooth(0.24, 1, u));
      const cap = lip * (0.62 + 0.38 * size) * (1 - x ** 8);
      const z = (u - 0.5) * 1.42 + 0.5 + 0.24 * (1 - arch) - 0.08 * keel * lip;
      const p = a.clone().lerp(b, z);
      p.x += W * Math.sin(angle) * (0.68 + (crab ? 0.64 : 0.54) * cap);
      p.y += D * (arch * (0.14 + cap * (0.14 + dome + 0.035 * keel)) - 0.08 * x ** 6);
      return {
        p,
        sky: 0.52 + 0.48 * lip,
        back: 0.43 + 0.39 * arch,
        fold: 0.28 * (1 - lip),
        horn: 0.24 + 0.3 * (1 - lip) + 0.14 * keel,
        thin: 0,
      };
    });
  }
}

function frill(plan: Plan, { out, ids, P }: DisplayContext, r: Random) {
  const { length, skull, broad } = plan.head,
    small = plan.form === 'skink';
  const span = small ? r.range(0.45, 0.58) : r.range(0.64, 0.85);
  const rays = r.int(5, 8),
    start = plan.extras.ears || plan.extras.horns === 'swept' ? 0.66 : 0.31;
  for (const side of [1, -1])
    panel(out, ids.head, 9, rays * 6, length * 0.009, (u, v) => {
      const a = lerp(start, small ? 2.28 : 2.48, v);
      const rib = Math.cos(v * rays * Math.PI) ** 6;
      const scallop = 1 - 0.115 * (1 - rib) * u ** 3;
      const reach = span * u * scallop * (0.68 + 0.32 * Math.sin(v * Math.PI));
      const x = (broad * 0.22 + reach) * Math.sin(a);
      const y = (skull * 0.19 + reach * (small ? 0.62 : 0.86)) * Math.cos(a);
      const z = 0.035 - reach * (0.59 + 0.26 * u) + reach * (0.055 * rib + 0.06 * Math.cos(a * 3));
      return {
        p: P(side * x, y, z),
        sky: 0.48 + 0.52 * u,
        back: 0.67 - 0.36 * v,
        fold: 0.27 * (1 - rib),
        horn: 0.38 * rib,
        thin: smooth(0.12, 0.64, u) * (1 - 0.76 * rib),
      };
    });
}

function tail(plan: Plan, { walker, ids, out, bothSides }: DisplayContext, r: Random) {
  const { n, length, heavy } = plan.tail,
    bone = ids.tail[n - 1];
  const a = walker.tail[n - 1].p,
    b = walker.tail[n].p,
    root = a.clone().lerp(b, plan.form === 'strider' ? 0.66 : 0.84);
  const axis = b.clone().sub(a).normalize(),
    up = new Vector3(0, -axis.z, axis.y);
  const size = Math.min(plan.depth * r.range(0.65, 0.94), length * 0.52);
  const point = (x: number, y: number, z: number) =>
    root
      .clone()
      .addScaledVector(axis, z * size)
      .addScaledVector(up, y * size)
      .setX(x * size);
  if (plan.form === 'crawler') {
    bothSides(
      [point(0, 0, 0), point(0.14, 0.13, 0.28), point(0.29, 0.35, 0.7), point(0.52, 0.52, 1)],
      (t) => size * (0.045 * (1 - t) + 0.14 * Math.sin(t * Math.PI) ** 1.3 + 0.003),
      { bone, side: up, flat: 0.32, long: size, rings: 16, sides: 12, horn: 0.22, thin: 0.58 },
    );
  } else {
    const ribs = r.int(6, 10),
      lift = heavy ? 0.32 : 0.92;
    const angle = 0.12 - Math.atan(lift);
    if (Math.atan2(axis.y, -axis.z) < angle) {
      axis.set(0, Math.sin(angle), -Math.cos(angle));
      up.set(0, -axis.z, axis.y);
    }
    panel(out, bone, 10, ribs * 6, size * 0.009, (u, v) => {
      const x = 2 * v - 1,
        rib = Math.cos(v * ribs * Math.PI) ** 4;
      const reach = u * (1 - 0.23 * x * x - 0.11 * (1 - rib) * u ** 3);
      const p = point(x * (0.025 + 0.87 * reach), lift * reach + (0.17 * x * x + 0.045 * rib) * u, reach);
      return {
        p,
        sky: 0.5 + 0.5 * u,
        back: 0.64 - 0.25 * u,
        fold: 0.16 * (1 - rib),
        horn: 0.34 * rib,
        thin: smooth(0.16, 0.6, u) * (1 - 0.78 * rib),
      };
    });
  }
}

export function display(plan: Plan, context: DisplayContext): void {
  const { form, head } = plan,
    { walker, ids, out, P, hard, bothSides } = context;
  const r = seeded(plan.seed ^ 0x6f724e),
    L = head.length;
  if (form === 'crab' || form === 'strand') shell(plan, walker, ids, out, r);
  if (form === 'hexer' || form === 'skink') frill(plan, context, r);
  if (form === 'crawler' || form === 'strider') tail(plan, context, r);
  if (form === 'giant') {
    const d = r.range(0.92, 1.18);
    hard(
      [
        P(0, -0.055, 0.64),
        P(0, -0.155, 0.74),
        P(0, -0.31, 0.84),
        P(0, -0.46, 0.89),
        P(0, -0.69 * d, 0.86),
        P(0, -0.95 * d, 0.84),
        P(0, -1.11 * d, 0.94),
        P(0, -1.12 * d, 1.04),
        P(0, -1.04 * d, 1.09),
      ],
      (t) =>
        L *
        (0.113 - 0.071 * t) *
        (0.09 + 0.91 * smooth(0, 0.235, t)) *
        (1 + 0.065 * Math.sin(32 * Math.PI * t)) *
        (1 - 0.98 * smooth(0.956, 1, t)),
      { bone: ids.jaw, rings: 64, sides: 16, flat: 0.94, long: L * d, horn: 0, wet: (t) => smooth(0.77, 0.98, t) },
    );
  }
  if (form === 'grazer' || form === 'runner') {
    const runner = form === 'runner',
      count = runner ? 3 : r.int(4, 6);
    const width = runner ? head.broad : head.snoutWide,
      span = r.range(0.42, 0.62);
    for (let i = 0; i < count; i++) {
      const f = i / (count - 1),
        z = runner ? 0.21 - 0.09 * f : 0.82 - 0.13 * f;
      const y = runner ? 0.012 - 0.093 * f : -0.042 + 0.036 * f + 0.017 * Math.sin(i * 2.4);
      const reach = span * (1 - 0.43 * f),
        back = runner ? 0.67 - 0.13 * f : 0.06 + 0.34 * f;
      const tip = y + (runner ? 0.18 : 0.08 + 0.075 * Math.sin(i * 2.9)) - f * 0.32;
      bothSides(
        [
          P(width * (runner ? 0.15 : 0.22), y, z),
          P(width * (runner ? 0.49 : 0.53) + reach * 0.25, y - 0.025, z - back * 0.1),
          P(width * 0.53 + reach * 0.82, lerp(y, tip, 0.54), z - back * 0.56),
          P(width * 0.5 + reach, tip, z - back),
        ],
        (t) =>
          L *
          (runner
            ? 0.0015 + 0.041 * (0.78 + 0.58 * Math.sin(Math.PI * t)) * (1 - t) ** 0.68
            : 0.00045 + 0.0058 * (1 - t) ** 0.81 + 0.004 * Math.exp(-((t - 0.16) ** 2) * 130)),
        {
          bone: ids.head,
          side: walker.head.dir,
          long: L * reach,
          flat: runner ? 0.38 : 1,
          rings: 12,
          sides: runner ? 10 : 7,
          horn: runner ? 0.17 : 0.87,
          thin: runner ? 0.64 : 0,
        },
      );
    }
  }
}
