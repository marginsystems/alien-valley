import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
const [address, out = 'shots/live', width = 1440, height = 900, phone = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const box = process.env.MERGESTORM_BOX === '1',
  nvidia = process.platform === 'win32';
const browser = await chromium.launch({
  headless: !nvidia,
  channel: nvidia ? 'chrome' : undefined,
  args: [
    '--mute-audio',
    '--disable-dev-shm-usage',
    ...(box && !nvidia ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : []),
  ],
});
const page = await browser.newPage({
    viewport: { width: +width, height: +height },
    ...(phone ? { hasTouch: true, isMobile: true } : {}),
  }),
  errors: string[] = [],
  failed: string[] = [],
  t0 = Date.now(),
  at = () => ((Date.now() - t0) / 1000).toFixed(1);
page.on('console', (m) => {
  if (m.type() === 'error') {
    errors.push(m.text());
    console.log(at(), 'page:', m.text().slice(0, 300));
  }
});
page.on('pageerror', (e) => {
  errors.push(String(e));
  console.log(at(), 'page error:', String(e).slice(0, 400));
});
page.on('response', (r) => {
  if (r.status() >= 400) {
    failed.push(r.status() + ' ' + r.url().slice(0, 140));
    console.log(at(), r.status(), r.url().slice(0, 140));
  }
});
page.on('worker', (w) => console.log(at(), 'worker', w.url().slice(0, 60)));
const shot = (n: string) =>
    page
      .screenshot({ path: `${out}/${n}.jpg`, type: 'jpeg', quality: 85, timeout: 120000 })
      .catch((e: unknown) => console.log('no picture', n, String(e).slice(0, 120))),
  wait = (s: number) => page.waitForTimeout(s * 1000);
await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 60000 });
await wait(3);
await shot('0-page');
const find = async () => {
  for (const f of page.frames()) if (await f.evaluate(() => Array.isArray(window.marks)).catch(() => false)) return f;
};
let frame = await find();
if (!frame && (await page.locator('#play').count())) {
  console.log(at(), 'press Play on this page');
  await page.click('#play', { timeout: 20000 }).catch((e: unknown) => console.log('no Play', String(e).slice(0, 160)));
}
for (let i = 0; !frame && i < 60; i++) {
  await wait(1);
  frame = await find();
}
if (!frame) {
  console.log('the game never started');
  await shot('x');
  await browser.close();
  process.exit(1);
}
console.log(at(), 'game frame', frame.url().slice(0, 90));
let last = '',
  ready = false;
for (let i = 0; i < 150; i++) {
  const m = await frame
    .evaluate(() => ({
      marks: marks.join(', '),
      text: document.body.innerText.trim().replace(/\s+/g, ' ').slice(0, 120),
      ready: !!window.ready,
      box: innerWidth + 'x' + innerHeight,
    }))
    .catch((e: unknown): { marks: string; ready?: undefined; box?: undefined } => ({ marks: String(e).slice(0, 80) }));
  if (m.marks !== last) {
    console.log(at(), m.box, m.marks);
    last = m.marks;
  }
  if (m.ready) {
    ready = true;
    break;
  }
  await wait(1);
}
if (!ready) {
  console.log('the game never got ready');
  await shot('x');
  await browser.close();
  process.exit(1);
}
await wait(2);
await shot('1-title');
await frame.click('#go', { timeout: 60000 });
await wait(9);
await shot('2-start');
const state = () =>
  frame
    .evaluate(() => {
      const g = game();
      return {
        state: g.state,
        time: +g.time.toFixed(1),
        at: [g.player.pos.x, g.player.pos.z].map((v) => +v.toFixed(1)),
        sound: g.sounds?.c?.state,
      };
    })
    .catch((e: unknown) => String(e).slice(0, 200));
console.log(at(), 'after the click', JSON.stringify(await state()));
await page.keyboard.down('w');
await wait(8);
await page.keyboard.up('w');
console.log(at(), 'after walking', JSON.stringify(await state()));
await shot('3-walk');
await page.keyboard.press('Tab');
await wait(3);
await shot('4-guide');
console.log('errors', errors.length, 'failed files', failed.length);
await browser.close();
process.exitCode = errors.length + failed.length ? 1 : 0;
