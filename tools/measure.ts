import { Vector3 } from 'three';
import { grow, formNames } from '../src/animal/genome.ts';
import { Walker } from '../src/animal/walker.ts';
import { rough } from '../src/animal/rough.ts';
import { readFileSync } from 'node:fs';
import { openGround, type GroundInfo } from '../src/world/ground.ts';
import { clear } from '../src/animal/pilot.ts';
import type { Form } from '../src/animal/types.ts';
import type { Ground } from '../src/world/types.ts';

interface Marks {
  slide: number;
  give: number;
  sunk: number;
  float: number;
  knee: number;
  snap: number;
  belly: number;
  cross: number;
  back: number;
  early: number;
  steps: number;
  bounce: number;
  at?: string;
  low?: string;
}
interface Was {
  stands: boolean;
  since: number;
  foot: Vector3;
  thigh: Vector3;
  shin: Vector3;
  meta: Vector3;
}
const [first = 1, count = 4, only] = process.argv.slice(2),
  real = process.env.GROUND === 'valley';
const file = (real && readFileSync('public/world/top.bin')) as Buffer<ArrayBuffer>,
  valley = (real &&
    openGround({
      top: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength),
      info: JSON.parse(readFileSync('public/world/top.json', 'utf8')) as GroundInfo,
    })) as Ground;
const row: string[] = [],
  bad: string[] = [];
for (const form of only ? [only as Form] : formNames)
  for (let i = 0; i < +count; i++) {
    const seed = +first + i,
      plan = grow(seed, { form }),
      ground = valley || rough(Math.min(1, plan.height * 0.9 + 0.15)),
      w = new Walker(plan, ground, real ? valley.starts[seed % valley.starts.length] : { x: seed * 31, z: 7 }),
      H = plan.height;
    const m: Marks = {
      slide: 0,
      give: 0,
      sunk: 0,
      float: 0,
      knee: 0,
      snap: 0,
      belly: 9,
      cross: 0,
      back: 0,
      early: 0,
      steps: 0,
      bounce: 0,
    };
    const dt = 1 / 60,
      was = w.legs.map((): Was | null => null),
      T = w.T,
      angle = new Vector3(),
      v1 = new Vector3(),
      v2 = new Vector3();
    const acts = [
      [1, 0, 0],
      [5, plan.walk, 0],
      [3, plan.walk, 0.9],
      [4, plan.trot, 0],
      [5, plan.top, 0],
      [3, plan.top * 0.8, -0.8],
      [3, 0, 0],
      [3, 0, 1],
    ];
    let lo = 1e9,
      hi = -1e9;
    for (const [span, speed, turn] of acts) {
      w.want.speed = speed;
      w.want.turn = turn;
      for (let t = 0; t < span * Math.sqrt(T / 0.32); t += dt) {
        if (real) w.want.turn = clear(w, ground, turn);
        w.update(dt);
        m.steps += w.events.length;
        w.events.length = 0;
        w.legs.forEach((l, k) => {
          const under = ground.height(l.foot.x, l.foot.z),
            o = was[k];
          for (const p of [l.hip, l.knee, l.ankle, l.ball, l.tip])
            if (!Number.isFinite(p.x + p.y + p.z)) throw Error(`${form} ${seed}: not a number`);
          m.sunk = Math.max(m.sunk, (under - l.foot.y) / H);
          if (l.stands) m.float = Math.max(m.float, (l.foot.y - under) / H);
          m.give = Math.max(m.give, Math.abs(l.give) / H);
          if (o) {
            if (o.stands && l.stands && o.since < l.since) m.slide = Math.max(m.slide, o.foot.distanceTo(l.foot) / H);
            const swing = v1.subVectors(l.knee, l.hip).normalize().angleTo(o.thigh),
              shin = v2.subVectors(l.ankle, l.knee).normalize().angleTo(o.shin),
              fall = v2.subVectors(l.ball, l.ankle).normalize().angleTo(o.meta);
            const rate = (Math.max(swing, shin, fall) / dt) * T;
            if (rate > m.snap) {
              m.snap = rate;
              m.at = `${speed.toFixed(1)}/${turn} ${l.pair}${l.side} u${l.u.toFixed(2)} ${[swing, shin, fall].map((a) => ((a / dt) * T).toFixed(1))}`;
            }
          }
          was[k] = {
            stands: l.stands,
            since: l.since,
            foot: l.foot.clone(),
            thigh: v1.subVectors(l.knee, l.hip).normalize().clone(),
            shin: v2.subVectors(l.ankle, l.knee).normalize().clone(),
            meta: angle.subVectors(l.ball, l.ankle).normalize().clone(),
          };
          if (plan.stance === 'upright') m.knee = Math.max(m.knee, (l.knee.y - l.g.p.y - plan.depth * 0.15) / H);
        });
        for (let a = 0; a < w.legs.length; a++)
          for (let b = a + 2; b < w.legs.length; b++)
            if (w.legs[a].side === w.legs[b].side)
              m.cross = Math.max(m.cross, 1 - w.legs[a].foot.distanceTo(w.legs[b].foot) / (H * 0.12));
        for (const s of w.spine) {
          const free = (s.p.y - plan.depth * 0.6 - ground.height(s.p.x, s.p.z)) / H;
          if (free < m.belly) {
            m.belly = free;
            m.low = `${s.p.x.toFixed(1)},${s.p.z.toFixed(1)} stone ${real ? (ground as Ground).stone(s.p.x, s.p.z).toFixed(2) : 0}`;
          }
        }
        if (speed === plan.top && !turn)
          for (const g of w.girdles) {
            lo = Math.min(lo, g.y - g.base);
            hi = Math.max(hi, g.y - g.base);
          }
      }
    }
    m.bounce = (hi - lo) / H;
    const f = (v: number, n = 1) => (v * 100).toFixed(n).padStart(5);
    row.push(
      `${form.padEnd(8)} ${String(seed).padStart(3)} H ${H.toFixed(2)} | slide ${f(m.slide, 2)} give ${f(m.give)} sunk ${f(m.sunk)} float ${f(m.float)} knee ${f(m.knee)} belly ${f(m.belly)} (${m.low}) cross ${f(m.cross, 0)} bounce ${f(m.bounce)} | snap ${m.snap.toFixed(1).padStart(5)} at ${m.at}`,
    );
    for (const [k, max] of [
      ['slide', 0.001],
      ['give', 0.12],
      ['sunk', 0.03],
      ['float', 0.02],
      ['snap', 9],
    ] as ['slide' | 'give' | 'sunk' | 'float' | 'snap', number][])
      if (m[k] > max) bad.push(`${form} ${seed} ${k} ${m[k].toFixed(3)}`);
  }
console.log(row.join('\n'));
console.log(bad.length ? 'OUT OF RANGE\n' + bad.join('\n') : 'all in range');
