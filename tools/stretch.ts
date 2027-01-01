import { grow } from '../src/animal/genome.ts';
import { Walker } from '../src/animal/walker.ts';
import { assemble } from '../src/animal/assemble.ts';
import { createRig } from '../src/animal/rig.ts';
import { Vector3 } from 'three';
import type { Form, Socket } from '../src/animal/types.ts';
type Stretch = [grown: number, share: string, at: string];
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
    plan = grow(+seed, form ? { form: form as Form } : {}),
    body = assemble(plan, new Walker(plan, flat)),
    eyes = body.eyes.map(V3);
  const rest = new Walker(plan, flat),
    rig0 = createRig(plan, rest, eyes),
    inv = rig0.update(rest).map((m) => m.clone().invert());
  const w = new Walker(plan, flat),
    rig = createRig(plan, w, eyes);
  w.want.speed = plan.top;
  w.want.turn = 0.5;
  for (let i = 0; i < 300; i++) w.update(1 / 60);
  const n = body.position.length / 3,
    out = new Float32Array(n * 3),
    p = new Vector3(),
    q = new Vector3(),
    o = new Vector3(),
    worst: Record<string, number | Stretch> = {},
    seen: Record<string, number> = {};
  for (let shot = 0; shot < 6; shot++) {
    for (let i = 0; i < 7; i++) w.update(1 / 60);
    const now = rig.update(w).map((m, i) => m.clone().multiply(inv[i]));
    for (let v = 0; v < n; v++) {
      p.fromArray(body.position, v * 3);
      o.set(0, 0, 0);
      let s = 0;
      for (let k = 0; k < 4; k++) {
        const x = body.weight[v * 4 + k];
        if (!x) continue;
        s += x;
        o.addScaledVector(q.copy(p).applyMatrix4(now[body.bone[v * 4 + k]]), x);
      }
      if (Math.abs(s - 1) > 0.01) worst.sum = Math.max((worst.sum as number) ?? 0, Math.abs(s - 1));
      o.toArray(out, v * 3);
    }
    const ix = body.index;
    for (let t = 0; t < ix.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = ix[t + e] * 3,
          b = ix[t + ((e + 1) % 3)] * 3,
          L0 = Math.hypot(
            body.position[a] - body.position[b],
            body.position[a + 1] - body.position[b + 1],
            body.position[a + 2] - body.position[b + 2],
          ),
          L = Math.hypot(out[a] - out[b], out[a + 1] - out[b + 1], out[a + 2] - out[b + 2]),
          grow = (L - L0) / plan.height;
        if (grow > 0.012) {
          const bone = rig.bones[body.bone[(a / 3) * 4]].name.replace(/[0-9]+$/, ''),
            key = bone;
          seen[key] = (seen[key] ?? 0) + 1;
          if (grow > ((worst[key] as Stretch)?.[0] ?? 0))
            worst[key] = [
              +grow.toFixed(3),
              (L / L0).toFixed(1),
              [...body.position.slice(a, a + 3)].map((x) => +(x / plan.height).toFixed(2)).join(','),
            ];
        }
      }
  }
  console.log(job, plan.name ?? '', 'H', plan.height.toFixed(2), JSON.stringify(worst), JSON.stringify(seen));
}
