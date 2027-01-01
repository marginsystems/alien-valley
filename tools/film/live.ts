import { mkdirSync } from 'node:fs';
import { open } from './browser.ts';
const [out = 'shots/live', width = 1720, height = 968] = process.argv.slice(2),
  t0 = Date.now();
mkdirSync(out, { recursive: true });
const { page, errors, close } = await open('lab.html', { width: +width, height: +height });
let n = 0;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const shot = async (name: string) => {
  await page.screenshot({ path: `${out}/${String(n++).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 88 });
};
const state = () =>
  page.evaluate(() => {
    const w = live.now!.walker;
    return `${live.now!.plan.name} ${live.now!.plan.form} speed ${w.v.toFixed(2)} at ${w.x.toFixed(1)}, ${w.z.toFixed(1)}, ${live.animals.length} animals`;
  });
const count = () => page.evaluate(() => live.animals.length + ':' + live.now!.plan.name);
console.log('ready after', Date.now() - t0, 'ms', await state());
await wait(1500);
await shot('first');
await page.evaluate(() => {
  window.times = [];
  let last = performance.now();
  const f = (t: number) => {
    times.push(t - last);
    last = t;
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
});
async function press(key: string, name: string) {
  const was = await count(),
    t = Date.now();
  await page.evaluate(() => {
    times.length = 0;
  });
  await page.keyboard.press(key);
  await wait(420);
  await shot(name + '-pressed');
  while ((await count()) === was && Date.now() - t < 60000) await wait(30);
  const grown = Date.now() - t;
  await wait(300);
  await shot(name + '-0.3s');
  await wait(500);
  await shot(name + '-0.8s');
  await wait(2500);
  await shot(name + '-3s');
  const worst = await page.evaluate(() =>
    times
      .slice()
      .sort((a, b) => b - a)
      .slice(0, 5)
      .map((x) => Math.round(x)),
  );
  console.log(name, 'there after', grown, 'ms,', await state(), 'slowest frames', worst.join(' '));
}
await press('Space', 'new');
await press('8', 'eight');
await press('g', 'giant');
await wait(9000);
await press('2', 'two');
await press('6', 'six');
for (const [name, keys, ms] of [
  ['walk', ['w'], 2500],
  ['run', ['Shift'], 3000],
  ['turn', ['Shift', 'a'], 2500],
  ['stop', ['s'], 2500],
] as [string, string[], number][]) {
  for (const k of keys) await page.keyboard.down(k);
  await wait(ms);
  await shot(name);
  console.log(name, await state());
  for (const k of keys) await page.keyboard.up(k);
}
await page.mouse.move((width as number) / 2, (height as number) / 2);
await page.mouse.down();
await page.mouse.move((width as number) / 2 + 260, (height as number) / 2 + 60, { steps: 12 });
await wait(400);
await shot('dragged');
await page.mouse.up();
await page.keyboard.press('h');
await wait(700);
await shot('hidden');
console.log('errors:', errors.length);
await close();
process.exit(0);
