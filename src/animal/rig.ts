import { Matrix4, Vector3 } from 'three';
import type { BonePart, Eye, Plan, RigBone, RigIds } from './types.ts';
import type { Walker } from './walker.ts';

const X = new Vector3(),
  Y = new Vector3(),
  Z = new Vector3(),
  side = new Vector3(),
  a = new Vector3(),
  b = new Vector3();
const local = new Matrix4(),
  turn = new Matrix4();

export interface Segment {
  a: Vector3;
  b: Vector3;
}
export interface Rig {
  bones: RigBone[];
  matrices: Matrix4[];
  update(w?: Walker): Matrix4[];
  segments(w?: Walker): Segment[];
  ids: RigIds;
  count: number;
}

function aim(out: Matrix4, from: Vector3, to: Vector3, across: Vector3) {
  Y.subVectors(to, from).normalize();
  X.copy(across).addScaledVector(Y, -across.dot(Y)).normalize();
  Z.crossVectors(X, Y);
  return out.makeBasis(X, Y, Z).setPosition(from);
}

export function createRig(plan: Plan, walker: Walker, eyes: Eye[] = []): Rig {
  const bones: RigBone[] = [];
  const add = (name: string, parent: number, extra: BonePart = {} as BonePart) =>
    bones.push({ name, parent, ...extra }) - 1;
  const spine: number[] = [],
    neck: number[] = [],
    tail: number[] = [],
    legs: number[][] = [],
    lids: number[] = [],
    ears: number[] = [];
  for (let i = 0; i < walker.parts; i++) spine.push(add('spine' + i, i ? spine[i - 1] : -1, { part: 'spine', i }));
  for (let i = 0; i < plan.neck.n; i++)
    neck.push(add('neck' + i, i ? neck[i - 1] : spine[walker.parts - 1], { part: 'neck', i }));
  const head = add('head', neck[plan.neck.n - 1], { part: 'head' }),
    jaw = add('jaw', head, { part: 'jaw' });
  if (plan.extras.ears) for (const s of [1, -1]) ears.push(add('ear' + s, head, { part: 'ear', side: s }));
  for (let e = 0; e < plan.head.eyes; e++)
    for (const s of [1, -1]) lids.push(add('lid' + e + s, head, { part: 'lid', side: s, e }));
  for (let i = 0; i < plan.tail.n; i++) tail.push(add('tail' + i, i ? tail[i - 1] : spine[0], { part: 'tail', i }));
  walker.legs.forEach((l, k) => {
    const j = Math.round(((l.g.z - walker.z0) / (walker.z1 - walker.z0)) * walker.parts),
      root = spine[Math.min(walker.parts - 1, j)];
    const u = add('thigh' + k, root, { part: 'leg', k, seg: 0, side: l.side }),
      s = add('shin' + k, u, { part: 'leg', k, seg: 1, side: l.side }),
      f = add('foot' + k, s, { part: 'leg', k, seg: 2, side: l.side }),
      t = add('toe' + k, f, { part: 'leg', k, seg: 3, side: l.side });
    legs.push([u, s, f, t]);
  });
  const jawAt = plan.head.length * 0.12,
    jawLow = -plan.head.length * plan.head.skull * 0.22;
  const matrices = bones.map(() => new Matrix4());

  function update(w = walker) {
    const breath = 1 + w.lungs * (0.012 + 0.016 * w.effort);
    for (let i = 0; i < w.parts; i++) {
      const m = aim(
        matrices[spine[i]],
        w.spine[i].p,
        w.spine[i + 1].p,
        side.addVectors(w.spine[i].side, w.spine[i + 1].side),
      );
      const t = (i + 0.5) / w.parts,
        chest = Math.exp(-(((t - (plan.pairs === 1 ? 0.7 : 0.62)) / 0.22) ** 2)),
        k = 1 + (breath - 1) * chest;
      m.elements[0] *= k;
      m.elements[1] *= k;
      m.elements[2] *= k;
      const v = 1 + (k - 1) * 0.6;
      m.elements[8] *= v;
      m.elements[9] *= v;
      m.elements[10] *= v;
    }
    const n = plan.neck.n,
      end = w.spine[w.parts].side;
    for (let i = 0; i < n; i++)
      aim(matrices[neck[i]], w.neck[i], w.neck[i + 1], side.copy(end).lerp(w.head.side, (i + 0.5) / n));
    const h = w.head;
    X.copy(h.side);
    Z.copy(h.dir);
    Y.copy(h.up);
    matrices[head].makeBasis(X, Y, Z).setPosition(h.base);
    local
      .makeTranslation(0, jawLow, jawAt)
      .multiply(turn.makeRotationX(h.jaw))
      .multiply(turn.makeTranslation(0, -jawLow, -jawAt));
    matrices[jaw].multiplyMatrices(matrices[head], local);
    ears.forEach((id, k) => {
      const s = k ? -1 : 1,
        e = plan.head,
        x = e.broad * 0.4 * e.length * s,
        y = e.skull * 0.36 * e.length,
        z = 0.1 * e.length;
      const flick = Math.sin(w.time * 1.7 + k * 2.1) > 0.93 ? Math.sin(w.time * 38) * 0.12 : 0;
      local
        .makeTranslation(x, y, z)
        .multiply(turn.makeRotationZ(s * (-0.1 * w.moving + flick + Math.sin(w.time * 0.9 + k) * 0.05)))
        .multiply(turn.makeRotationX(-0.25 * Math.min(1, w.froude ?? 0) * w.moving))
        .multiply(turn.makeTranslation(-x, -y, -z));
      matrices[ears[k]].multiplyMatrices(matrices[head], local);
    });
    lids.forEach((id, k) => {
      const eye = eyes[k];
      if (!eye) {
        matrices[id].copy(matrices[head]);
        return;
      }
      const shut = Math.sin(Math.PI * Math.min(1, h.blink)) ** 1.5,
        c = eye.centre;
      local
        .makeTranslation(c.x, c.y, c.z)
        .multiply(turn.makeRotationAxis(eye.axis, eye.close * shut))
        .multiply(turn.makeTranslation(-c.x, -c.y, -c.z));
      matrices[id].multiplyMatrices(matrices[head], local);
    });
    for (let i = 0; i < plan.tail.n; i++) aim(matrices[tail[i]], w.tail[i].p, w.tail[i + 1].p, w.tailSide);
    w.legs.forEach((l, k) => {
      const [u, s, f, t] = legs[k];
      aim(matrices[u], l.hip, l.knee, l.hinge);
      aim(matrices[s], l.knee, l.ankle, l.hinge);
      aim(matrices[f], l.ankle, l.ball, l.across);
      aim(matrices[t], l.ball, l.tip, l.across);
      if (l.load > 1) {
        const k = 1 + Math.min(0.05, (l.load - 1) * 0.025),
          e = matrices[u].elements;
        for (const c of [0, 1, 2, 8, 9, 10]) e[c] *= k;
      }
    });
    return matrices;
  }
  function segments(w = walker) {
    const h = w.head,
      L = plan.head.length;
    return bones.map((o) => {
      let p: Vector3, q: Vector3;
      if (o.part === 'spine') {
        p = w.spine[o.i].p;
        q = w.spine[o.i + 1].p;
      } else if (o.part === 'neck') {
        p = w.neck[o.i];
        q = w.neck[o.i + 1];
      } else if (o.part === 'tail') {
        p = w.tail[o.i].p;
        q = w.tail[o.i + 1].p;
      } else if (o.part === 'leg') {
        const l = w.legs[o.k];
        p = [l.hip, l.knee, l.ankle, l.ball][o.seg];
        q = [l.knee, l.ankle, l.ball, l.tip][o.seg];
      } else {
        p = h.base;
        q = a.copy(h.base).addScaledVector(h.dir, L);
      }
      return { a: p.clone(), b: b.copy(q).clone() };
    });
  }
  return {
    bones,
    matrices,
    update,
    segments,
    ids: { spine, neck, head, jaw, ears, lids, tail, legs },
    count: bones.length,
  };
}
