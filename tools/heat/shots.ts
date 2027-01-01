import type { AddressInfo } from 'node:net';
import { chromium, type Browser } from 'playwright';
import { createServer, type ViteDevServer } from 'vite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Form } from '../../src/animal/types.ts';
import type { HeatShot, HeatWindow } from './view.ts';

const args = process.argv.slice(2),
  option = (k: string, d?: number) => args.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d,
  names = args.filter((a) => !a.includes('=')),
  list = JSON.parse(String(readFileSync(new URL('shots.json', import.meta.url)))) as Record<string, HeatShot>;
const w = +option('w', 960)!,
  h = +option('h', 540)!,
  q = +option('q', 1)!,
  out = 'shots/heat';
mkdirSync(out, { recursive: true });
let bad = 0,
  server: ViteDevServer | undefined,
  browser: Browser | undefined;
try {
  server = await createServer({ configFile: false, root: process.cwd(), server: { port: 5397 }, logLevel: 'error' });
  await server.listen();
  browser = await chromium.launch({
    args: [
      ...(process.env.MERGESTORM_BOX === '1' ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : []),
      '--disable-dev-shm-usage',
      '--mute-audio',
    ],
  });
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') {
      if (bad < 12) console.log(m.type(), m.text().slice(0, 1500));
      if (m.type() === 'error') bad++;
    }
  });
  page.on('pageerror', (e) => {
    console.log('page error', e.message, e.stack?.slice(0, 700));
    bad++;
  });
  await page.goto(
    `http://localhost:${(server.httpServer!.address() as AddressInfo).port}/tools/heat/view.html?quality=${q}`,
  );
  await Promise.race([
    page.waitForFunction(() => window.ready, null, { timeout: 300000 }),
    page.waitForEvent('pageerror', { timeout: 0 }).then((e) => {
      throw e;
    }),
  ]);
  console.log(await page.evaluate(() => window.ready));
  if (option('plans')) {
    const [form, a, b, high] = (option('plans') as string).split(',');
    for (const p of await page.evaluate(([f, x, y, z]) => (window as typeof window & HeatWindow).plans(f, x, y, z), [
      form as Form,
      +a,
      +b,
      +high || undefined,
    ] as const))
      console.log(p.join(' '));
  }
  if (option('time'))
    console.log(
      option('time'),
      JSON.stringify(
        await page.evaluate(([s, a, b]) => (window as typeof window & HeatWindow).time(s, a, b), [
          list[option('time')!],
          w,
          h,
        ] as const),
      ),
    );
  for (const [name, o] of Object.entries(list)) {
    if (option('plans') || option('time') ? !names.length : false) break;
    if (names.length && !names.some((n) => name.startsWith(n))) continue;
    const t = Date.now(),
      r = await page
        .evaluate(([s, a, b]) => (window as typeof window & HeatWindow).still(s, a, b), [
          o,
          o.w ?? w,
          o.h ?? h,
        ] as const)
        .catch((e: unknown) => {
          console.log(name, 'failed', (e as Error).message.slice(0, 400));
          bad++;
          return null;
        });
    if (!r) continue;
    r.pictures.forEach((p, i) =>
      writeFileSync(
        `${out}/${name}${r.pictures.length > 2 || o.mode === 'page' ? '_' + String(i).padStart(2, '0') : o.mode === 'both' && i ? '_heat' : ''}.jpg`,
        Buffer.from(p.split(',')[1], 'base64'),
      ),
    );
    console.log(name, JSON.stringify(r.at), 'copies', r.copies, `${((Date.now() - t) / 1000).toFixed(1)} s`);
  }
} finally {
  await browser?.close();
  await server?.close();
}
process.exit(bad ? 1 : 0);
