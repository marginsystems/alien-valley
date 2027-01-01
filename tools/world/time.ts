import { chromium } from 'playwright';
import { createServer } from 'vite';
import { readFileSync } from 'node:fs';
import type { ViewShots, WorldPage } from './view.ts';

const list = JSON.parse(String(readFileSync(new URL('shots.json', import.meta.url)))) as ViewShots,
  w = 1440,
  h = 900;
const server = await createServer({
  configFile: false,
  root: process.cwd(),
  server: { port: 5399 },
  logLevel: 'error',
});
await server.listen();
const nvidia = process.platform === 'win32';
const browser = await chromium.launch({
  headless: !nvidia,
  channel: nvidia ? 'chrome' : undefined,
  args: ['--mute-audio', '--disable-dev-shm-usage'],
});
list.print_bare = { ...list.print_giant, steps: [] };
list.toes_bare = { ...list.print_toes, steps: [] };
for (const quality of [1, 0, 2]) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', (m) => {
    if (m.type() === 'error') console.log(m.text().slice(0, 600));
  });
  await page.goto(`http://localhost:5399/tools/world/view.html?quality=${quality}`);
  await page.waitForFunction(() => window.ready, null, { timeout: 180000 });
  if (quality === 1)
    console.log(
      await page.evaluate(() => {
        const g = document.createElement('canvas').getContext('webgl2')!,
          e = g.getExtension('WEBGL_debug_renderer_info')!;
        return g.getParameter(e.UNMASKED_RENDERER_WEBGL) as string;
      }),
    );
  console.log(`quality ${quality}, ${w} x ${h},`, await page.evaluate(() => window.ready));
  for (const name of [
    'low_sun',
    'eye_side',
    'high_side',
    'contact',
    'print_giant',
    'print_bare',
    'print_toes',
    'toes_bare',
    'rock_near',
  ]) {
    const all = await page.evaluate(([o, w, h]) => (window as WorldPage).time(o, w, h), [list[name], w, h] as const);
    const parts: string[] = [];
    for (const p of ['ground', 'rocks', 'pebbles', 'sky', 'sun', 'update'])
      parts.push(
        `${p} ${(all.ms - (await page.evaluate(([o, w, h, p]) => (window as WorldPage).time(o, w, h, 90, [p]), [list[name], w, h, p] as const)).ms).toFixed(2)}`,
      );
    console.log(
      `  ${name.padEnd(10)} ${all.ms.toFixed(2)} ms, ${all.calls.toFixed(0)} calls, ${(all.triangles / 1e6).toFixed(2)} M triangles; saved without: ${parts.join(', ')}`,
    );
  }
  await page.close();
}
await browser.close();
await server.close();
