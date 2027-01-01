import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import type { Creep, Crept, WorldPage } from './view.ts';

const option = (k: string, d: number): number =>
    +(process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d),
  q = option('q', 1),
  w = option('w', 960),
  h = option('h', 540);
const server = await createServer({
  configFile: false,
  root: process.cwd(),
  server: { port: 5398, hmr: false },
  logLevel: 'error',
});
await server.listen();
const flags =
  process.env.MERGESTORM_BOX === '1' ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : [];
const nvidia = process.platform === 'win32';
const browser = await chromium.launch({
  headless: !nvidia,
  channel: nvidia ? 'chrome' : undefined,
  args: [...flags, '--disable-dev-shm-usage', '--mute-audio'],
});
const page = await browser.newPage();
await page.goto(`http://localhost:5398/tools/world/view.html?quality=${q}`);
await page.waitForFunction(() => window.ready, null, { timeout: 180000 });
const ways: Record<string, Creep> = {
  low: { from: [-38, 0.5, -14], to: [-30, 0.5, -14], look: [-20, 1, -20] },
  eye: { from: [-30, 2, 5], to: [-22, 2, 6], look: [0, 1, 0] },
  high: { from: [-20, 8, 30], to: [-12, 8, 28], look: [5, 0, 0] },
  follow: { from: [-36, 1.5, -20], to: [-28, 1.5, -18], look: [-33, 0.5, -13], follow: true },
  drive: { from: [70, 4, 100], to: [116, 4, 104], look: [90, 1, 103], follow: true },
  wide: { from: [-150, 4, -40], to: [-142, 4, -41], look: [-130, 1, -60] },
  wide_eye: { from: [120, 1.7, 60], to: [128, 1.7, 61], look: [150, 1, 70] },
  arch: { from: [16, 1.7, -112], to: [18, 1.7, -120], look: [30, 5, -148] },
  pillars: { from: [-120, 4, -14], to: [-128, 4, -13], look: [-152, 4, -10] },
  bones: { from: [-94, 1.7, 148], to: [-100, 1.7, 153], look: [-116, 2, 164] },
  fall: { from: [134, 4, -84], to: [141, 4, -80], look: [164, 2, -62] },
  seam: { from: [30, 4, 8], to: [76, 4, 14], look: [50, 1, 12], follow: true },
};
for (const way of Object.values(ways)) way.reach = option('reach', 2);
const only = process.argv.slice(2).filter((a) => !a.includes('='));
const show = process.argv
  .find((a) => a.startsWith('show='))
  ?.slice(5)
  .split(/[:-]/);
if (show) {
  mkdirSync('shots', { recursive: true });
  const all = await page.evaluate((a) => (window as WorldPage).creep(...a) as string[], [
    ways[show[0]],
    200,
    w,
    h,
    [+show[1], +show[2]],
  ] as const);
  all.forEach((p, i) =>
    writeFileSync(`shots/creep_${show[0]}_${+show[1] + i}.png`, Buffer.from(p.split(',')[1], 'base64')),
  );
} else
  for (const [name, way] of Object.entries(ways)) {
    if (only.length && !only.includes(name)) continue;
    const r = await page.evaluate((a) => (window as WorldPage).creep(...a) as Crept, [way, 200, w, h] as const);
    console.log(
      `${name}: a tile changes by ${r.usual.toFixed(2)} of 255 a picture; ${r.over.join(' / ')} of ${r.tiles} jump by more than 2 / 4 / 8; largest ${r.top.map((p) => `${p.jump.toFixed(1)} over ${p.was.toFixed(1)} at picture ${p.i} (${p.x}, ${p.y})`).join(', ')}`,
    );
  }
await browser.close();
await server.close();
