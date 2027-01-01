import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { StormPage, StormShots } from './view.ts';

const list = JSON.parse(String(readFileSync(new URL('shots.json', import.meta.url)))) as StormShots,
  w = 1920,
  h = 1080;
const names = process.argv.slice(2).filter((a) => !a.includes('=') && !['jumps', 'walk', 'creep', 'hours'].includes(a)),
  qualities = (process.argv.find((a) => a.startsWith('q='))?.slice(2) ?? '1').split(',');
const server = await createServer({
  configFile: false,
  root: process.cwd(),
  server: { port: 5397 },
  logLevel: 'error',
});
await server.listen();
const nvidia = process.platform === 'win32';
const browser = await chromium.launch({
  headless: !nvidia,
  channel: nvidia ? 'chrome' : undefined,
  args: ['--mute-audio', '--disable-dev-shm-usage'],
});
mkdirSync('shots/time', { recursive: true });
for (const q of qualities) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') console.log(m.text().slice(0, 900));
  });
  page.on('pageerror', (e) => console.log('page error', e.message));
  await page.goto(`http://localhost:5397/tools/storm/view.html?quality=${q}`);
  await page.waitForFunction(() => window.ready, null, { timeout: 240000 });
  console.log(
    await page.evaluate(() => {
      const g = document.createElement('canvas').getContext('webgl2')!,
        e = g.getExtension('WEBGL_debug_renderer_info')!;
      return g.getParameter(e.UNMASKED_RENDERER_WEBGL) as string;
    }),
  );
  console.log(`quality ${q}, ${w} x ${h},`, await page.evaluate(() => window.ready));
  for (const name of names[0] === 'none'
    ? []
    : names.length
      ? names
      : [
          'g_28',
          'g_42',
          'g_52',
          'w_57',
          'w_65',
          'w_69',
          'w_flash',
          'in_80',
          'out_107',
          'sun_45',
          'feet_sun',
          'feet_side',
        ]) {
    const r = await page.evaluate(([o, w, h]) => (window as StormPage).time(o, w, h), [list[name], w, h] as const);
    console.log(
      `  ${name.padEnd(8)} ${r.all.toFixed(2)} ms with the storm, ${r.calm.toFixed(2)} ms the same view in calm air`,
      r.parts ? JSON.stringify(r.parts) : '',
    );
    const still = await page.evaluate(([o, w, h]) => (window as StormPage).still(o, w, h).then((r) => r.picture), [
      list[name],
      w,
      h,
    ] as const);
    writeFileSync(`shots/time/${name}_q${q}.jpg`, Buffer.from(still.split(',')[1], 'base64'));
  }
  if (process.argv.includes('walk'))
    for (const name of ['feet_sun', 'feet_shade', 'feet_side'])
      console.log(
        `  walking, ${name}`,
        JSON.stringify(
          await page.evaluate(([o, w]) => (window as StormPage).walk({ ...o, giant: null }, w, (w * 9) / 16), [
            list[name],
            +(process.argv.find((a) => a.startsWith('at='))?.slice(3) ?? 1280),
          ] as const),
        ),
      );
  if (process.argv.includes('creep'))
    for (const name of ['feet_sun', 'feet_shade', 'feet_side'])
      console.log(
        `  half a millimetre a picture, ${name}`,
        JSON.stringify(
          await page.evaluate(
            ([o]) => (window as StormPage).walk({ ...o, giant: null }, 1280, 720, 0.1, 0.0005),
            [list[name]],
          ),
        ),
      );
  if (process.argv.includes('hours'))
    for (const name of ['m1_66', 'm2_94', 'mw_70'])
      console.log(
        `  the hour changes, ${name}`,
        JSON.stringify(
          await page.evaluate(([o, w, h]) => (window as StormPage).jumps(o, w, h), [list[name], 1280, 720] as const),
        ),
      );
  if (process.argv.includes('jumps'))
    for (const name of ['g_42', 'w_65'])
      for (const calm of [0, 37, 81])
        console.log(
          `  steps from picture to picture, ${name}, ${calm} s later`,
          JSON.stringify(
            await page.evaluate(([o, c]) => (window as StormPage).jumps(o, 640, 360, 60, null, c), [
              list[name],
              calm,
            ] as const),
          ),
        );
  await page.close();
}
await browser.close();
await server.close();
