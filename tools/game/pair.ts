import { mkdirSync } from 'node:fs';
import type { Page } from 'playwright';
import { spawn } from 'node:child_process';
import type { Keys } from '../../src/game/types.ts';
import { open, snap, type Opened } from '../film/browser.ts';
type Want = Partial<Keys>;
const [out = 'shots/pair', width = 960, height = 540] = process.argv.slice(2),
  relay = 'ws://127.0.0.1:8798/v1/alien-valley';
mkdirSync(out, { recursive: true });
const server = spawn('node', [process.env.RELAY ?? 'src/main.ts'], {
  cwd: '.relay',
  env: { ...process.env, OWA_RT_DEV: '1', OWA_RT_CONFIG: 'config/dev.json' },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let log = '';
for (const s of [server.stdout, server.stderr])
  s.on('data', (d: Buffer) => {
    log += d;
  });
await new Promise((r) => setTimeout(r, 1500));
let bad = 0;
const check = (name: string, ok: unknown, more = '') => {
  if (!ok) bad++;
  console.log(ok ? 'ok  ' : 'BAD ', name, more);
};
const at = (name: string) =>
    open(`?play&relay=${encodeURIComponent(relay)}&name=${name}`, { width: +width, height: +height }),
  t0 = Date.now(),
  secs = () => ((Date.now() - t0) / 1000).toFixed(0) + ' s';
const both = async () => {
    const first = at('Mara');
    first.catch(() => {});
    await new Promise((r) => setTimeout(r, 12000));
    return Promise.all([first, at('Juno')]);
  },
  [a, b] = await both().catch((e: unknown) => {
    console.log('BAD  did not load:', String(e).slice(0, 400), log.slice(-400));
    server.kill();
    process.exit(1);
  }),
  marks = (p: Page) => p.evaluate(() => window.marks.join(', '));
console.log('both in', secs());
console.log(await marks(a.page));
console.log(await marks(b.page));
async function run(s: number, wa: Want = {}, wb: Want = {}, fps = 10) {
  const both = [
    [a.page, wa],
    [b.page, wb],
  ] as const;
  for (let i = 0; i < s * fps; i++) {
    const t = Date.now();
    await Promise.all(
      both.map(([p, w]) =>
        p.evaluate(
          ([w, dt]) => {
            const { hits = [], ...rest } = w;
            for (let k = 0; k < 2; k++)
              game().advance(dt / 2, { x: 0, z: 0, turnX: 0, turnY: 0, ...rest, hits: k ? [] : hits });
          },
          [i ? { ...w, hits: [] } : w, 1 / fps] as const,
        ),
      ),
    );
    await new Promise((r) => setTimeout(r, Math.max(0, 1000 / fps - (Date.now() - t))));
  }
}
const shot = async (who: Opened, name: string, ui = false) => {
  await who.page.evaluate(() => {
    const g = game(),
      n = { x: 0, z: 0, turnX: 0, turnY: 0, hits: [] };
    for (let i = 0; i < 9; i++) {
      g.advance(0.02, n);
      g.draw(0.1);
    }
    g.advance(0.02, n);
    g.draw(1 / 60);
  });
  await (ui
    ? who.page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 88, timeout: 240000 })
    : snap(who.page, `${out}/${name}.jpg`));
};
const look = (who: Opened, x: number, z: number, y = 1.2) =>
  who.page.evaluate(
    ([x, z, y]) => {
      const p = game().player,
        h = parts.world.ground.height(x, z) + y;
      p.yaw = Math.atan2(x - p.pos.x, z - p.pos.z);
      p.pitch = Math.atan2(h - p.eye.y, Math.hypot(x - p.pos.x, z - p.pos.z));
    },
    [x, z, y],
  );
const put = (who: Opened, x: number, z: number) =>
  who.page.evaluate(
    ([x, z]) => {
      const g = game();
      g.player.place({ x, z, heading: 0 });
    },
    [x, z],
  );
const see = (who: Opened) =>
  who.page.evaluate(() => {
    const g = game(),
      n = parts.net;
    return {
      leads: n.leads,
      live: parts.room.live,
      minds: Object.fromEntries(
        [...g.minds, ...g.passers].map((m): [number, [x: number, z: number, name: string]] => [
          m.id,
          [m.w.x, m.w.z, m.kind.name],
        ]),
      ),
      others: n.out.map((o) => ({ name: o.name, at: o.at && [o.at.x, o.at.y, o.at.z], seat: o.body!.seat })),
      me: g.player.pos.toArray(),
      seat: g.seat,
      rides: g.rides.map((r) => [...r.pos.toArray(), r.yaw, r.speed]),
      names: [...document.querySelectorAll<HTMLElement>('#names > div')].map(
        (d) => d.textContent + ' ' + d.style.opacity,
      ),
    };
  });
