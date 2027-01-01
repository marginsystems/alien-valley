import { mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import type { Resident } from '../../src/game/types.ts';
import { open } from '../film/browser.ts';
const [out = 'shots/slopes', valley = 1] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, errors, close } = await open(`?play&quality=1&valley=${valley}`, { width: 960, height: 600 });
const forms = await page.evaluate(async () => {
  const g = game();
  g.ready = true;
  g.begin();
  await Promise.all(g.valley.species.map((k) => g.body(k)));
  g.empty();
  return g.valley.species.map((k) => k.form);
});
const paper = await page.evaluate(() => {
  const g = game(),
    { world } = parts,
    h = (x: number, z: number) => world.ground.height(x, z),
    all = document.createElement('canvas');
  all.width = 360 * 8;
  all.height = 225 * 3;
  const c = all.getContext('2d')!;
  const steep: { x: number; z: number; d: number; up: number }[] = [];
  for (let x = -50; x <= 50; x += 1.5)
    for (let z = -30; z <= 60; z += 1.5) {
      const a = h(x + 1, z) - h(x - 1, z),
        b = h(x, z + 1) - h(x, z - 1),
        d = Math.hypot(a, b);
      if (d > 0.8 && d < 1.3) steep.push({ x, z, d, up: Math.atan2(a, b) });
    }
  steep.sort((a, b) => b.d - a.d);
  g.valley.species.forEach((k, i) =>
    [
      { x: 14, z: 30, heading: 5.6 },
      { ...steep[0], heading: steep[0].up },
      { ...steep[1], heading: steep[1].up + 1.57 },
    ].forEach((at, j) => {
      const a = g.born(k, at) as Resident,
        w = a.walker;
      for (let n = 0; n < 90; n++) {
        w.want.speed = 0;
        w.want.turn = 0;
        w.want.low = 0;
        w.want.gaze = null;
        w.want.call = 0;
        a.update(1 / 60, world);
      }
      c.drawImage(
        parts.plate(a, {
          renderer: g.renderer!,
          scene: g.scene,
          sun: g.world.sun.direction,
          draw: (q) => g.renderer!.render(g.scene, q),
        }),
        i * 360,
        j * 225,
        360,
        225,
      );
      a.dispose();
    }),
  );
  return all.toDataURL('image/jpeg', 0.9);
});
await writeFile(`${out}/slopes-${valley}.jpg`, Buffer.from(paper.split(',')[1], 'base64'));
console.log(forms.join(' '), 'errors', errors.length, errors[0] ?? '');
await close();
process.exit(0);
