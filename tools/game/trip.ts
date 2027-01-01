import { mkdirSync } from 'node:fs';
import type { Game } from '../../src/game/game.ts';
import type { Keys } from '../../src/game/types.ts';
import { open } from '../film/browser.ts';
const [out = 'shots/trip', place = 4, width = 960, height = 540] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, errors, close } = await open('?play&quality=1', { width: +width, height: +height });
let bad = 0;
const check = (name: string, ok: unknown, more = '') => {
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'BAD ', name, more);
};
const go = (secs: number, want: Partial<Keys> = {}) =>
  page.evaluate(
    ([secs, w]) => {
      const n = Math.round(secs * 30);
      for (let i = 0; i < n; i++)
        game().advance(1 / 30, { x: 0, z: 0, turnX: 0, turnY: 0, ...w, hits: i ? [] : (w.hits ?? []) });
    },
    [secs, want] as const,
  );
const shot = async (name: string) => {
  await page.evaluate(() => {
    const g = game(),
      n = { x: 0, z: 0, turnX: 0, turnY: 0, hits: [] };
    for (let i = 0; i < 6; i++) {
      g.advance(0.02, n);
      g.draw(0.1);
    }
  });
  await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88, timeout: 240000 });
};
await page.evaluate(() => {
  const g = game();
  g.ready = true;
  g.begin();
  g.next = 9999;
  const r = g.rides[0];
  g.player.place({
    x: r.pos.x + Math.cos(r.yaw) * 3.2,
    z: r.pos.z - Math.sin(r.yaw) * 3.2,
    heading: r.yaw - Math.PI / 2,
  });
});
await go(1);
await go(0.8, { hits: ['KeyE'] });
check('at the wheel', await page.evaluate(() => game().seat?.place === 0));
const way = await page.evaluate(async (i) => {
  const g = game() as Game & { backing?: number },
    r = g.rides[0],
    s = g.far.spots[i],
    from = { x: r.pos.x, z: r.pos.z };
  let t = 0,
    top = 0,
    stuck = 0;
  for (; t < 150; t += 1 / 30) {
    const dx = s.x - r.pos.x,
      dz = s.z - r.pos.z,
      d = Math.hypot(dx, dz);
    if (d < 48) break;
    let a = Math.atan2(dx, dz) - r.yaw;
    a -= Math.PI * 2 * Math.round(a / Math.PI / 2);
    stuck = Math.abs(r.speed) < 0.4 ? stuck + 1 / 30 : 0;
    const back = stuck > 2.5 ? (g.backing = 2.2) : (g.backing = Math.max(0, (g.backing ?? 0) - 1 / 30));
    g.advance(1 / 30, {
      x: back > 0 ? 1 : Math.max(-1, Math.min(1, -a * 1.6)),
      z: back > 0 ? -1 : 1,
      turnX: 0,
      turnY: 0,
      hits: [],
    });
    top = Math.max(top, r.speed);
  }
  return {
    spot: [s.x, s.z],
    secs: +t.toFixed(1),
    top: +(top * 3.6).toFixed(0),
    from,
    at: [r.pos.x, r.pos.y, r.pos.z],
    left: Math.hypot(s.x - r.pos.x, s.z - r.pos.z),
    herd: g.minds.filter((m) => Math.hypot(m.w.x - s.x, m.w.z - s.z) < 75).map((m) => m.kind.form),
    all: g.minds.length,
  };
}, +place);
check('drove to a far place', way.left < 60, JSON.stringify(way));
check('a herd lives there', way.herd.length > 0);
await go(1, { brake: true });
await shot('1-seat');
await go(0.6, { hits: ['KeyV'] });
await shot('2-chase');
await go(1.5, { z: 1 });
await go(3, { hits: ['KeyE'] });
check('E at speed: it brakes, then one is out', await page.evaluate(() => !game().seat));
await page.evaluate(() => {
  const g = game(),
    p = g.player,
    m = g.minds
      .filter((m) => !m.kind.veiled)
      .sort((a, b) => Math.hypot(a.w.x - p.pos.x, a.w.z - p.pos.z) - Math.hypot(b.w.x - p.pos.x, b.w.z - p.pos.z))[0];
  p.yaw = Math.atan2(m.w.x - p.pos.x, m.w.z - p.pos.z);
  p.pitch = -0.03;
});
await go(0.5);
await shot('3-herd');
await go(2, { hits: ['KeyQ'] });
await shot('4-herd-heat');
await go(1, { hits: ['KeyQ'] });
await go(0.8, { hits: ['KeyE'] });
check('back in', await page.evaluate(() => !!game().seat));
await page.evaluate(() => {
  game().next = 0.1;
});
await go(40);
await shot('5-storm-comes');
const air: number[] = [];
let thick = 0;
for (let i = 0; i < 80; i++) {
  await go(1);
  const s = await page.evaluate(() => {
    const g = game(),
      p = g.player.pos;
    return {
      thick: g.storm.at(p.x, p.z),
      air: g.air,
      phase: g.storm.phase,
      faint: g.faint > 0,
      cover: g.cover,
      seat: !!g.seat,
    };
  });
  air.push(s.air);
  thick = Math.max(thick, s.thick);
  if (s.thick > 0.95 && !globalThis.once) {
    globalThis.once = true;
    await go(3);
    await shot('6-storm-cabin');
    console.log(JSON.stringify(s));
  }
  if (s.phase === 'calm') break;
}
check('the storm was here', thick > 0.9, thick.toFixed(2));
check('the cabin keeps the air', Math.min(...air) > 0.98, Math.min(...air).toFixed(2));
check('nobody fainted, still in the seat', await page.evaluate(() => !!game().seat && !(game().faint > 0)));
await go(2);
await shot('7-after');
check('no errors', !errors.length, errors.slice(0, 2).join(' | ').slice(0, 400));
console.log(bad ? bad + ' bad' : 'all good');
await close();
process.exit(bad ? 1 : 0);
