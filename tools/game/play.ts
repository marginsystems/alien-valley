import { mkdirSync } from 'node:fs';
import { open } from '../film/browser.ts';
const [out = 'shots/play', minutes = 4, width = 960, every = 10, valley = 1, query = ''] = process.argv.slice(2),
  t0 = Date.now();
mkdirSync(out, { recursive: true });
const from = +(process.env.FROM ?? 0),
  clock0 = (t: number) => t + +every;
const { page, errors, close } = await open(`?play&quality=${process.env.QUALITY ?? 1}&valley=${valley}${query}`, {
  width: +width,
  height: Math.round(((width as number) * 9) / 16),
});
console.log('ready after', Date.now() - t0, 'ms');
await page.evaluate(() => {
  const g = game();
  window.bot = null;
  window.clock = 0;
  window.said = [];
  const tell = g.hud!.tell.bind(g.hud);
  g.hud!.tell = (t, s) => {
    said.push(clock.toFixed(1) + ' says: ' + t);
    tell(t, s);
  };
});
const shot = async (name: string) => {
  await page.evaluate(() => step(1 / 60, bot?.want ?? null));
  await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 86, timeout: 240000 });
};
await page.evaluate(() => {
  const g = game();
  g.ready = true;
  for (let i = 0; i < 150; i++) g.advance(1 / 60, null);
  g.draw(1 / 60);
});
await shot('000-title');
await page.evaluate(async () => {
  game().begin();
});
await page.evaluate(() => {
  window.bot = new parts.Bot(game());
});
for (let t = 0; t < (minutes as number) * 60; t += +every) {
  const s = await page.evaluate((every) => {
    const g = game(),
      n = every * 60;
    let worst = 0;
    for (let i = 0; i < n; i++) {
      const a = performance.now();
      g.advance(1 / 60, bot!.update(1 / 60));
      clock += 1 / 60;
      worst = Math.max(worst, performance.now() - a);
    }
    g.draw(1 / 60);
    const p = g.player,
      by: Record<string, string[]> = {};
    for (const m of g.minds)
      (by[m.kind.form] ??= []).push(
        m.do + (m.fear > 0.3 ? '!' : '') + '@' + Math.round(Math.hypot(m.w.x - p.pos.x, m.w.z - p.pos.z)),
      );
    return {
      state: g.state,
      line: `${clock.toFixed(0)}s at ${p.pos.x.toFixed(0)},${p.pos.z.toFixed(0)} in ${g.inside?.toFixed(1)} found ${g.found.size}/${g.stored.size} storm ${g.storm.phase} ${isFinite(g.storm.eta) ? g.storm.eta.toFixed(0) : '-'} next ${g.next.toFixed(0)} air ${g.air.toFixed(2)} goal ${bot!.goal?.kind.form ?? '-'} | ${Object.entries(
        by,
      )
        .map(([k, v]) => k + ':' + v.join(','))
        .join(' ')} | worst step ${worst.toFixed(1)}`,
      said: said.splice(0),
    };
  }, +every);
  for (const l of s.said) console.log('  ', l);
  console.log(s.line);
  if (clock0(t) >= from) await shot(String(t + +every).padStart(3, '0'));
  if (s.state === 'end') {
    await page.evaluate(() => {
      for (let i = 0; i < 300; i++) game().advance(1 / 60, null);
    });
    await shot('end');
    break;
  }
}
await page.evaluate(() => {
  const g = game();
  g.state = 'play';
  g.reading = true;
  for (let i = 0; i < 90; i++) g.advance(1 / 60, null);
});
await shot('guide');
console.log('errors:', errors.length, 'in', Math.round((Date.now() - t0) / 1000), 's');
await close();
process.exit(0);