type Seen = Awaited<ReturnType<typeof see>>;
const apart = (x: Seen, y: Seen) => {
  const d = Object.keys(x.minds)
    .filter((k) => y.minds[k])
    .map((k) => Math.hypot(x.minds[k][0] - y.minds[k][0], x.minds[k][1] - y.minds[k][1]))
    .sort((p, q) => p - q);
  return {
    same: d.length,
    all: Object.keys(x.minds).length,
    other: Object.keys(y.minds).length,
    mid: d[d.length >> 1]?.toFixed(2),
    worst: d.at(-1)?.toFixed(2),
  };
};
try {
  let [x, y] = [await see(a), await see(b)];
  check('both are in the room', x.live && y.live);
  console.log('animals at the start', JSON.stringify(apart(x, y)));
  for (const p of [a, b])
    await p.page.evaluate(() => {
      const g = game();
      g.ready = true;
      g.begin();
    });
  await run(3);
  [x, y] = [await see(a), await see(b)];
  check('one of them leads, the other follows', x.leads !== y.leads);
  await put(a, 9, 36);
  await put(b, 12.5, 37.5);
  await run(2);
  await look(a, 12.5, 37.5);
  await look(b, 9, 36);
  await run(3);
  [x, y] = [await see(a), await see(b)];
  console.log('animals after a while', JSON.stringify(apart(x, y)));
  check('they have the same animals', apart(x, y).same === apart(x, y).all && apart(x, y).all === apart(x, y).other);
  check(
    'each sees the other where they are',
    x.others[0]?.at &&
      Math.hypot(x.others[0].at[0] - y.me[0], x.others[0].at[2] - y.me[2]) < 0.3 &&
      Math.hypot(y.others[0].at![0] - x.me[0], y.others[0].at![2] - x.me[2]) < 0.3,
    JSON.stringify([x.others, y.me, y.others, x.me]),
  );
  await shot(a, '1-a-sees-b', true);
  await shot(b, '1-b-sees-a', true);
  [x, y] = [await see(a), await see(b)];
  check(
    'names above their heads',
    /^Juno/.test(x.names[0]) && /^Mara/.test(y.names[0]) && +x.names[0].split(' ').at(-1)! > 0.3,
    JSON.stringify([x.names, y.names]),
  );
  await run(1.2, {}, { x: 1, z: 1 });
  await shot(a, '2-b-walks');
  await run(2, {}, { hits: ['KeyQ'] });
  await look(b, 9, 36);
  await shot(b, '3-heat-a');
  await run(1, {}, { hits: ['KeyQ'] });
  check('there is a crawler', x.rides.length > 0);
  if (x.rides.length) {
    const r = x.rides[0];
    for (const [p, d] of [
      [a, 3.4],
      [b, -3.4],
    ] as const)
      await put(p, r[0] + Math.cos(r[3]) * d, r[2] - Math.sin(r[3]) * d);
    await run(0.5);
    await look(a, r[0], r[2], 1.5);
    await look(b, r[0], r[2], 1.5);
    await run(0.4);
    await shot(a, '4-crawler');
    await run(0.6, { hits: ['KeyE'] });
    await run(0.6, {}, { hits: ['KeyE'] });
    [x, y] = [await see(a), await see(b)];
    check(
      'one drives, the other rides along',
      x.seat?.place === 0 && y.seat?.place === 1 && x.seat!.ride === y.seat.ride,
      JSON.stringify([x.seat, y.seat]),
    );
    await shot(b, '5-beside-the-driver');
    await run(4, { z: 1 });
    await run(3, { z: 1, x: 0.5 });
    [x, y] = [await see(a), await see(b)];
    const go = Math.hypot(x.rides[0][0] - r[0], x.rides[0][2] - r[2]);
    check('it has driven', go > 8, go.toFixed(1) + ' m');
    check(
      'for both it is in the same place',
      Math.hypot(x.rides[0][0] - y.rides[0][0], x.rides[0][2] - y.rides[0][2]) < 4,
      JSON.stringify([x.rides[0], y.rides[0]]),
    );
    await shot(a, '6-driver');
    await run(0.3, { z: 1, hits: ['KeyV'] });
    await run(1.5, { z: 1 });
    await shot(a, '7-chase');
    await run(4, { brake: true });
    await run(0.6, { hits: ['KeyE'] }, { hits: ['KeyE'] });
    [x, y] = [await see(a), await see(b)];
    check('both are out again', !x.seat && !y.seat);
    check(
      'parked in the same place',
      Math.hypot(x.rides[0][0] - y.rides[0][0], x.rides[0][2] - y.rides[0][2]) < 0.8,
      JSON.stringify([x.rides[0], y.rides[0]]),
    );
    await look(b, x.me[0], x.me[2]);
    await shot(b, '8-out');
  }
  await run(1);
  [x, y] = [await see(a), await see(b)];
  console.log('before the first one goes', JSON.stringify(apart(x, y)));
  await a.close();
  await new Promise((r) => setTimeout(r, 300));
  for (let i = 0; i < 30; i++) {
    await b.page.evaluate(() => {
      for (let k = 0; k < 2; k++) game().advance(0.05, { x: 0, z: 0, turnX: 0, turnY: 0, hits: [] });
    });
    await new Promise((r) => setTimeout(r, 100));
  }
  y = await see(b);
  check(
    'when the first one goes, the second takes over the animals',
    y.leads && Object.keys(x.minds).every((k) => y.minds[k]),
    Object.keys(y.minds).length +
      ' of ' +
      Object.keys(x.minds).length +
      '. Missing: ' +
      Object.entries(x.minds)
        .filter(([k]) => !y.minds[k])
        .map(([k, m]) => k + ' ' + m[2])
        .join(', '),
  );
  check(
    'no errors on either page',
    !a.errors.length && !b.errors.length,
    [...a.errors, ...b.errors].slice(0, 3).join(' | ').slice(0, 600),
  );
} catch (e) {
  bad++;
  console.log('BAD  stopped:', String(e).slice(0, 800));
}
console.log(log.split('\n').slice(-6).join('\n'));
await b.close().catch(() => {});
server.kill();
console.log(bad ? bad + ' bad' : 'all good', secs());
process.exit(bad ? 1 : 0);
