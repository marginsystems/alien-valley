import { mkdirSync } from 'node:fs';
import type { Resident } from '../../src/game/types.ts';
import { open, snap } from '../film/browser.ts';
const [out = 'shots/coats', valleys = '1 2', width = 640, only = ''] = process.argv.slice(2),
  some = only.split(' ').filter(Boolean).map(Number);
mkdirSync(out, { recursive: true });
let failed = false;
for (const n of valleys.split(' ')) {
  const { page, errors, close } = await open(`?play&bare=pod,storm&quality=1&valley=${n}`, {
    width: +width,
    height: Math.round(((width as number) * 9) / 16),
  });
  try {
    await page.evaluate(async () => {
      const g = game();
      g.ready = true;
      g.begin();
      for (const w of [1, 2]) await g.prepare(w);
      g.empty();
    });
    for (const f of await page.evaluate(
      (some) =>
        game()
          .valley.species.filter((k) => !some.length || some.includes(k.coat!))
          .map((k) => k.form),
      some,
    )) {
      await page.evaluate((f) => {
        const g = game(),
          { T, camera, renderer, scene, world } = parts,
          k = g.valley.species.find((s) => s.form === f)!;
        window.one?.dispose();
        const a = (window.one = g.born(k, { x: 14, z: 30, heading: 4.2 + 1.75 }) as Resident),
          w = a.walker,
          d = a.size * 1.5 + 2,
          eye = new T.Vector3(14 - Math.sin(4.2) * d, 0, 30 - Math.cos(4.2) * d);
        eye.y = world.ground.height(eye.x, eye.z) + 1.68;
        for (let i = 0; i < 90; i++) {
          w.want.speed = a.plan.walk;
          w.want.turn = 0;
          a.update(1 / 30, world);
        }
        eye.x += a.focus.x - 14;
        eye.z += a.focus.z - 30;
        eye.y = Math.max(eye.y, world.ground.height(eye.x, eye.z) + 1.2);
        camera.position.copy(eye);
        camera.fov = 50;
        camera.updateProjectionMatrix();
        camera.lookAt(a.focus);
        camera.updateMatrixWorld();
        a.detail(eye, (2 * Math.tan(0.436)) / renderer.domElement.height, 1);
        a.shade.visible = a.mesh.visible = true;
        for (const e of a.eyes) e.visible = true;
        world.update(1 / 60, camera, a.focus, a.size * 1.4 + 2);
        renderer.render(scene, camera);
      }, f);
      await snap(page, `${out}/${n}-${f}.jpg`);
    }
    console.log('valley', n, 'errors', errors.length, errors[0] ?? '');
    if (errors.length) failed = true;
  } finally {
    await close();
  }
}
process.exit(failed ? 1 : 0);
