import { mkdirSync } from 'node:fs';
import { open, snap } from './browser.ts';
import type { Form } from '../../src/animal/types.ts';
import type { Vec } from '../../src/film/types.ts';
import type { Point3 } from '../../src/world/types.ts';
const [out = 'shots/shapes', list = '9 6 3 4 1 2', mode = 'plain', views = 'side,front,head'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, close } = await open(`?film&${mode}`, { width: 960, height: 600 });
for (const item of list.split(' ')) {
  const [seed, form, pace = 'still'] = item.split(':'),
    t = Date.now();
  const a = await page.evaluate(
    async ([seed, form, pace]: [string, Form | null, string]) => {
      film.clear();
      const a = await film.grow(+seed, form ? { form } : {});
      film.now!.walker.want.speed = pace === 'still' ? 0 : a[pace as 'walk' | 'trot' | 'top'];
      for (let i = 0; i < (pace === 'still' ? 30 : 200); i++) film.advance(1 / 30);
      return a;
    },
    [seed, (form as Form) || null, pace] as [string, Form | null, string],
  );
  for (const v of views.split(',')) {
    await page.evaluate((v) => {
      const c = film.now!,
        f = c.focus,
        s = c.size,
        w = c.walker,
        yaw = w.yaw,
        L = c.plan.head.length,
        h = w.head,
        dir = (a: number, d: number, y: number, p: Point3 = f): Vec => [
          p.x + Math.sin(yaw + a) * d,
          p.y + y,
          p.z + Math.cos(yaw + a) * d,
        ];
      if (v === 'side') film.look(dir(1.35, s * 4.4, s * 0.35), [f.x, f.y, f.z], 28);
      if (v === 'front') film.look(dir(0.55, s * 4.2, s * 0.25), [f.x, f.y, f.z], 28);
      if (v === 'back') film.look(dir(2.6, s * 4.4, s * 0.9), [f.x, f.y, f.z], 28);
      const m = h.base.clone().addScaledVector(h.dir, L * 0.45);
      if (v === 'head') film.look(dir(0.9, L * 4.2, L * 0.35, m), [m.x, m.y, m.z], 24);
      if (v === 'foot') {
        const l = w.legs[w.legs.length - 2].ball,
          q = c.plan.height;
        film.look(dir(0.8, q * 1.6, q * 0.35, l), [l.x, l.y + q * 0.12, l.z], 26);
      }
      film.draw(1 / 30);
    }, v);
    await snap(page, `${out}/${item.replaceAll(':', '-')}-${v}.jpg`);
  }
  console.log(item, JSON.stringify(a), Date.now() - t, 'ms');
}
await close();
