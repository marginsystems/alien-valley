import { mkdirSync } from 'node:fs';
import { open } from '../film/browser.ts';
const [out = 'shots/speed', width = 1920, height = 1080, secs = 60, query = ''] = process.argv.slice(2),
  t0 = Date.now();
mkdirSync(out, { recursive: true });
const { page, errors, close } = await open('?bot' + query, { width: +width, height: +height });
console.log(
  'ready after',
  Date.now() - t0,
  'ms',
  await page.evaluate(() => {
    const g = parts.renderer.getContext(),
      e = g.getExtension('WEBGL_debug_renderer_info');
    return e ? (g.getParameter(e.UNMASKED_RENDERER_WEBGL) as string) : '';
  }),
);
await page.evaluate(() => {
  window.times = [];
  let last = performance.now();
  const f = (t: number) => {
    times.push(t - last);
    last = t;
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
console.log('loading:', await page.evaluate(() => marks.join(', ')));
await page.evaluate(() => {
  window.slow = [];
  const g = game(),
    { renderer, world, storm, pod, tool, hud } = parts,
    deep: number[] = [],
    watch = <O, K extends keyof O>(o: O, name: K, label: string) => {
      const f = o[name];
      if (typeof f !== 'function') return;
      o[name] = function (this: O, ...a: unknown[]) {
        const t = performance.now();
        deep.push(0);
        const r = f.apply(this, a) as unknown,
          all = performance.now() - t,
          own = all - deep.pop()!;
        if (deep.length) deep[deep.length - 1] += all;
        if (own > 15) slow.push(`${g.time.toFixed(1)}s ${label} ${own.toFixed(0)}`);
        return r;
      } as O[K];
    };
  for (const n of [
    'born',
    'find',
    'board',
    'cry',
    'hear',
    'populate',
    'empty',
    'keep',
    'meet',
    'show',
    'draw',
    'advance',
    'weather',
    'pass',
    'rush',
  ] as const)
    watch(g, n, 'game.' + n);
  const direct = renderer.renderBufferDirect;
  renderer.renderBufferDirect = function (cam, sc, geo, mat, obj, grp) {
    const t = performance.now();
    direct.call(this, cam, sc, geo, mat, obj, grp);
    const d = performance.now() - t;
    if (d > 12)
      slow.push(
        `${g.time.toFixed(1)}s   draws ${obj.name || obj.type} / ${mat.name || mat.type} ${d.toFixed(0)} ms, ${((geo.index?.count as number) / 3) | 0} triangles, cam ${cam.type}`,
      );
  };
  for (const n of ['render', 'compile'] as const) watch(renderer, n, 'renderer.' + n);
  for (const n of ['update', 'clear'] as const) watch(world, n, 'world.' + n);
  for (const n of ['update', 'start'] as const) watch(storm, n, 'storm.' + n);
  watch(pod, 'update', 'pod');
  watch(tool, 'update', 'tool');
  watch(hud, 'card', 'hud.card');
  watch(world.weather, 'fill', 'weather.fill');
  watch(world.weather, 'still', 'weather.still');
});
await page.click('#go');
let n = 0;
for (let t = 0; t < +secs; t += 5) {
  await new Promise((r) => setTimeout(r, 5000));
  await page.screenshot({ path: `${out}/${String(++n * 5).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 85 });
  console.log(
    await page.evaluate(() => {
      const s = times.splice(0).sort((a, b) => a - b),
        q = (k: number) => s[Math.floor(s.length * k)]?.toFixed(1),
        i = parts.renderer.info.render,
        g = game();
      return `${g.time.toFixed(0)}s ${s.length} frames, half ${q(0.5)} ms, 95 % ${q(0.95)}, 99 % ${q(0.99)}, worst ${s.at(-1)?.toFixed(0)} | calls ${i.calls} triangles ${(i.triangles / 1e6).toFixed(2)} M | found ${g.found.size} storm ${g.storm.phase} ratio ${parts.renderer.getPixelRatio().toFixed(2)}`;
    }),
  );
}
console.log('slow:\n' + (await page.evaluate(() => slow.join('\n'))));
console.log('errors', errors.length);
await close();
process.exit(0);
