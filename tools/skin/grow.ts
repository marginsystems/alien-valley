import { valley } from '../../src/game/valley.ts';
import { raise } from '../../src/animal/raise.ts';
import { Walker } from '../../src/animal/walker.ts';
import { assemble } from '../../src/animal/assemble.ts';
import type { Body } from '../../src/animal/types.ts';
let all = 0;
for (const s of valley(+(process.argv[2] ?? 1)).species) {
  let best = 1e9,
    only = 1e9,
    body!: Body;
  for (let i = 0; i < 3; i++) {
    let t = performance.now();
    body = raise({ seed: s.seed, wish: s.wish ?? { form: s.form } }).body;
    best = Math.min(best, performance.now() - t);
    t = performance.now();
    assemble(s.plan, new Walker(s.plan, { half: 1e4, height: () => 0 }));
    only = Math.min(only, performance.now() - t);
  }
  all += best;
  console.log(
    s.form.padEnd(8),
    s.plan.skin.kind.padEnd(7),
    best.toFixed(0).padStart(6),
    'ms,',
    only.toFixed(0),
    'ms of it flesh,',
    body.position.length / 3,
    'vertices,',
    body.index.length / 3,
    'triangles',
  );
}
console.log('all', all.toFixed(0), 'ms');
