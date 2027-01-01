import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { RideFilms, RideShot, RideWindow } from './view.ts';
const args = process.argv.slice(2),
  option = (k: string, d: string | number) => args.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d,
  names = args.filter((a) => !a.includes('=') && a !== 'sound'),
  out = 'shots/ride',
  w = +option('w', 960),
  h = +option('h', 540),
  q = +option('q', 1);
mkdirSync(out, { recursive: true });
const list = JSON.parse(String(readFileSync(new URL('shots.json', import.meta.url)))) as Record<string, RideShot>,
  wanted = Object.entries(list).filter(
    ([n]) =>
      names.some((a) => (a.endsWith('*') ? n.startsWith(a.slice(0, -1)) : n === a)) ||
      (!names.length && !n.startsWith('film')),
  );
const server = await createServer({
  configFile: false,
  root: process.cwd(),
  server: { port: 5397, hmr: false, watch: null },
  logLevel: 'error',
});
await server.listen();
const box = process.env.MERGESTORM_BOX === '1' && process.platform !== 'win32',
  browser = await chromium.launch({
    args: [
      ...(box ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : []),
      '--disable-dev-shm-usage',
      '--mute-audio',
    ],
  });
const groups = [
  wanted.filter(([, s]) => !s.storm && !s.pod),
  wanted.filter(([, s]) => s.storm),
  wanted.filter(([, s]) => s.pod),
].filter((g) => g.length);
let bad = 0;
const save = (name: string, p: string) => writeFileSync(`${out}/${name}.jpg`, Buffer.from(p.split(',')[1], 'base64'));
for (const group of groups) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', (m) => {
    if (['error', 'warning'].includes(m.type())) {
      console.log(m.type(), m.text().slice(0, 1500));
      if (m.type() === 'error') bad++;
    }
  });
  page.on('pageerror', (e) => {
    console.log('page error', e.message, e.stack?.slice(0, 700));
    bad++;
  });
  await page.goto(`http://localhost:5397/tools/ride/view.html?quality=${q}${group[0][1].storm ? '&storm' : ''}`);
  await Promise.race([
    page.waitForFunction(() => window.ready, null, { timeout: 240000 }),
    page.waitForEvent('pageerror', { timeout: 0 }).then((e) => {
      throw e;
    }),
  ]);
  console.log(await page.evaluate(() => window.ready));
  for (const [name, shot] of group) {
    const t = Date.now();
    if (name.startsWith('film')) {
      const r = await page.evaluate(([s, a, b]) => (window as unknown as RideFilms).film(s, a, b, s.fps), [
        shot,
        +option('fw', 384),
        +option('fh', 216),
      ] as const);
      r.pictures.forEach((p, i) => save(`${name}_${i}`, p));
      console.log(name, r.pictures.length, JSON.stringify(r.said));
      continue;
    }
    const { picture, ...say } = await page.evaluate(
      ([s, a, b]) => (window as typeof window & RideWindow).still(s, a, b),
      [shot, w, h] as const,
    );
    save(name, picture);
    console.log(name, JSON.stringify(say), `${((Date.now() - t) / 1000).toFixed(1)} s`);
  }
  if (args.includes('sound')) {
    console.log(
      'beside it',
      JSON.stringify(await page.evaluate(() => (window as typeof window & RideWindow).hear(false))),
    );
    console.log('inside', JSON.stringify(await page.evaluate(() => (window as typeof window & RideWindow).hear(true))));
  }
  if (group === groups[0])
    console.log('cost', JSON.stringify(await page.evaluate(() => (window as typeof window & RideWindow).cost())));
  await page.close();
}
await browser.close();
await server.close();
process.exit(bad ? 1 : 0);
