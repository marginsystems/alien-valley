import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { VIEWS } from './views.ts';

const [out = 'shots/wreck', names = Object.keys(VIEWS).join(','), quality = '1', width = '960', height = '600'] =
  process.argv.slice(2);
mkdirSync(out, { recursive: true });
const started = Date.now();
const server = await createServer({ server: { port: 5399 }, logLevel: 'warn' });
await server.listen();
const realCard = process.platform === 'win32';
const software = ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'];
const freeRunning = ['--disable-gpu-vsync', '--disable-frame-rate-limit'];
const browser = await chromium.launch({
  headless: !realCard,
  channel: realCard ? 'chrome' : undefined,
  args: ['--mute-audio', '--disable-dev-shm-usage', ...(realCard ? freeRunning : software)],
});
const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
page.on('console', (message) => {
  if (message.type() === 'error' || message.type() === 'warning') console.log('page:', message.text().slice(0, 1500));
});
page.on('pageerror', (error) => console.log('page error:', String(error).slice(0, 1500)));
await page.goto(`http://localhost:5399/tools/opening/wreck/page.html?mute&quality=${quality}`);
await page.waitForFunction('window.wreckLab || window.failed', null, { timeout: 300000 });
const failed = await page.evaluate(() => window.failed);
if (failed) console.log('failed:', failed);
else {
  console.log('loaded', Date.now() - started, 'ms');
  for (const name of names.split(',')) {
    const picture = await page.evaluate((shot) => window.wreckLab?.shoot(shot) ?? '', VIEWS[name]);
    writeFileSync(`${out}/${name}.jpg`, Buffer.from(picture.split(',')[1], 'base64'));
    if (realCard) {
      const time = await page.evaluate((shot) => window.wreckLab?.time(shot, 120), VIEWS[name]);
      console.log(name, 'milliseconds a frame', JSON.stringify(time));
    }
    console.log(
      name,
      Date.now() - started,
      'ms',
      JSON.stringify(await page.evaluate(() => window.wreckLab?.numbers())),
    );
  }
}
await browser.close();
await server.close();
process.exit(failed ? 1 : 0);
