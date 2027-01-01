import { mkdirSync, writeFileSync } from 'node:fs';
import { open } from '../../film/browser.ts';
import type {} from './window.ts';

const [out = 'shots/fall', list = '0,0,0', width = '960', height = '540', query = ''] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, close, errors } = await open(`?still&mute${query}`, {
  width: Number(width),
  height: Number(height),
  root: 'dist/fall',
});
console.log('warm', await page.evaluate(() => Math.round(window.warmed)), 'ms');

for (const [i, one] of list.split(/\s+/).filter(Boolean).entries()) {
  const [t, yaw = '0', tip = '0', marks = ''] = one.split(',');
  const png = marks.includes('p');
  const picture = await page.evaluate(
    ({ t, yaw, tip, frame, png }) => {
      window.show(t, yaw, tip, frame);
      return window.bench.renderer.domElement.toDataURL(png ? 'image/png' : 'image/jpeg', 0.92);
    },
    { t: Number(t), yaw: Number(yaw), tip: Number(tip), frame: !marks.includes('b'), png },
  );
  const name = `${String(i).padStart(4, '0')}_t${t}_${yaw}_${tip}.${png ? 'png' : 'jpg'}`;
  writeFileSync(`${out}/${name}`, Buffer.from(picture.split(',')[1], 'base64'));
}

console.log(errors.length, 'errors');
await close();
process.exit(errors.length ? 1 : 0);
