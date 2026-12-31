// Pictures of the valley into shots/. On a Mergestorm machine:
//   mergestorm run --fetch 'shots/**' -- "PLAYWRIGHT_BROWSERS_PATH=/tmp/pw npx playwright install --with-deps chromium && PLAYWRIGHT_BROWSERS_PATH=/tmp/pw node tools/world/shoot.mjs [names]"
// Names pick shots from tools/world/shots.json and far.json (f_); w=1920 h=1080 set the size, q=0..2 the quality, day=0..2 the hour.
// With `depths` it takes no pictures and compares what is drawn with ground.height instead, in millimetres.
// reach=24 is what the game asks for: metres around the focus in which things cast live shadows.
// With `spent` it says which things cost the most triangles.
// With `drive` it measures what the page itself does per picture at 14 m/s, in milliseconds.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const list = Object.assign({}, ...['shots.json', 'far.json'].map(f => JSON.parse(readFileSync(new URL(f, import.meta.url)))));
const args = process.argv.slice(2), option = (k, d) => +(args.find(a => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d);
const names = args.filter(a => !a.includes('=') && !['depths', 'drive', 'spent'].includes(a));
const w = option('w', 960), h = option('h', 540);
mkdirSync('shots', { recursive: true });
const server = await createServer({ configFile: false, root: process.cwd(), server: { port: 5399 }, logLevel: 'error' });
await server.listen();
const flags = process.env.MERGESTORM_BOX === '1' ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : [];
const browser = await chromium.launch({ args: [...flags, '--disable-dev-shm-usage', '--mute-audio'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
let bad = 0;
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { console.log(m.type(), m.text().slice(0, 1500)); if (m.type() === 'error') bad++; } });
page.on('pageerror', e => { console.log('page error', e.message); bad++; });
await page.goto('http://localhost:5399/tools/world/view.html?quality=' + option('q', 2));
await page.waitForFunction(() => window.ready, null, { timeout: 180000 });
console.log(await page.evaluate(() => window.ready));
if (option('day', 0)) console.log(`hour ${option('day', 0)}`, await page.evaluate(d => window.hour(d), option('day', 0)));
for (const [name, shot] of Object.entries(list)) {
  if (names.length && !names.some(n => name.startsWith(n))) continue;
  if (option('reach', 0)) shot.radius = option('reach', 0);
  if (args.includes('depths')) { console.log(name, JSON.stringify(await page.evaluate(([s, a, b]) => window.depths(s, a, b), [shot, w, h]))); continue; }
  if (args.includes('drive')) { console.log(name, JSON.stringify(await page.evaluate(s => window.drive(s), shot))); continue; }
  const t = Date.now();
  const r = await page.evaluate(([s, a, b]) => window.shoot(s, a, b), [shot, w, h]);
  writeFileSync(`shots/${name}${option('q', 2) < 2 ? `_q${option('q', 2)}` : ''}${option('day', 0) ? `_d${option('day', 0)}` : ''}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
  console.log(name, `${r.calls} calls, ${(r.triangles / 1e6).toFixed(2)} M triangles, ${((Date.now() - t) / 1000).toFixed(1)} s${args.includes('spent') ? ` ${r.spent.map(([n, v]) => `${n} ${(v / 1e6).toFixed(2)}`).join(', ')}` : ''}`);
}
await browser.close(); await server.close();
process.exit(bad ? 1 : 0);
