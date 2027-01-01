import { mkdirSync, readFileSync } from 'node:fs';
import { open, snap } from '../film/browser.ts';
import { openGround, type GroundInfo } from '../../src/world/ground.ts';
import { sandPaths } from '../../src/animal/burrow.ts';
import type { Coated } from '../../src/animal/types.ts';

interface Take {
  name: string;
  time: number;
  hour: number;
  before: boolean;
  turn: number;
}

const [out = 'shots/sandworms', root = 'dist', valley = '1', size = '1280', quality = '1'] = process.argv.slice(2);
const file = (name: string) => readFileSync(new URL('../../public/world/' + name, import.meta.url));
const ground = openGround({
  top: file('top.bin'),
  info: JSON.parse(String(file('top.json'))) as GroundInfo,
});
const [first, second] = sandPaths(+valley, ground).events;
const dive = 11 + first.length / first.speed,
  crest = 11 + (0.55 * first.length) / first.speed;
const look = 11 + second.start + (0.53 * second.length) / second.speed;

async function frame({ name, time, hour, before, turn }: Take) {
  const g = game(),
    { world, camera, heat, renderer, T, scene } = parts;
  if (world.today !== hour) {
    await world.prepareDay(hour);
    world.day(hour);
  }
  if (world.today !== hour) throw Error('Wrong hour');
  g.wildlife!.update(0, { live: true, turn, clock: time });
  const worms = g.wildlife!.animals.filter((a) => a.plan.form === 'sandworm');
  const active = worms.filter((a) => a.mesh.visible),
    a = active[0];
  if (active.length !== (name === 'dust' ? 0 : 1)) throw Error('Bad crossing');
  if (a && a !== worms[name === 'young' ? 1 : 0]) throw Error('Wrong worm');
  if (before) {
    for (const worm of worms) worm.mesh.visible = false;
    scene.traverse((o) => {
      if (o.name === 'sand spray' || o.name === 'displaced sand') o.visible = false;
    });
  }
  if (name === 'door' || name === 'heat') {
    if (name === 'heat') g.player.place({ x: 20, z: 29, heading: 1.35 }, 0.15);
    else g.player.pitch = 0.12;
    g.player.compose(1 / 60);
    g.lookWarm(name === 'heat');
    g.draw(0.5);
  } else {
    const v = (x?: number, y?: number, z?: number) => new T.Vector3(x, y, z);
    let at = v(90, 18, 48),
      from = v(16, 4, 43),
      lens = 51;
    if (name === 'dust' || name === 'rise') {
      at = v(103, name === 'dust' ? 2 : 7, 12);
      from = v(70, 3, -5);
      lens = 45;
    } else if (name === 'dive' || name === 'tail') {
      at = v(80, name === 'dive' ? 9 : 6, 82);
      from = v(43, 4, 94);
      lens = 46;
    } else if (name === 'eye') {
      const eye = a.eyes[0].matrix;
      at = v().setFromMatrixPosition(eye);
      from = at
        .clone()
        .addScaledVector(v().setFromMatrixColumn(eye, 2).normalize(), 3.4)
        .addScaledVector(a.walker.head.dir, 1);
      lens = 49;
    } else if (name === 'mouth' || name === 'young') {
      const { base, dir } = a.walker.head,
        young = name === 'young';
      at = base.clone().addScaledVector(dir, 4 * (a.plan as Coated & { scale: number }).scale);
      const side = v(-dir.z, 0, dir.x).normalize();
      from = at
        .clone()
        .addScaledVector(dir, young ? 17 : 22)
        .addScaledVector(side, young ? 22 : 6);
      from.y += young ? 7 : 2;
      lens = young ? 43 : 46;
    }
    camera.position.copy(from);
    camera.lookAt(at);
    camera.fov = lens;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    world.update(1 / 60, camera, at, 45);
    heat!.on = false;
    heat!.render(0.5, { ...g.warmth(), eye: from });
  }
  if (renderer.getContext().isContextLost()) throw Error('Lost context');
}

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
      const group = g.wildlife!.animals;
      const worms = group.filter((a) => a.plan.form === 'sandworm');
      if (group.length !== 8 || worms.length !== 3 || worms.some((a) => a.mesh.geometry !== worms[0].mesh.geometry))
        throw Error('Missing shared body');
      if (group.some((a) => !g.warmth().animals.includes(a)) || g.valley.species.length !== 8)
        throw Error('Heat or scanner mismatch');
      const grow = performance.now() - start;
      for (let i = 0; i < 180; i++) {
        g.advance(1 / 30, { x: 0, z: i > 31 && i < 150 ? 1 : 0, turnX: 0, turnY: 0, hits: [] });
      }
      return { count: worms.length, grow, triangles: worms[0].mesh.geometry.index!.count / 3 };
    },
    { width, height },
  );
  console.log('Orren', valley, startup);
  let turn = 0;
  async function take(name: string, time: number, hour = 0, compare = false) {
    for (const before of compare ? [true, false] : [false]) {
      await page.evaluate(frame, { name, time, hour, before, turn: ++turn });
      await snap(page, `${out}/${valley}-${name}-${hour}${before ? '-before' : ''}.jpg`, 95);
      if (errors.length) throw Error(errors[0]);
    }
    console.log(name, hour, time.toFixed(2));
  }
  const compare = valley === '1';
  await take('door', crest, 0, compare);
  await take('heat', dive - 1.45, 0, compare);
  await page.evaluate(() => {
    const g = game();
    g.lookWarm(false);
    g.empty();
    if (parts.tool.group) parts.tool.group.visible = false;
  });
  await take('dust', 9.98, 0, compare);
  await take('rise', 11.84, 0, compare);
  for (const hour of [0, 1, 2]) {
    await take('arch', dive - 0.43, hour, compare && hour === 2);
    await take('eye', crest, hour);
    await take('mouth', crest, hour, compare && hour === 1);
    if (hour === 1) {
      await take('dive', dive + 0.74, hour, compare);
      await take('tail', dive + 5.1, hour);
      await take('young', look, hour, compare);
    }
  }
  await page.evaluate(() => {
    const g = game(),
      animals = g.wildlife!.animals.slice();
    g.gone = true;
    g.empty();
    if (animals.some((a) => a.group.parent) || g.wildlife!.animals.length) throw Error('Old valley kept wildlife');
    for (const name of ['sand spray', 'displaced sand'])
      if (parts.scene.getObjectByName(name)) throw Error('Sand left behind');
  });
  if (errors.length) throw Error(errors[0]);
} finally {
  await close();
}
