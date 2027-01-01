import { mkdirSync } from 'node:fs';
import type { Game } from '../../src/game/game.ts';
import { open } from '../film/browser.ts';
const [out = 'shots/pages', ...sizes] = process.argv.slice(2);
type Scanning = Game & { scan?: { share: number } };
mkdirSync(out, { recursive: true });
for (const s of sizes.length ? sizes : ['wide:1720:967', 'tall:390:844:phone', 'flat:844:390:phone']) {
  const [name, width, height, phone] = s.split(':'),
    { page, errors, close } = await open('?play&quality=0', { width: +width, height: +height, phone: !!phone });
  await page.addStyleTag({ content: '#title { display: block !important }' });
  const shot = async (what: string) => {
    await page.evaluate(() => {
      const g = game();
      for (let i = 0; i < 100; i++) g.hud!.update(1 / 60);
      g.draw(1 / 60);
    });
    await page.screenshot({ path: `${out}/${name}-${what}.jpg`, type: 'jpeg', quality: 88, timeout: 240000 });
  };
  const run = (secs: number) =>
    page.evaluate((secs) => {
      const g = game();
      for (let i = 0; i < secs * 60; i++) g.advance(1 / 60, window.bot?.update(1 / 60) ?? null);
    }, secs);
  await page.evaluate(() => {
    game().ready = true;
  });
  await run(2);
  await shot('1-title');
  await page.evaluate(() => {
    game().begin();
    window.bot = new parts.Bot(game());
  });
  await run(9);
  await shot('2-start');
  for (let i = 0; i < 30; i++) {
    await run(1);
    if (await page.evaluate(() => ((game() as Scanning).scan?.share as number) > 0.35)) break;
  }
  await shot('3-scan');
  for (let i = 0; i < 20; i++) {
    await run(1);
    if (await page.evaluate(() => game().found.size > 0)) break;
  }
  await run(1);
  await shot('4-found');
  await run(75);
  await page.evaluate(() => {
    game().reading = true;
  });
  await run(1);
  await shot('5-guide');
  const box = await page.evaluate(() => {
    const e = document.querySelector('#guide')!;
    return [e.scrollHeight, e.clientHeight, document.documentElement.scrollWidth, innerWidth];
  });
  await page.evaluate(() => {
    game().reading = false;
  });
  await run(2);
  await shot('6-storm');
  await page.evaluate(() => {
    game().hud!.pause.set(true);
  });
  await shot('7-pause');
  await page.evaluate(() => {
    const g = game();
    g.hud!.pause.set(false);
    for (const k of g.valley.species) {
      if (!g.found.has(k)) g.found.set(k, { ...[...g.found.values()][0] });
      g.stored.add(k);
    }
  });
  await page.evaluate(() => {
    game().reading = true;
  });
  await run(1);
  await shot('8-full');
  const full = await page.evaluate(() => {
    const e = document.querySelector('#guide')!;
    return [e.scrollHeight, e.clientHeight];
  });
  console.log(
    name,
    'guide',
    box.slice(0, 2).join('/'),
    'full',
    full.join('/'),
    'page',
    box.slice(2).join('/'),
    'errors',
    errors.length,
  );
  await close();
}
process.exit(0);
