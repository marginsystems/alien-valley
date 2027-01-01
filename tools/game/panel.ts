import { mkdirSync } from 'node:fs';
import { open } from '../film/browser.ts';
const [out = 'shots/panel', size = 'wide:1720:967', only = ''] = process.argv.slice(2),
  [name, width, height, phone] = size.split(':');
mkdirSync(out, { recursive: true });
const { page, errors, close } = await open('?play&quality=' + (phone ? 0 : 1), {
  width: +width,
  height: +height,
  phone: !!phone,
});
await page.addStyleTag({ content: '#title { display: block !important }' });
const go = (secs: number, hits: string[] = []) =>
    page.evaluate(
      ([secs, hits]) => {
        for (let i = 0; i < secs * 30; i++) step(1 / 30, { x: 0, z: 0, turnX: 0, turnY: 0, hits: i ? [] : hits });
      },
      [secs, hits] as const,
    ),
  shot = async (what: string) => {
    console.log(
      name,
      what,
      await page.evaluate(() => {
        const g = game(),
          { info } = parts.renderer,
          was = info.autoReset;
        info.autoReset = false;
        info.reset();
        g.draw(1 / 60);
        const { calls, triangles } = info.render;
        info.autoReset = was;
        return `${calls} draws, ${(triangles / 1e6).toFixed(2)} M triangles`;
      }),
    );
    await page.screenshot({ path: `${out}/${name}-${what}.jpg`, type: 'jpeg', quality: 88, timeout: 240000 });
  };
await page.evaluate(() => {
  game().ready = true;
  parts.self.who(true);
  parts.profile.name = 'Ada';
  parts.self.who(true);
});
await go(0.7);
await shot('1-title');
let box: number[] = [],
  next: string | number = '',
  shut: (number | string | undefined)[] = [];
if (only !== 'ride') {
  await page.click('#me');
  await go(0.8);
  await shot('2-explorer');
  box = await page.evaluate(() => {
    const e = document.querySelector('#self')!,
      r = e.getBoundingClientRect();
    return [
      e.scrollHeight,
      e.clientHeight,
      Math.round(r.left),
      Math.round(r.width),
      innerWidth,
      document.documentElement.scrollWidth,
    ];
  });
  await page.click('#suits button:nth-child(4)');
  await page.click('#trims button:nth-child(5)');
  await page.click('#patches button:nth-child(8)');
  await go(0.7);
  await shot('3-other-suit');
  console.log(name, 'look', JSON.stringify(await page.evaluate(() => parts.profile.look)));
  await page.keyboard.press('ArrowRight');
  next = await page.evaluate(() => parts.profile.look.patch);
  await page.keyboard.press('Escape');
  await go(0.8);
  shut = await page.evaluate(() => [parts.hud.self.a, parts.hud.title.a, document.activeElement?.id]);
}
if (only !== 'panel') {
  await page.evaluate(() => {
    game().begin();
    const r = game().rides[0];
    if (r)
      game().player.place({
        x: r.pos.x + Math.cos(r.yaw) * 3.2,
        z: r.pos.z - Math.sin(r.yaw) * 3.2,
        heading: r.yaw - Math.PI / 2,
      });
  });
  await go(1);
  await shot('4-beside');
  await go(1.4, ['KeyE']);
  await shot('5-seat');
  await go(1.4, ['KeyV']);
  await shot('6-chase');
  await go(1, ['KeyV']);
  await go(1, ['KeyE']);
  await go(1, ['KeyQ']);
  await shot('7-heat');
  await page.evaluate(() => {
    game().hud!.pause.set(true);
    game().resting = true;
  });
  await go(0.6);
  await shot('8-pause');
}
console.log(
  name,
  'panel',
  box.join(' '),
  'arrow',
  next,
  'closed',
  shut.join(' '),
  'seat',
  await page.evaluate(() => JSON.stringify(game().seat)),
  'errors',
  errors.length,
  errors.slice(0, 2).join(' | ').slice(0, 400),
);
await close();
process.exit(errors.length ? 1 : 0);
