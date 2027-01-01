import { mkdirSync } from 'node:fs';
import type { Vector3 } from 'three';
import { open, snap } from '../film/browser.ts';
const [out = 'shots/near', kinds = '', views = 'side,head,chest,hip,foot', valley = 1, width = 1920, height = 1080] =
  process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, errors, close } = await open(`?play&quality=1&valley=${valley}`, { width: +width, height: +height });
const forms = kinds ? kinds.split(',') : await page.evaluate(() => game().valley.species.map((k) => k.form));
await page.evaluate(async (forms) => {
  const g = game();
  g.ready = true;
  g.begin();
  await Promise.all(forms.map((f) => g.body(g.valley.species.find((s) => s.form === f)!)));
  g.empty();
  document.querySelectorAll<HTMLElement>('#hud, .hud').forEach((e) => (e.style.display = 'none'));
}, forms);
for (const f of forms) {
  await page.evaluate((f) => {
    const g = game(),
      { world } = parts,
      k = g.valley.species.find((s) => s.form === f)!;
    window.one?.dispose();
    const a = (window.one = g.born(k, { x: 14, z: 30, heading: 5.6 })!),
      w = a.walker;
    for (let i = 0; i < 260; i++) {
      w.want.speed = i < 200 ? a.plan.walk : 0;
      w.want.turn = 0;
      w.want.low = 0;
      w.want.gaze = null;
      w.want.call = 0;
      a.update(1 / 60, world);
    }
  }, f);
  for (const view of views.split(',')) {
    const t0 = Date.now();
    await page.evaluate((view) => {
      const { T, camera, renderer, scene, world } = parts,
        a = window.one!,
        w = a.walker,
        p = a.plan,
        L = p.head.length,
        H = p.height,
        V = (x: number, y: number, z: number) => new T.Vector3(x, y, z),
        leg = (q: number) => w.legs.filter((l) => l.side > 0)[q];
      const first = w.spine[0].p,
        last = w.spine[w.spine.length - 1].p,
        fwd = last.clone().sub(first).setY(0).normalize(),
        left = V(fwd.z, 0, -fwd.x),
        many = w.legs.length / 2,
        h = w.head,
        hd = h.dir.clone(),
        hs = h.side ? h.side.clone() : left;
      const see = (
        {
          side: () => {
            const c = a.focus.clone(),
              d = Math.max(3, a.size * 1.25);
            return [
              c
                .clone()
                .addScaledVector(left, d)
                .addScaledVector(fwd, d * 0.55)
                .setY(world.ground.height(c.x, c.z) + Math.min(1.68, H * 0.5 + 0.9)),
              c,
              60,
            ];
          },
          head: () => {
            const c = h.base.clone().addScaledVector(hd, L * 0.42);
            return [
              c
                .clone()
                .addScaledVector(hs, L * 1.7)
                .addScaledVector(hd, L * 1.35)
                .add(V(0, L * 0.1, 0)),
              c,
              40,
            ];
          },
          eye: () => {
            const c = h.base
              .clone()
              .addScaledVector(hd, L * p.head.eyeAt)
              .addScaledVector(hs, L * 0.2)
              .addScaledVector(h.up, L * p.head.skull * 0.22);
            return [
              c
                .clone()
                .addScaledVector(hs, L * 0.9)
                .addScaledVector(hd, L * 0.35),
              c,
              32,
            ];
          },
          chest: () => {
            const c = leg(many - 1)
              .hip.clone()
              .add(V(0, H * 0.03, 0));
            return [
              c
                .clone()
                .addScaledVector(left, H * 1.25)
                .addScaledVector(fwd, H * 0.9),
              c,
              45,
            ];
          },
          hip: () => {
            const c = leg(0)
              .hip.clone()
              .add(V(0, -H * 0.06, 0));
            return [
              c
                .clone()
                .addScaledVector(left, H * 1.35)
                .addScaledVector(fwd, -H * 0.55),
              c,
              45,
            ];
          },
          foot: () => {
            const l = leg(many - 1),
              c = l.ball.clone().lerp(l.ankle, 0.35);
            return [
              c
                .clone()
                .addScaledVector(left, H * 0.75)
                .addScaledVector(fwd, H * 0.6)
                .add(V(0, H * 0.3, 0)),
              c,
              40,
            ];
          },
          back: () => {
            const c = first.clone().lerp(last, 0.5);
            return [
              c
                .clone()
                .addScaledVector(left, H * 0.9)
                .addScaledVector(fwd, H * 0.3)
                .add(V(0, H * 0.75, 0)),
              c,
              50,
            ];
          },
        } as Record<string, () => [Vector3, Vector3, number]>
      )[view];
      const [eye, at, fov] = see();
      eye.y = Math.max(eye.y, world.ground.height(eye.x, eye.z) + 0.12);
      camera.position.copy(eye);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.lookAt(at);
      camera.updateMatrixWorld();
      a.detail(eye, (2 * Math.tan((fov * Math.PI) / 360)) / renderer.domElement.height, 1);
      a.shade.visible = a.mesh.visible = true;
      for (const e of a.eyes) e.visible = true;
      world.update(1 / 60, camera, a.focus, a.size * 1.4 + 2);
      parts.tool.update(1 / 60, {});
      renderer.render(scene, camera);
    }, view);
    await snap(page, `${out}/${f}-${view}.jpg`, 92);
    console.log(f, view, Date.now() - t0, 'ms');
  }
}
console.log('errors', errors.length, errors[0] ?? '');
await close();
process.exit(0);
