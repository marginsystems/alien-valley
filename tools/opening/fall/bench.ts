import { open } from '../../film/browser.ts';
import type {} from './window.ts';

const [width = '1920', height = '1080', quality = '1'] = process.argv.slice(2);
const moments = [
  [0.1, 0, 0],
  [0.2, 0, 30],
  [4, 60, 0],
  [8.5, 0, 0],
  [10, 0, 0],
  [10.1, 70, 0],
  [11.5, 0, 10],
  [13, 0, 0],
  [14.2, 0, 0],
  [15, 0, 10],
  [15.6, 0, 0],
  [16.2, 0, 0],
  [16.6, 40, 0],
  [17.5, 0, 0],
];
const { page, close, errors } = await open(`?still&mute&quality=${quality}`, {
  width: Number(width),
  height: Number(height),
  root: 'dist/fall',
});
const card = await page.evaluate(() => {
  const gl = window.bench.renderer.getContext();
  const names = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
});
console.log(card, `${width}x${height}, quality ${quality}, warm ${await page.evaluate(() => window.warmed)} ms`);

for (const [t, yaw, tip] of moments) {
  const cost = await page.evaluate(
    ([t, yaw, tip]) => {
      const gl = window.bench.renderer.getContext();
      const dot = new Uint8Array(4);
      const finish = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot);
      const run = () => {
        const start = performance.now();
        for (let i = 0; i < 40; i++) window.show(t, yaw, tip, false);
        finish();
        return (performance.now() - start) / 40;
      };
      const start = performance.now();
      window.show(t, yaw, tip, false);
      finish();
      const first = performance.now() - start;
      run();
      return { first, steady: Math.min(run(), run(), run()) };
    },
    [t, yaw, tip],
  );
  console.log(`t ${t} yaw ${yaw} tip ${tip}: ${cost.steady.toFixed(2)} ms, first time ${cost.first.toFixed(1)} ms`);
}

console.log(errors.length, 'errors');
await close();
process.exit(0);
