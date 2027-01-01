import { mkdirSync } from 'node:fs';
import { open, snap } from '../film/browser.ts';
const [out, ...n] = process.argv.slice(2),
  spots: [x: number, z: number][] = [];
for (let i = 0; i < n.length; i += 2) spots.push([+n[i], +n[i + 1]]);
mkdirSync(out, { recursive: true });
const { page, close } = await open('?film&quality=1', { width: 960, height: 540 });
for (const [x, z] of spots)
  for (let a = 0; a < 8; a++) {
    await page.evaluate(
      ([x, z, h]) => {
        const y = film.ground.height(x, z) + 1.68,
          v = new film.T.Vector3(x + Math.sin(h) * 8, y - 0.5, z + Math.cos(h) * 8);
        film.look([x, y, z], [v.x, y - 0.6, v.z], 65);
        film.world.update(1 / 60, film.camera, v, 20);
        film.renderer.render(film.scene, film.camera);
      },
      [x, z, (a * Math.PI) / 4],
    );
    await snap(page, `${out}/${x}_${z}_${a}.jpg`);
  }
await close();
process.exit(0);
