import { grow } from '../../src/animal/genome.ts';
import { Walker } from '../../src/animal/walker.ts';
import { assemble } from '../../src/animal/assemble.ts';
import { layOut } from '../../src/skin/fit.ts';
for (const seed of [3, 3, 14, 25, 9]) {
  const plan = grow(seed),
    body = assemble(plan, new Walker(plan, { half: 1e4, height: () => 0 })),
    t = performance.now(),
    laid = layOut(plan, body),
    ms = Math.round(performance.now() - t),
    s = laid.scales,
    bytes = laid.buffers!.reduce((a, b) => a + b.byteLength, 0);
  console.log(
    `seed ${seed}: ${plan.skin.kind}, ${ms} ms, ${laid.vertices} vertices, ${s ? `${s.style.name}, ${s.many} scales (${s.small} fillers), ${s.cells} cells, ${s.lost} left out, ` : ''}${(bytes / 1e6).toFixed(1)} MB`,
  );
}
