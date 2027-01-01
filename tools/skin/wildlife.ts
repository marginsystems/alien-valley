import { mkdirSync } from 'node:fs';
import { open, snap } from '../film/browser.ts';

const [out = 'shots/sky', root = 'dist', valley = '1', size = '1280', quality = '1'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, close, errors } = await open(`?mute&play&quality=${quality}&valley=${valley}`, {
  root,
  width: 320,
  height: 180,
});
try {
  const width = +size,
    height = Math.round((width * 9) / 16);
  await page.setViewportSize({ width, height });
  const startup = await page.evaluate(
    async ({ width, height }) => {
      const g = game(),
        { renderer } = parts;
      renderer.setSize(width, height, false);
      if (g.wildlife) throw Error('Wildlife grew before play');
      const start = performance.now();
      g.begin();
      await g.wildlife!.ready;
      const flock = g.wildlife!.animals.filter((a) => a.plan.form === 'flier');
      if (flock.length !== 5 || new Set(flock.map((a) => a.mesh.geometry)).size !== 1)
        throw Error('Expected one body and five birds');
      if (flock.some((a) => !g.warmth().animals.includes(a)) || g.valley.species.length !== 8)
        throw Error('Heat or scanner mismatch');
      const grow = performance.now() - start;
      for (let i = 0; i < 180; i++) {
        g.advance(1 / 30, { x: 0, z: i > 31 && i < 150 ? 1 : 0, turnX: 0, turnY: 0, hits: [] });
      }
      g.draw(1 / 60);
      return {
        flock: flock.length,
        grow,
        eye: g.player.eye.toArray(),
        lead: flock[0].focus.toArray(),
        triangles: flock[0].mesh.geometry.index!.count / 3,
      };
    },
    { width, height },
  );
  console.log('entry', startup);
  const save = (name: string) => snap(page, `${out}/${valley}-${name}.jpg`, 95);
  await save('door');
  await page.evaluate(() => {
    const g = game();
    for (const a of g.wildlife!.animals) if (a.plan.form === 'flier') a.group.visible = false;
    g.draw(0);
  });
  await save('door-before');
  await page.evaluate(() => {
    const g = game();
    g.player.place({ x: 20, z: 29, heading: 0.73 }, 0.34);
    g.player.compose(1 / 60);
    g.draw(1 / 60);
  });
  await save('pan-before');
  await page.evaluate(() => {
    const g = game();
    for (const a of g.wildlife!.animals) if (a.plan.form === 'flier') a.group.visible = true;
    g.draw(0);
  });
  await save('pan');
  await page.evaluate(() => {
    const g = game();
    g.empty();
    parts.tool.stow?.(true);
  });
  for (const [turn, [name, time, hour]] of [
    ['flight', 4.4, 0],
    ['flight-wide', 8, 0],
    ['flight-detail', 4.86, 1],
    ['flight-bank', 17.28, 2],
    ['flight-low', 24, 2],
    ['flight-heat', 8, 2],
  ].entries() as Iterable<[number, [string, number, number]]>) {
    await page.evaluate(
      async ({ name, time, hour, turn }) => {
        const g = game(),
          { world, renderer, camera, heat, T } = parts;
        if (world.today !== hour) {
          await world.prepareDay(hour);
          world.day(hour);
        }
        g.wildlife!.update(0, { live: true, clock: time, turn });
        const a = g.wildlife!.animals.find((a) => a.plan.form === 'flier')!,
          at = a.focus.clone(),
          forward = a.walker.head.dir;
        const right = new T.Vector3(forward.z, 0, -forward.x).normalize();
        const wide = name.endsWith('wide') || name.endsWith('heat'),
          low = name.endsWith('low'),
          close = name.endsWith('detail');
        at.addScaledVector(forward, wide ? -4 : close ? 0.32 : 0);
        const d = wide ? 19 : close ? 1.4 : 4.5;
        camera.position
          .copy(at)
          .addScaledVector(forward, d * (low ? -0.93 : 0.87))
          .addScaledVector(right, d * 0.48);
        camera.position.y += d * (low ? -0.47 : wide ? -0.18 : close ? 0.08 : 0.32);
        camera.lookAt(at);
        camera.fov = wide ? 47 : close ? 29 : 32;
        camera.updateProjectionMatrix();
        camera.updateMatrixWorld();
        world.update(1 / 60, camera, a.focus, 14);
        heat!.on = name.endsWith('heat');
        heat!.render(0.5, { ...g.warmth(), eye: camera.position });
        if (renderer.getContext().isContextLost()) throw Error('Lost context');
      },
      { name, time, hour, turn },
    );
    await save(name);
    console.log(name);
  }
  await page.evaluate(() => {
    const g = game(),
      animals = g.wildlife!.animals.slice();
    g.gone = true;
    g.empty();
    if (animals.some((a) => a.group.parent) || g.wildlife!.animals.length) throw Error('Old valley kept wildlife');
  });
  if (errors.length) throw Error(errors[0]);
} finally {
  await close();
}
