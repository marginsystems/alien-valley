import { grow } from '../src/animal/genome.ts';
import { Walker } from '../src/animal/walker.ts';
import { assemble } from '../src/animal/assemble.ts';
import { createRig } from '../src/animal/rig.ts';
import { Vector3 } from 'three';
import type { Form, Socket } from '../src/animal/types.ts';
const flat = { half: 1e4, height: () => 0 },
  V3 = (e: Socket) => ({
    ...e,
    centre: new Vector3(...e.centre),
    axis: new Vector3(...e.axis),
    out: new Vector3(...e.out),
    up: new Vector3(...e.up),
  });
for (const job of process.argv.slice(2)) {
  const [seed, form] = job.split(':'),
    plan = grow(+seed, form ? { form: form as Form } : {});
  if (!plan.tail.n) continue;
  const body = assemble(plan, new Walker(plan, flat)),
    eyes = body.eyes.map(V3),
    rest = new Walker(plan, flat),
    rig0 = createRig(plan, rest, eyes),
    inv = rig0.update(rest).map((m) => m.clone().invert());
  const w = new Walker(plan, flat),
    rig = createRig(plan, w, eyes),
    n = body.position.length / 3,
    p = new Vector3(),
    q = new Vector3(),
    o = new Vector3(),
    rings = Array.from({ length: 11 }, (): number[] => []);
  const segs = rig0.segments(rest),
    thick = plan.tail.thick / 2,
    step = 0.3;
  for (let v = 0; v < n; v++) {
    p.fromArray(body.position, v * 3);
    let best = 1e9,
      at = 0;
    rig0.ids.tail.forEach((b, k) => {
      const { a, b: e } = segs[b];
      q.subVectors(e, a);
      const t = Math.min(1, Math.max(0, o.subVectors(p, a).dot(q) / q.lengthSq())),
        d = o.addScaledVector(q, -t).length();
      if (d < best) {
        best = d;
        at = k + t;
      }
    });
    const k = Math.floor(at / step);
    if (best < thick * 1.6 && at > 0.02 && k < rings.length) rings[k].push(v);
  }
  w.want.speed = plan.top;
  for (let i = 0; i < 300; i++) w.update(1 / 60);
  let worst = 0,
    where = 0,
    legs = 0;
  const legBones = new Set(rig.ids.legs.flat());
  for (const v of rings[0].concat(rings[1]))
    for (let k = 0; k < 4; k++) if (legBones.has(body.bone[v * 4 + k])) legs = Math.max(legs, body.weight[v * 4 + k]);
  for (let shot = 0; shot < 40; shot++) {
    w.update(1 / 60);
    w.update(1 / 60);
    const now = rig.update(w).map((m, i) => m.clone().multiply(inv[i]));
    const mid = rings
      .filter((r) => r.length > 5)
      .map((r) => {
        const c = new Vector3();
        for (const v of r) {
          p.fromArray(body.position, v * 3);
          o.set(0, 0, 0);
          let s = 0;
          for (let k = 0; k < 4; k++) {
            const x = body.weight[v * 4 + k];
            if (!x) continue;
            s += x;
            o.addScaledVector(q.copy(p).applyMatrix4(now[body.bone[v * 4 + k]]), x);
          }
          c.addScaledVector(o, 1 / s);
        }
        return c.multiplyScalar(1 / r.length);
      });
    for (let k = 1; k < mid.length - 1; k++) {
      const off =
        p
          .addVectors(mid[k - 1], mid[k + 1])
          .multiplyScalar(0.5)
          .distanceTo(mid[k]) / thick;
      if (off > worst) {
        worst = off;
        where = k;
      }
    }
  }
  console.log(
    job,
    plan.name ?? '',
    'off the curve',
    worst.toFixed(2),
    'at ring',
    where,
    'share of the legs at the root',
    legs.toFixed(2),
  );
}
