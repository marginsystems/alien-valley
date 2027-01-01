import { writeFileSync } from 'node:fs';
import { grow } from '../../src/animal/genome.ts';
import { Walker } from '../../src/animal/walker.ts';
import { rough, flat } from '../../src/animal/rough.ts';
import type { Form, Gaze } from '../../src/animal/types.ts';

interface Pose {
  at: number[];
  yaw: number;
  line: number[][];
  spine: number[][];
  neck: number[][];
  head: number[][];
  tail: number[][];
  legs: { side: number; pair: number; stands: boolean; pts: number[][] }[];
}

const [seed, form, pace = 'walk', turn = 0, bumps = 1, out = 'sticks.json', from = 4, frames = 12, gap = 0.1] =
  process.argv.slice(2);
const plan = grow(+seed, form && form !== '-' ? { form: form as Form } : {}),
  ground = +bumps ? rough(+bumps) : flat,
  w = new Walker(plan, ground);
w.want.speed = pace === 'still' ? 0 : plan[pace as 'walk' | 'trot' | 'top'];
w.want.turn = +turn;
for (let t = 0; t < +from; t += 1 / 60) w.update(1 / 60);
const p = (v: Gaze) => [v.x, v.y, v.z],
  list: Pose[] = [],
  k = +gap * Math.sqrt(plan.leg / 1);
for (let i = 0; i < +frames; i++) {
  for (let t = 0; t < k; t += 1 / 60) w.update(1 / 60);
  const line: number[][] = [];
  for (let s = -3; s <= 3; s += 0.05) {
    const z = w.z + Math.cos(w.yaw) * s * plan.height,
      x = w.x + Math.sin(w.yaw) * s * plan.height;
    line.push([x, ground.height(x, z), z]);
  }
  list.push({
    at: [w.x, w.girdles[0].base, w.z],
    yaw: w.yaw,
    line,
    spine: w.spine.map((s) => p(s.p)),
    neck: w.neck.map(p),
    head: [p(w.head.base), p(w.head.base.clone().addScaledVector(w.head.dir, plan.head.length))],
    tail: w.tail.map((s) => p(s.p)),
    legs: w.legs.map((l) => ({
      side: l.side,
      pair: l.pair,
      stands: l.stands,
      pts: [l.hip, l.knee, l.ankle, l.ball, l.tip].map(p),
    })),
  });
}
writeFileSync(
  out,
  JSON.stringify({
    plan: { name: plan.name, form: plan.form, H: plan.height, v: w.v, duty: w.duty, rate: w.rate, froude: w.froude },
    list,
  }),
);
console.log(
  plan.name,
  plan.form,
  'v',
  w.v.toFixed(2),
  'duty',
  w.duty.toFixed(2),
  'rate',
  w.rate.toFixed(2),
  'Fr',
  w.froude.toFixed(2),
);
