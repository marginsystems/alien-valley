import { mkdirSync } from 'node:fs';
import { open, snap } from '../../film/browser.ts';
import { VIEWS } from './views.ts';

const [out = 'shots/game', names = 'ramp,left,nose', quality = '1', width = '960', height = '600'] =
  process.argv.slice(2);
mkdirSync(out, { recursive: true });
const started = Date.now();
const { page, close } = await open(`?play&mute&quality=${quality}`, { width: Number(width), height: Number(height) });
console.log('loaded', Date.now() - started, 'ms');
await page.waitForFunction(() => window.parts.opening.cabin !== null, null, { timeout: 240_000 });
for (const name of names.split(',')) {
  await page.evaluate((shot) => {
    const { camera, scene, renderer, world, opening, T } = window.parts;
    camera.fov = shot.fov ?? 64;
    camera.updateProjectionMatrix();
    camera.position.fromArray(shot.eye);
    camera.lookAt(new T.Vector3().fromArray(shot.target));
    camera.updateMatrixWorld();
    for (let i = 0; i < 3; i++) {
      world.update(1 / 60, camera);
      opening.view(camera, 1 / 30);
    }
    renderer.render(scene, camera);
  }, VIEWS[name]);
  await snap(page, `${out}/${name}.jpg`);
  console.log(name, Date.now() - started, 'ms');
}
await close();
process.exit(0);
