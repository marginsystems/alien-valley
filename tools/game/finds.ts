import { mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import type { Kind, Resident } from '../../src/game/types.ts';
import { open, snap } from '../film/browser.ts';
const [out = 'shots/finds', width = 960, valley = 1] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, errors, close } = await open(`?play&quality=1&valley=${valley}`, {
  width: +width,
  height: Math.round(((width as number) * 9) / 16),
});
await page.evaluate(() => {
  const g = game(),
    f = g.finds;
  g.ready = true;
  g.begin();
  g.next = 1e9;
  g.turning = 0;
  g.empty();
  f.lay(1);
  f.lay(2);
  window.idle = () => ({ x: 0, z: 0, turnX: 0, turnY: 0, hits: [] });
  window.at = (o, far, side) => {
    const p = g.player,
      s = g.world.sun.direction,
      a = Math.atan2(s.x, s.z) + side,
      x = o.middle.x + Math.sin(a) * far,
      z = o.middle.z + Math.cos(a) * far;
    p.pos.set(x, g.solid.height(x, z), z);
    p.y = p.pos.y;
    p.look();
    g.advance(1 / 60, idle());
    p.yaw = Math.atan2(o.middle.x - p.eye.x, o.middle.z - p.eye.z);
    p.pitch = Math.atan2(o.middle.y - p.eye.y, Math.hypot(o.middle.x - p.eye.x, o.middle.z - p.eye.z));
    for (let i = 0; i < 20; i++) g.advance(1 / 60, idle());
  };
});
const list = await page.evaluate(() =>
  game().finds.list.map((o) => `${o.kind.form} ${o.name} at ${o.at.x.toFixed(1)}, ${o.at.z.toFixed(1)}`),
);
console.log(list.join('\n'));
for (let i = 0; i < list.length; i++) {
  await page.evaluate((i) => {
    const o = game().finds.list[i];
    at(o, 1.5, 0.9);
    step(1 / 60, idle());
  }, i);
  await page.screenshot({ path: `${out}/${i}-far.jpg`, type: 'jpeg', quality: 90, timeout: 240000 });
  await page.evaluate((i) => {
    const g = game(),
      o = g.finds.list[i],
      c = parts.camera,
      s = g.world.sun.direction,
      a = Math.atan2(s.x, s.z) + 0.8,
      e = { p: c.position.clone(), q: c.quaternion.clone(), f: c.fov };
    const aim = g.player.aim;
    g.player.aim = () => {
      c.position.set(o.middle.x + Math.sin(a) * 0.42, o.middle.y + 0.26, o.middle.z + Math.cos(a) * 0.42);
      c.fov = 38;
      c.updateProjectionMatrix();
      c.lookAt(o.middle);
      c.updateMatrixWorld();
    };
    parts.tool.group && (parts.tool.group.visible = false);
    g.draw(1 / 60);
    g.player.aim = aim;
    window.back = () => {
      c.fov = e.f;
      c.updateProjectionMatrix();
      parts.tool.group && (parts.tool.group.visible = true);
    };
  }, i);
  await snap(page, `${out}/${i}-near.jpg`);
  await page.evaluate(() => back());
}
const paper = await page.evaluate(() => {
  const g = game(),
    all = document.createElement('canvas');
  all.width = 1440;
  all.height = 900;
  const c = all.getContext('2d')!;
  g.finds.list.forEach((o, i) => {
    const p = g.finds.page(o, {
      renderer: g.renderer!,
      scene: g.scene,
      sun: g.world.sun.direction,
      draw: (q) => g.renderer!.render(g.scene, q),
    });
    c.drawImage(p, (i % 4) * 360, Math.floor(i / 4) * 450, 360, 225);
  });
  return all.toDataURL('image/jpeg', 0.9);
});
await writeFile(`${out}/paper.jpg`, Buffer.from(paper.split(',')[1], 'base64'));
for (const [k, n] of [
  [0, 1],
  [1, 14],
  [2, 40],
  [3, 24],
]) {
  await page.evaluate(
    ([k, n]) => {
      const g = game(),
        o = g.finds.list[0];
      if (!k) {
        at(o, 1.4, 0.7);
        step(1 / 60, { ...idle(), hits: ['KeyE'] });
      }
      for (let i = 0; i < n; i++) {
        g.advance(1 / 60, idle());
        if (i < n - 1) {
          g.player.aim(parts.camera);
          parts.camera.updateMatrixWorld();
          g.finds.draw(1 / 60, parts.camera);
        }
      }
      g.draw(1 / 60);
    },
    [k, n],
  );
  await page.screenshot({ path: `${out}/take-${k}.jpg`, type: 'jpeg', quality: 90, timeout: 240000 });
}
await page.evaluate(() => {
  const g = game();
  for (const o of g.finds.list) {
    o.state = 'carried';
    o.t = 3;
    o.from = o.mesh.position.clone();
  }
  g.player.place(g.pod.stand, -0.18);
  for (let i = 0; i < 240; i++) {
    g.advance(1 / 60, idle());
    g.player.aim(parts.camera);
    parts.camera.updateMatrixWorld();
    g.finds.draw(1 / 60, parts.camera);
  }
});
for (const [name, yaw, pitch] of [
  ['ledge', 0, -0.18],
  ['ledge-left', 0.45, -0.3],
  ['ledge-right', -0.45, -0.3],
] as const) {
  await page.evaluate(
    ([yaw, pitch]) => {
      const g = game(),
        p = g.player;
      p.yaw = g.pod.stand.heading + yaw;
      p.pitch = pitch;
      step(1 / 60, idle());
    },
    [yaw, pitch],
  );
  await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 90, timeout: 240000 });
}
await page.evaluate(() => {
  const g = game(),
    f = (k: Kind, a: Resident) => {
      g.world.weather?.still();
      const p = parts.plate(a, {
        renderer: g.renderer!,
        scene: g.scene,
        sun: g.world.sun.direction,
        draw: (c) => g.renderer!.render(g.scene, c),
      });
      g.found.set(k, { page: p, at: 0 });
      g.stored.add(k);
      g.known.add(k);
    };
  for (const k of g.valley.species.slice(0, 5)) {
    const m = g.born(k, { x: g.home.x, z: g.home.z - 60, heading: 1 }, { herd: null });
    if (m) {
      f(k, m);
      m.dispose();
    }
  }
  for (const o of g.finds.list.slice(0, 7))
    o.page = g.finds.page(o, {
      renderer: g.renderer!,
      scene: g.scene,
      sun: g.world.sun.direction,
      draw: (c) => g.renderer!.render(g.scene, c),
    });
  step(1 / 60, { ...idle(), hits: ['Tab'] });
  for (let i = 0; i < 90; i++) g.advance(1 / 60, idle());
  step(1 / 60, idle());
});
await page.screenshot({ path: `${out}/guide.jpg`, type: 'jpeg', quality: 90, timeout: 240000 });
console.log('errors', errors.length, errors.slice(0, 3));
await close();
process.exit(0);
