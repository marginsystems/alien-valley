import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { BenchWindow } from './page.ts';

const args = process.argv.slice(2),
  option = (k: string, d: string | number) => args.find((a) => a.startsWith(k + '='))?.slice(k.length + 1) ?? d,
  names = args.filter((a) => !a.includes('='));
const w = +option('w', 1280),
  h = +option('h', 720),
  out = option('out', 'shots') as string,
  lanes = +option('lanes', 2),
  time = args.includes('time=1');
mkdirSync(out, { recursive: true });
const server = await createServer({
  configFile: false,
  root: process.cwd(),
  server: { port: 5397, hmr: false, watch: null },
  logLevel: 'error',
});
await server.listen();
const box = process.env.MERGESTORM_BOX === '1',
  nvidia = process.platform === 'win32';
let bad = 0;
const { VIEWS } = await import('./views.ts'),
  list = Object.keys(VIEWS).filter((n) => !names.length || names.includes(n));
const browser = await chromium.launch({
  headless: !nvidia,
  channel: nvidia ? 'chrome' : undefined,
  args: [
    '--mute-audio',
    '--disable-dev-shm-usage',
    ...(box && !nvidia ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : []),
  ],
});
async function lane(mine: string[]) {
  if (!mine.length) return;
  const page = await browser.newPage({ viewport: { width: w, height: h } }),
    t0 = Date.now();
  page.on('console', (m) => {
    if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall|swiftshader/i.test(m.text())) {
      console.log(m.type(), m.text().slice(0, 2500));
      if (m.type() === 'error') bad++;
    }
  });
  page.on('pageerror', (e) => {
    console.log('page error', e.message, e.stack?.slice(0, 700));
    bad++;
  });
  await page.goto(`http://localhost:5397/tools/pod/index.html?quality=${option('q', 1)}&${option('ask', '')}`);
  await page.waitForFunction(() => window.ready, null, { timeout: 300000 });
  console.log(
    'ready',
    ((Date.now() - t0) / 1000).toFixed(1),
    's, made in ms',
    JSON.stringify(await page.evaluate(() => (window as BenchWindow).bench.made)),
  );
  if (time) {
    console.log(
      await page.evaluate(() => {
        const g = (window as BenchWindow).bench.renderer.getContext(),
          e = g.getExtension('WEBGL_debug_renderer_info');
        return e ? (g.getParameter(e.UNMASKED_RENDERER_WEBGL) as string) : '';
      }),
    );
    for (const n of mine) {
      const r = await page.evaluate(
        ([v, a, b]) => (window as BenchWindow).bench.time((window as BenchWindow).bench.VIEWS[v], a, b),
        [n, w, h] as const,
      );
      console.log(
        n,
        `valley ${r.none.toFixed(2)} ms, with pod ${r.pod.toFixed(2)}, with scanner ${r.both.toFixed(2)}, calls ${r.calls.join(' ')}`,
      );
    }
    return;
  }
  for (const n of mine) {
    const t = Date.now(),
      r = await page.evaluate(
        async ([v, a, b]) => {
          const i = await (window as BenchWindow).bench.shoot((window as BenchWindow).bench.VIEWS[v], a, b);
          return { ...i, picture: (window as BenchWindow).bench.renderer.domElement.toDataURL('image/jpeg', 0.92) };
        },
        [n, w, h] as const,
      );
    writeFileSync(`${out}/${n}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
    console.log(
      n,
      r.calls,
      'calls',
      (r.triangles / 1e6).toFixed(2),
      'M triangles',
      ((Date.now() - t) / 1000).toFixed(1),
      's',
    );
  }
}
const split = Array.from({ length: time ? 1 : Math.min(lanes, list.length) }, () => [] as string[]);
list.forEach((n, i) => split[i % split.length].push(n));
await Promise.all(split.map(lane));
await browser.close();
await server.close();
process.exit(bad ? 1 : 0);
