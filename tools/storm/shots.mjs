// Stills of the storm at chosen seconds, into shots/storm/. On a Mergestorm machine:
//   sh tools/storm/shots.sh [names] [w=1280] [h=720] [q=1]
// Names pick shots from tools/storm/shots.json; list=file.json takes another list; lanes=2 draws two at a time.
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const args = process.argv.slice(2), option = (k, d) => args.find(a => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d;
const list = JSON.parse(readFileSync(option('list', new URL('shots.json', import.meta.url)))), names = args.filter(a => !a.includes('=') && a !== 'seams');
const w = +option('w', 1280), h = +option('h', 720), q = +option('q', 1), lanes = +option('lanes', 2), out = option('out', 'shots/storm');
mkdirSync(out, { recursive: true });
const server = await createServer({ configFile: false, root: process.cwd(), server: { port: 5398 }, logLevel: 'error' });
await server.listen();
const box = process.env.MERGESTORM_BOX === '1' && process.platform !== 'win32', nvidia = process.platform === 'win32';
const browser = await chromium.launch({ headless: !nvidia, channel: nvidia ? 'chrome' : undefined, args: [...(box ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : []), '--disable-dev-shm-usage', '--mute-audio'] });
const wanted = Object.entries(list).filter(([n]) => !names.length || names.some(a => n.startsWith(a)));
let bad = 0;
const groups = new Map();
for (const [n, s] of wanted) { const k = JSON.stringify([s.storm, s.at, s.shelter]); groups.set(k, [...(groups.get(k) ?? []), [n, s]]); }
const queue = [...groups.values()];
await Promise.all(Array.from({ length: Math.min(lanes, queue.length) }, async (_, lane) => {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') { console.log(m.type(), m.text().slice(0, 1800)); if (m.type() === 'error') bad++; } });
  page.on('pageerror', e => { console.log('page error', e.message, e.stack?.slice(0, 600)); bad++; });
  await page.goto(`http://localhost:5398/tools/storm/view.html?quality=${q}`);
  await page.waitForFunction(() => window.ready, null, { timeout: 240000 });
  console.log(await page.evaluate(() => window.ready));
  if (args.includes('seams') && !lane) console.log('seams (largest step, pixels over 2):', JSON.stringify(await page.evaluate(([s, a, b]) => window.seams(s, a, b), [list.wall_40, 640, 360])));
  for (let group; (group = queue.shift());) for (const [name, shot] of group) {
    const t = Date.now(), r = await page.evaluate(([s, a, b]) => window.still(s, a, b), [shot, w, h]);
    writeFileSync(`${out}/${name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
    console.log(name, r.phase, `eta ${r.eta} at ${r.at} wind ${r.wind} sun ${r.sun} sky ${r.sky}`, `${((Date.now() - t) / 1000).toFixed(1)} s`);
  }
  await page.close();
}));
await browser.close(); await server.close();
process.exit(bad ? 1 : 0);
