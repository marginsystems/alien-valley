import { mkdir } from 'node:fs/promises';
import type { Bot } from '../../src/game/bot.ts';
import { open, snap } from '../film/browser.ts';

interface Walk {
  bot: Bot;
  log: string[];
  clock: number;
  stop: number;
}

type PlayPage = typeof window & { walk: Walk };

const [out = 'shots/play', slice = '4', last = '170', width = '960', height = '540', query = '', lively = ''] =
  process.argv.slice(2);
await mkdir(out, { recursive: true });
const { page, errors, close } = await open(`?play&opening&mute&quality=1${query}`, { width: +width, height: +height });

await page.evaluate(() => {
  const { opening, Bot } = window.parts;
  const game = window.game();
  game.ready = true;
  const walk: Walk = { bot: new Bot(game), log: [], clock: 0, stop: 0 };
  (window as PlayPage).walk = walk;
  opening.onStory = (what): void => {
    if (!/beacon|chirp/.test(what)) walk.log.push(`${walk.clock.toFixed(1)} ${what}`);
  };
  if (!opening.start()) walk.log.push('no landing');
});

for (let shot = 1; (shot - 1) * +slice < +last; shot++) {
  const report = await page.evaluate(
    ([secs, drawn]) => {
      const { opening, rides, T } = window.parts;
      const { walk } = window as PlayPage;
      const { bot } = walk;
      const { want } = bot;
      const game = window.game();
      const { home, player } = game;
      const dt = 1 / 60;
      const aboard = (x: number, z: number): { x: number; z: number } =>
        opening.ship.localToWorld(new T.Vector3(x, 0, z));
      const fromPod = (far: number): { x: number; z: number } => ({
        x: home.x + Math.sin(home.heading) * far,
        z: home.z + Math.cos(home.heading) * far,
      });
      const stops = [aboard(1.2, 0.81), aboard(5.2, 0.81), aboard(7, 5), fromPod(4.6), fromPod(-0.7)];
      const away = ({ x, z }: { x: number; z: number }): number => Math.hypot(x - player.pos.x, z - player.pos.z);

      const toCrawler = (): void => {
        const ride = [...(rides?.list ?? [])].sort((a, b) => away(a.pos) - away(b.pos))[0];
        const inside = opening.walker.inside(player.pos) > 0.5;
        const now = walk.clock % 1 < dt;
        if (inside && game.shut) want.hits = now ? ['KeyE'] : [];
        else if (inside) bot.walk(stops[3].x, stops[3].z, dt, { near: 0.5 });
        else if (away(ride.pos) > 3.2) bot.walk(ride.pos.x, ride.pos.z, dt, { run: true, near: 2.4 });
        else if (now) want.hits = ['KeyE'];
      };

      const steer = (): void => {
        const { goal } = opening.guide;
        Object.assign(want, { x: 0, z: 0, turnX: 0, turnY: 0, run: false, scan: false, hits: [] });
        if (opening.flying) return;
        if (goal === 'settle') bot.update(dt);
        else if (goal === 'step out' || goal === 'pod') {
          const stop = stops[Math.min(walk.stop, stops.length - 1)];
          if (bot.walk(stop.x, stop.z, dt, { near: 0.5 })) walk.stop++;
        } else if (game.seat) want.z = 1;
        else toCrawler();
      };

      for (let i = 1; i <= secs * 60; i++) {
        walk.clock += dt;
        steer();
        const before = opening.guide.goal;
        game.advance(dt, opening.update(dt, want));
        if (opening.guide.goal !== before) walk.log.push(`${walk.clock.toFixed(1)} goal ${opening.guide.goal}`);
        if (i % 30 === 0 && (drawn || i > (secs - 2) * 60)) game.draw(0.5);
      }
      game.draw(dt);
      const { x, y, z } = player.pos;
      const at = `at ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`;
      const more = `seen ${game.found.size}${game.seat ? ' riding' : ''}`;
      return {
        log: walk.log.splice(0),
        line: `${walk.clock.toFixed(0)} s ${opening.phase} ${opening.guide.goal} ${at} ${more}`,
        over: opening.phase === 'over',
      };
    },
    [+slice, lively !== ''] as const,
  );
  await snap(page, `${out}/${String(shot * +slice).padStart(3, '0')}.jpg`);
  console.log([...report.log, report.line].join('\n'));
  if (report.over) break;
}
console.log('errors:', errors.length);
await close();
process.exit(0);
