import { mkdirSync } from 'node:fs';
import { open, snap } from '../film/browser.ts';

const [out = 'shots/field', valleys = '1234', hours = '012', width = '1280', root = 'dist', coverage = 'sample'] =
  process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, close, errors } = await open(`?mute&play&bare=pod,storm,tool&quality=1&valley=${valleys[0]}`, {
  width: 320,
  height: 180,
  root,
});
try {
  await page.setViewportSize({ width: +width, height: Math.round((+width * 9) / 16) });
  await page.evaluate((w) => parts.renderer.setSize(w, Math.round((w * 9) / 16), false), +width);
  console.log('ready', await page.evaluate(() => marks));
  for (const n of valleys) {
    const forms = await page.evaluate(async (number) => {
      const g = game();
      parts.pod.group.visible = false;
      if (g.valley.number !== number) {
        for (const a of models) a.dispose();
        for (const j of g.grown.values()) {
          const b = await j;
          b.trial?.dispose();
          b.base.dispose();
          b.shared?.dispose();
        }
        g.grown.clear();
        g.valley = parts.valley(number);
        await g.prepare(0);
      }
      await g.prepare(1);
      await g.prepare(2);
      g.empty();
      window.models = g.valley.species.map((k) => {
        const a = g.born(k, { x: -30, z: 19, heading: 6.12 })!;
        for (let i = 0; i < 50; i++) {
          a.walker.want.speed = i < 24 ? a.plan.walk : 0;
          a.update(1 / 60);
        }
        a.group.visible = false;
        return a;
      });
      return models.map((a) => a.plan.form);
    }, +n);
    console.log('grown', n);
    for (const hour of hours) {
      await page.evaluate(async (h) => {
        const { world } = parts;
        await world.prepareDay(h);
        if (!world.day(h) || world.today !== h) throw new Error('Hour did not change');
      }, +hour);
      for (const [i, form] of forms.entries()) {
        const phase = (i + +hour + +n) % 3;
        const far = String(20 + 20 * ((i + +n) % 3));
        const views =
          coverage === 'all' ? ['body', 'face', String(20 + 20 * phase)] : [['face'], [far], ['body']][phase];
        for (const view of views) {
          await page.evaluate(
            ({ i, view }) => {
              const { camera, renderer, scene, world, T } = parts,
                a = models[i],
                p = a.plan,
                head = a.walker.head;
              for (const b of models) b.group.visible = b === a;
              const at = a.focus.clone(),
                side = new T.Vector3(0.88, 0, 0.475).normalize();
              const { width, height } = renderer.domElement;
              if (p.form === 'crab' && view === 'face') side.set(0.3, 0.18, 1).normalize();
              camera.clearViewOffset();
              camera.aspect = width / height;
              if (view === 'face') {
                at.copy(head.base).addScaledVector(head.dir, p.head.length * 0.45);
                const d = Math.min(3, Math.max(1, p.head.length * 2.15));
                camera.position.copy(at).addScaledVector(side, d);
                camera.position.y += d * 0.12;
                camera.fov = Math.min(53, Math.max(19, (85 * p.head.length) / d));
              } else {
                const far = view !== 'body',
                  d = far
                    ? Number(view)
                    : Math.max(1.7, a.size * (p.form === 'crab' ? 2.9 : p.form === 'strider' ? 1.83 : 1.55));
                camera.position.copy(at).addScaledVector(side, d);
                const { x, z } = camera.position;
                camera.position.y = world.ground.height(x, z) + (far ? 1.68 : Math.min(2, 0.55 + p.height * 0.78));
                camera.fov = far ? 64 : 50;
                if (far) camera.setViewOffset(1920, 1080, (1920 - width) / 2, (1080 - height) / 2, width, height);
              }
              camera.lookAt(at);
              camera.updateProjectionMatrix();
              camera.updateMatrixWorld();
              a.detail(
                camera.position,
                (2 * Math.tan((camera.fov * Math.PI) / 360)) / (camera.view?.enabled ? 1080 : height),
              );
              world.update(1 / 60, camera, a.focus, a.size * 1.4 + 2);
              renderer.render(scene, camera);
            },
            { i, view },
          );
          await snap(page, `${out}/${n}-${hour}-${form}-${view}.jpg`, 94);
        }
      }
      console.log('valley', n, 'hour', hour, 'forms', forms.length, 'errors', errors.length);
    }
    if (errors.length) throw new Error(errors[0]);
  }
} finally {
  await close();
}
