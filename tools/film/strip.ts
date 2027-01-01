import { mkdirSync } from 'node:fs';
import { open, snap } from './browser.ts';
import type { Form } from '../../src/animal/types.ts';
import type { Film } from '../../src/film/types.ts';
const [out = 'shots/strips', list = '9:grazer:walk', mode = 'plain', n = '8'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, close } = await open(`?film&${mode}`, { width: 640, height: 400 });
for (const item of list.split(' ')) {
  const [seed, form, pace = 'walk'] = item.split(':');
  await page.evaluate(
    async ([seed, form, pace]: string[]) => {
      film.clear();
      const a = await film.grow(+seed, { form: form as Form });
      film.now!.walker.want.speed = a[pace as 'walk' | 'trot' | 'top'];
      for (let i = 0; i < 60 * 5; i++) film.advance(1 / 60);
      (film as Film & { stride?: number }).stride = 1 / (film.now!.walker.rate ?? 1);
    },
    [seed, form, pace],
  );
  for (let k = 0; k < +n; k++) {
    await page.evaluate((n) => {
      const c = film.now!,
        w = c.walker,
        T = Math.sqrt(c.plan.leg / 9.81),
        per = Math.max(0.25, 4.4 * T) / n,
        m = Math.max(1, Math.round(per * 60));
      for (let i = 0; i < m; i++) film.advance(per / m);
      const f = c.focus,
        s = c.size,
        yaw = w.yaw;
      film.look(
        [f.x + Math.sin(yaw + 1.45) * s * 3.9, f.y + s * 0.22, f.z + Math.cos(yaw + 1.45) * s * 3.9],
        [f.x, f.y, f.z],
        28,
      );
      film.draw(per);
    }, +n);
    await snap(page, `${out}/${item.replaceAll(':', '-')}-${k}.jpg`, 84);
  }
  console.log(item, 'ok');
}
await close();
