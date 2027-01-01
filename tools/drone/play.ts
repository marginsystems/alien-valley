import { mkdirSync } from 'node:fs';
import { open } from '../film/browser.ts';

declare global {
  interface Window {
    stage: { walk(seconds: number, options?: { ahead?: number; hits?: string[]; face?: boolean }): string[] };
  }
}

const [name = 'desktop', width = '1720', height = '968', kind = ''] = process.argv.slice(2);
const phone = kind === 'phone';
const pace = phone ? 2 : 4;
const out = `shots/drone/play-${name}`;
mkdirSync(out, { recursive: true });
const stage = await open(`?play&mute&quality=${phone ? 0 : 1}`, {
  width: Number(width),
  height: Number(height),
  phone,
});
const { page, errors } = stage;

const shoot = async (shot: string): Promise<void> => {
  await page.screenshot({ path: `${out}/${shot}.jpg`, type: 'jpeg', quality: 88, timeout: 200_000 });
};
const walk = async (seconds: number, options: Parameters<Window['stage']['walk']>[1] = {}): Promise<void> => {
  const events = await page.evaluate(([time, how]) => window.stage.walk(time, how), [seconds, options] as const);
  if (events.length) console.log(name, events.join(', '));
};

await page.evaluate(() => {
  const game = window.game();
  game.ready = true;
  game.begin();
  let time = 0;
  window.stage = {
    walk(seconds, { ahead = 0, hits = [], face = true } = {}) {
      const events: string[] = [];
      for (let frame = 0; frame < seconds * 60; frame++) {
        const { player, drones } = game;
        const warden = drones!.wardens[0]!;
        const dx = warden.position.x - player.eye.x;
        const dz = warden.position.z - player.eye.z;
        if (face) player.yaw = Math.atan2(dx, dz);
        drones!.draw(1 / 60, window.parts.camera, game);
        game.advance(1 / 60, { x: 0, z: ahead, turnX: 0, turnY: 0, hits: frame === 0 ? hits : [] });
        time += 1 / 60;
        for (const { id, events: said } of drones!.wardens)
          events.push(...said.map((event) => `${time.toFixed(1)} s ${id} ${event}`));
      }
      for (let i = 0; i < 3; i++) game.draw(1 / 60);
      return events;
    },
  };
});
await walk(8);
await page.evaluate(() => {
  const { player, drones } = window.game();
  const warden = drones!.wardens[0]!;
  const angle = warden.eyeYaw;
  const x = warden.position.x + Math.sin(angle) * 17;
  const z = warden.position.z + Math.cos(angle) * 17;
  player.place({ x, z, heading: angle + Math.PI }, 0.16);
});
await walk(0.5);
await shoot('1-near');
await page.evaluate(() => {
  const { player, drones } = window.game();
  const warden = drones!.wardens[0]!;
  const { x, y, z } = player.eye;
  warden.investigate({ x, y: y - 1.2, z }, true);
});
for (let i = 0; i < 8; i++) {
  await walk(0.5);
  if (i % pace === 0) await shoot(`2-found-${i}`);
}
await walk(0.1, { hits: ['KeyR'] });
for (let i = 0; i < 6; i++) {
  if (i % pace === 0) await shoot(`3-cloak-${i}`);
  await walk(i < 4 ? 0.1 : 0.8);
}
await walk(22, { ahead: 0 });
await shoot('4-later');
console.log(name, 'errors', errors.length);
await stage.close();
process.exit(errors.length ? 1 : 0);
