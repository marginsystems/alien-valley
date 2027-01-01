import { mkdirSync } from 'node:fs';
import type { Resident } from '../../src/game/types.ts';
import { open, snap } from '../film/browser.ts';
const [out = 'shots/close', kinds = '', poses = 'low,look,call'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, errors, close } = await open('?play&bare=pod,storm&quality=1', { width: 1600, height: 900 });
const forms = kinds ? kinds.split(',') : await page.evaluate(() => game().valley.species.map((k) => k.form));
await page.evaluate(async () => {
  const g = game();
  g.ready = true;
  g.begin();
  for (const w of [1, 2]) await g.prepare(w);
  g.empty();
  parts.hud.root && (parts.hud.root.style.display = 'none');
  document.querySelectorAll<HTMLElement>('#hud, .hud').forEach((e) => (e.style.display = 'none'));
});
for (const f of forms)
  for (const pose of poses.split(',')) {
    await page.evaluate(
      ([f, pose]) => {
        const g = game(),
          { T, camera, renderer, scene, world } = parts,
          k = g.valley.species.find((s) => s.form === f)!;
        window.one?.dispose();
        const h0 = +(new URLSearchParams(location.search).get('from') ?? 4.2);
        const a = (window.one = g.born(k, {
            x: 14,
            z: 30,
            heading: h0 + (pose === 'look' || pose === 'face' ? 2.9 : 1.75),
          }) as Resident),
          w = a.walker,
          d = a.size * 0.95 + 1.2,
          h = +(new URLSearchParams(location.search).get('from') ?? 4.2),
          eye = new T.Vector3(14 - Math.sin(h) * d, 0, 30 - Math.cos(h) * d);
        eye.y = world.ground.height(eye.x, eye.z) + 1.68;
        for (let i = 0; i < 300; i++) {
          w.want.speed = pose === 'walk' ? a.plan.walk : 0;
          w.want.turn = 0;
          w.want.low = pose === 'low' ? 1 : pose === 'warn' ? 0.35 : 0;
          w.want.gaze = pose === 'look' || pose === 'face' || pose === 'warn' ? eye : null;
          w.want.call = pose === 'call' ? 1 : 0;
          a.update(1 / 60, world);
        }
        camera.position.copy(eye);
        camera.fov = 60;
        const hd = w.head,
          face = pose === 'face';
        if (face) {
          const L = a.plan.head.length,
            side = new T.Vector3(Math.cos(h0 + 2.9), 0, -Math.sin(h0 + 2.9)),
            c = hd.base.clone().addScaledVector(hd.dir, L * 0.5);
          camera.position
            .copy(c)
            .addScaledVector(hd.dir, L * 1.5)
            .addScaledVector(side, L * 0.75);
          camera.position.y += L * 0.12;
          camera.fov = 45;
          a.focus.y = (c.y - eye.y * 0.1 + 0.168) / 0.9;
          a.focus.x = c.x;
          a.focus.z = c.z;
        }
        camera.updateProjectionMatrix();
        camera.lookAt(a.focus.x, a.focus.y * 0.9 + (eye.y - 1.68) * 0.1, a.focus.z);
        camera.updateMatrixWorld();
        a.detail(eye, (2 * Math.tan(0.5236)) / 900, 1);
        a.shade.visible = true;
        for (const e of a.eyes) e.visible = true;
        a.mesh.visible = true;
        world.update(1 / 60, camera, a.focus, a.size * 1.4 + 2);
        renderer.render(scene, camera);
      },
      [f, pose],
    );
    await snap(page, `${out}/${f}-${pose}.jpg`);
  }
console.log('errors', errors.length, errors[0] ?? '');
await close();
process.exit(0);
