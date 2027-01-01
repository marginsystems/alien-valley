import { mkdirSync } from 'node:fs';
import { open } from '../film/browser.ts';
const [out = 'shots/onward', times = 3, width = 960] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, errors, close } = await open('?play&quality=1', {
  width: +width,
  height: Math.round(((width as number) * 9) / 16),
});
const look = async (name: string) => {
  const s = await page.evaluate(async () => {
    const g = game();
    g.ready = true;
    g.begin();
    const bot = new parts.Bot(g);
    let worst = 0;
    for (let i = 0; i < 60 * 40; i++) {
      const a = performance.now();
      g.advance(1 / 60, bot.update(1 / 60));
      worst = Math.max(worst, performance.now() - a);
    }
    g.draw(1 / 60);
    await new Promise((r) => setTimeout(r, 50));
    const m = parts.renderer.info.memory;
    return {
      valley: g.valley.number,
      kinds: g.valley.species.map((k) => k.name).join(' '),
      hour: parts.world.today,
      state: g.state,
      found: g.found.size,
      stored: g.stored.size,
      minds: g.minds.length,
      storm: g.storm.phase,
      geometries: m.geometries,
      textures: m.textures,
      children: parts.scene.children.length,
      worst: Math.round(worst),
      text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 160),
    };
  });
  console.log(name, JSON.stringify(s));
  await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 86, timeout: 240000 });
};
await look('valley-1');
for (let i = 0; i < +times; i++) {
  const t0 = Date.now(),
    before = await page.evaluate(async (i) => {
      const g = game();
      window.was = g;
      if (!i) {
        await parts.world.prepareDay(2);
        parts.world.day(2);
      }
      g.state = 'end';
      document.querySelector<HTMLElement>('#other')!.click();
      return g.valley.number;
    }, i);
  await page.waitForFunction(() => game() !== was && game().ready, null, { timeout: 400000 });
  console.log('from', before, 'took', Date.now() - t0, 'ms');
  await look('valley-' + (before + 1));
}
console.log('errors:', errors.length, errors[0] ?? '');
await close();
process.exit(0);
