import { open } from '../../film/browser.ts';
import type { Measured } from './window.ts';

const STEP = 0.25;
const END = 18;
const channels = [0, 1, 2];
const show = (values: number[]) => values.map((v) => v.toFixed(3)).join(' ');
const given = (found: Measured) => channels.map((i) => found.sky[i] + found.glow[i] * found.flicker);

for (const sun of ['19.1', '35']) {
  const { page, close } = await open(`?still&mute&sun=${sun}`, { width: 320, height: 180, root: 'dist/fall' });
  console.log(
    `sun ${sun} degrees up: seconds, km, heat, cloud | mean in front of the ship | sky + glow x flicker | sun`,
  );
  let error = 0;
  let count = 0;
  for (let t = STEP; t <= END; t += STEP) {
    const found = await page.evaluate((t) => window.measure(t), t);
    const light = given(found);
    const place = [found.high, found.heat, found.cloud].map((v) => v.toFixed(2)).join(' ');
    console.log(`${t.toFixed(2)} ${place} | ${show(found.mean)} | ${show(light)} | ${show(found.sun)}`);
    error += channels.reduce((sum, i) => sum + Math.abs(light[i] / found.mean[i] - 1), 0) / 3;
    count++;
  }
  console.log(`off by ${((error / count) * 100).toFixed(0)} percent on average`);
  await close();
}
process.exit(0);
