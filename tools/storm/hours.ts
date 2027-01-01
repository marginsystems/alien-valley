import { mkdirSync, writeFileSync } from 'node:fs';
import { open } from '../film/browser.ts';

const option = <D extends string | number>(k: string, d: D): string | D =>
    process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d,
  width = +option('width', 1280),
  out = 'shots/hours';
mkdirSync(out, { recursive: true });
const { page, errors, close } = await open(`?play&quality=${option('q', 1)}&valley=1`, {
  width,
  height: Math.round((width * 9) / 16),
});
await page.evaluate(() => {
  const g = game();
  g.ready = true;
  g.begin();
  for (let i = 0; i < 420; i++) g.advance(1 / 60, null);
  g.draw(1 / 60);
});
for (const hour of option('hours', '0,1,2').split(',').map(Number)) {
  const all = await page.evaluate(async (hour) => {
    const { world, camera, renderer, scene, T } = parts,
      g = game(),
      solid = world.ground,
      home = g.home,
      pictures: Record<string, string> = {};
    if (hour) {
      await world.prepareDay(hour);
      world.day(hour);
    } else world.clear();
    const at = new T.Vector3(),
      to = new T.Vector3(),
      focus = new T.Vector3();
    const take = (name: string, x: number, z: number, tx: number, tz: number, up = 1.7, ty = 1.2, fov = 65): void => {
      g.draw(1 / 60);
      camera.fov = fov;
      camera.updateProjectionMatrix();
      camera.position.copy(at.set(x, solid.base(x, z) + up, z));
      camera.lookAt(to.set(tx, solid.base(tx, tz) + ty, tz));
      camera.updateMatrixWorld();
      for (const { a } of g.minds) {
        a.detail(camera.position, (2 * Math.tan((fov * Math.PI) / 360)) / renderer.domElement.height, 1);
        a.mesh.visible = a.shade.visible = true;
        for (const e of a.eyes) e.visible = true;
      }
      const l = Math.hypot(tx - x, tz - z);
      focus.set(x + ((tx - x) / l) * 6, 0, z + ((tz - z) / l) * 6);
      focus.y = solid.height(focus.x, focus.z);
      world.update(0, camera, focus, 24);
      renderer.render(scene, camera);
      pictures[name] = renderer.domElement.toDataURL('image/jpeg', 0.92);
    };
    const s = Math.sin(home.heading),
      c = Math.cos(home.heading);
    take('door', home.x + s * 5, home.z + c * 5, home.x + s * 20, home.z + c * 20);
    take('pod', home.x + s * 9 + c * 6, home.z + c * 9 - s * 6, home.x, home.z);
    take('podback', home.x - s * 9 - c * 5, home.z - c * 9 + s * 5, home.x, home.z);
    take('inside', home.x - s * 0.4, home.z - c * 0.4, home.x + s * 6, home.z + c * 6, 2.05, 1.7);
    const near = [...g.minds].sort(
        (a, b) => Math.hypot(a.w.x - home.x, a.w.z - home.z) - Math.hypot(b.w.x - home.x, b.w.z - home.z),
      ),
      seen = new Set(),
      sun = world.sun.direction;
    for (const m of near) {
      if (seen.has(m.kind.form) || seen.size > 2) continue;
      seen.add(m.kind.form);
      const f = m.a.focus,
        r = m.a.size * 1.6 + 1.5,
        a = Math.atan2(sun.x, sun.z) + 2.3;
      take(m.kind.form, f.x + Math.sin(a) * r, f.z + Math.cos(a) * r, f.x, f.z, 1.5, f.y - solid.base(f.x, f.z), 50);
      const b = Math.atan2(sun.x, sun.z) + Math.PI - 0.6,
        far = r * 1.5;
      take(
        `${m.kind.form}_rim`,
        f.x + Math.sin(b) * far,
        f.z + Math.cos(b) * far,
        f.x,
        f.z,
        1.3,
        f.y - solid.base(f.x, f.z),
        34,
      );
    }
    return pictures;
  }, hour);
  for (const [name, p] of Object.entries(all))
    writeFileSync(`${out}/${name}_${hour}.jpg`, Buffer.from(p.split(',')[1], 'base64'));
  console.log('hour', hour, Object.keys(all).join(' '));
}
console.log('errors:', errors.length, errors.slice(0, 3));
await close();
process.exit(errors.length ? 1 : 0);
