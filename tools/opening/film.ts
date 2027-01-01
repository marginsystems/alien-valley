import { mkdir } from 'node:fs/promises';
import type { Keys } from '../../src/game/types.ts';
import { open, snap } from '../film/browser.ts';

const [
  out = 'shots/opening',
  list = '0 3 8 13 15 20 25 27 30 33 36 41 43 46',
  width = '960',
  height = '540',
  query = '',
] = process.argv.slice(2);
await mkdir(out, { recursive: true });
const began = Date.now();
const { page, errors, close } = await open(`?play&opening&mute&quality=1${query}`, { width: +width, height: +height });
console.log('loaded', Date.now() - began, 'ms', await page.evaluate(() => window.marks.join(', ')));
await page.evaluate(() => {
  window.game().ready = true;
});

for (const item of list.split(/\s+/).filter(Boolean)) {
  const [at, yaw, pitch, walk] = item.split(':');
  const report = await page.evaluate(
    ([goal, turn, tip, ahead]) => {
      const { opening } = window.parts;
      const game = window.game();
      const want: Keys = { x: 0, z: ahead, turnX: 0, turnY: 0, hits: [] };
      if (goal > 0 && opening.phase === 'title') opening.start();
      const aim = (): void => {
        if (turn === null) return;
        const head = opening.flying ? opening.head.look : game.player;
        head.yaw = turn;
        head.pitch = tip;
      };
      while (opening.phase !== 'title' && opening.time < goal - 0.3) {
        aim();
        const before = opening.time;
        for (let i = 0; i < 6; i++) game.advance(1 / 60, opening.update(1 / 60, want));
        if (opening.time > goal - 1.5 && Math.floor(opening.time * 2) !== Math.floor(before * 2)) game.draw(0.25);
      }
      for (let i = 0; i < 6; i++) {
        aim();
        window.step(opening.phase === 'title' ? 0.3 : 1 / 30, want);
      }
      const { x, y, z } = game.player.pos;
      return `${opening.phase} ${opening.time.toFixed(2)} ${opening.guide.goal} at ${x.toFixed(1)},${y.toFixed(1)},${z.toFixed(1)}`;
    },
    [+at, yaw ? +yaw : null, pitch ? +pitch : 0, walk ? +walk : 0] as const,
  );
  await snap(page, `${out}/${at.padStart(5, '0')}${yaw ? `_${yaw}_${pitch ?? 0}` : ''}.jpg`);
  console.log(item, report, Date.now() - began);
}
console.log('errors:', errors.length);
await close();
process.exit(0);
