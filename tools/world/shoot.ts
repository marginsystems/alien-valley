import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { ViewShots, WorldPage } from './view.ts';

const list = Object.assign(
  {},
  ...['shots.json', 'far.json'].map((f) => JSON.parse(String(readFileSync(new URL(f, import.meta.url)))) as ViewShots),
) as ViewShots;
const args = process.argv.slice(2),
  option = (k: string, d: number): number => +(args.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d);
const names = args.filter((a) => !a.includes('=') && !['depths', 'drive', 'spent'].includes(a));
const w = option('w', 960),
  h = option('h', 540);
mkdirSync('shots', { recursive: true });
const server = await createServer({
  configFile: false,
  root: process.cwd(),
  server: { port: 5399 },
  logLevel: 'error',
});
await server.listen();
const flags =
  process.env.MERGESTORM_BOX === '1' ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : [];
const browser = await chromium.launch({ args: [...flags, '--disable-dev-shm-usage', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
let bad = 0;
page.on('console', (m) => {
  if (m.type() === 'error' || m.type() === 'warning') {
    console.log(m.type(), m.text().slice(0, 1500));
    if (m.type() === 'error') bad++;
  }
});
page.on('pageerror', (e) => {
  console.log('page error', e.message);
  bad++;
});
await page.goto('http://localhost:5399/tools/world/view.html?quality=' + option('q', 2));
await page.waitForFunction(() => window.ready, null, { timeout: 180000 });
console.log(await page.evaluate(() => window.ready));
if (option('day', 0))
  console.log(`hour ${option('day', 0)}`, await page.evaluate((d) => (window as WorldPage).hour(d), option('day', 0)));
for (const [name, shot] of Object.entries(list)) {
  if (names.length && !names.some((n) => name.startsWith(n))) continue;
  if (option('reach', 0)) shot.radius = option('reach', 0);
  if (args.includes('depths')) {
    console.log(
      name,
      JSON.stringify(await page.evaluate(([s, a, b]) => (window as WorldPage).depths(s, a, b), [shot, w, h] as const)),
    );
    continue;
  }
  if (args.includes('drive')) {
    console.log(name, JSON.stringify(await page.evaluate((s) => (window as WorldPage).drive(s), shot)));
    continue;
  }
  const t = Date.now();
  const r = await page.evaluate(([s, a, b]) => (window as WorldPage).shoot(s, a, b), [shot, w, h] as const);
  writeFileSync(
    `shots/${name}${option('q', 2) < 2 ? `_q${option('q', 2)}` : ''}${option('day', 0) ? `_d${option('day', 0)}` : ''}.jpg`,
    Buffer.from(r.picture.split(',')[1], 'base64'),
  );
  console.log(
    name,
    `${r.calls} calls, ${(r.triangles / 1e6).toFixed(2)} M triangles, ${((Date.now() - t) / 1000).toFixed(1)} s${args.includes('spent') ? ` ${r.spent.map(([n, v]) => `${n} ${(v / 1e6).toFixed(2)}`).join(', ')}` : ''}`,
  );
}
await browser.close();
await server.close();
process.exit(bad ? 1 : 0);
