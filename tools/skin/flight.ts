import { mkdirSync } from 'node:fs';
import { build } from 'vite';
import { open, snap } from '../film/browser.ts';
import type { Parts } from '../../src/globals.d.ts';
import type { Heat, VeilAnimal } from '../../src/heat/types.ts';

const [out = 'shots/flight', mode] = process.argv.slice(2),
  root = 'shots/flight-dist';
await build({
  configFile: false,
  base: './',
  logLevel: 'warn',
  worker: { format: 'es' },
  build: { outDir: root, emptyOutDir: false, target: 'es2022', chunkSizeWarningLimit: 3000 },
  plugins: [
    {
      name: 'flight',
      transformIndexHtml: { order: 'pre', handler: (s) => s.replace('/src/main.ts', '/tools/skin/air.ts') },
    },
  ],
});
if (mode !== 'build') {
  mkdirSync(out, { recursive: true });
  const { page, close, errors } = await open('?mute&play&quality=1&bare=pod,storm,tool,ride,people', {
    width: 320,
    height: 180,
    root,
  });
  try {
    await page.waitForFunction('typeof window.flockPhoto === "function"', null, { timeout: 120000 });
    await page.evaluate(() => {
      const { animals } = flock;
      if (new Set(animals.map((a) => a.skin.scan)).size !== 5) throw Error('Shared scan');
      if (new Set(animals.map((a) => a.mesh.geometry)).size !== 1) throw Error('Duplicate geometry');
    });
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.evaluate(() => parts.renderer.setSize(1280, 720, false));
    for (const [n, [clock, zoom]] of [
      [2, true],
      [2.27, true],
      [5, false],
      [10, false],
      [16, true],
    ].entries() as Iterable<[number, [number, boolean]]>) {
      await page.evaluate(([t, near]) => flockPhoto(t, near), [clock, zoom] as [number, boolean]);
      await snap(page, out + '/' + n + '.jpg', 95);
    }
    await page.evaluate(() => {
      const { heat } = parts as Parts & { heat: Heat };
      heat.on = true;
      heat.render(1, { animals: flock.animals });
    });
    await snap(page, out + '/heat.jpg', 95);
    await page.evaluate(() => {
      const { heat } = parts as Parts & { heat: Heat };
      heat.on = false;
      heat.veil(flock.animals[0] as VeilAnimal);
      heat.render(1, { animals: flock.animals });
    });
    await snap(page, out + '/veil.jpg', 95);
    await page.evaluate(() => {
      parts.heat!.dispose();
      flock.dispose();
    });
    if (errors.length) throw Error(errors[0]);
  } finally {
    await close();
  }
}
