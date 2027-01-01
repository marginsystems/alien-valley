import test from 'node:test';
import assert from 'node:assert/strict';
import type { Creature } from '../../src/animal/creature.ts';
import { Walker } from '../../src/animal/walker.ts';
import { grow } from '../../src/animal/genome.ts';
import { Herd } from '../../src/game/herd.ts';
import { Stalker, NEAR, FAR } from '../../src/heat/stalker.ts';
import { VEILED } from '../../src/heat/kinds.ts';
import type { Kind, You } from '../../src/game/types.ts';
import { valley } from '../../src/game/valley.ts';
import type { Ground, Point } from '../../src/world/types.ts';

const flat = {
  half: 200,
  height: () => 0,
  path: (k: number, p: Point) => {
    p.x = Math.sin(k * 6.2832) * 40;
    p.z = Math.cos(k * 6.2832) * 40;
    return p;
  },
} as Partial<Ground> as Ground;
function one(kind: Kind = VEILED[0], at = { x: 0, z: 30 }, seed = 3) {
  const walker = new Walker(kind.plan, flat, { ...at, heading: 1 }),
    a = { plan: kind.plan, walker, focus: walker.spine[0].p, size: kind.plan.height } as Creature,
    herd = new Herd(kind, flat, at, seed),
    m = new Stalker(a, herd, seed, 0);
  herd.members.push(m);
  return m;
}
const you = (o: Partial<You>): You => ({
  x: 0,
  y: 1.6,
  z: 0,
  vx: 0,
  vz: 0,
  speed: 0,
  crouch: 0,
  hidden: false,
  yaw: 0,
  heat: false,
  ...o,
});
function live(
  m: Stalker,
  seconds: number,
  visitor: (t: number) => You,
  each?: (t: number, y: You) => void,
  dt = 1 / 30,
) {
  for (let t = 0; t < seconds; t += dt) {
    const y = visitor(t);
    m.update(dt, y, null, [m]);
    m.w.update(dt);
    m.w.events.length = 0;
    each?.(t, y);
  }
}
const far = (m: Stalker, y: Point) => Math.hypot(m.w.x - y.x, m.w.z - y.z),
  wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

for (const [i, kind] of VEILED.entries())
  test(`kind ${i} comes, keeps its distance and ends up behind the visitor`, () => {
    const m = one(kind, { x: 6, z: 45 }),
      y = you({ yaw: Math.PI * 0.75 });
    let least = 99,
      most = 0,
      behind = 0,
      n = 0;
    live(
      m,
      150,
      () => y,
      (t) => {
        if (t < 70) return;
        const d = far(m, y);
        least = Math.min(least, d);
        most = Math.max(most, d);
        n++;
        if (Math.abs(wrap(Math.atan2(m.w.x - y.x, m.w.z - y.z) - y.yaw! - Math.PI)) < 0.9) behind++;
      },
    );
    assert.ok(least > NEAR - 2 && most < FAR + 3, `${least.toFixed(1)} to ${most.toFixed(1)} m`);
    assert.ok(behind / n > 0.8, `behind ${((behind / n) * 100).toFixed(0)} % of the time`);
  });

test('it freezes when looked at and holds on for a moment', () => {
  const m = one(VEILED[0], { x: 14, z: -12 });
  let yaw = Math.PI,
    t0 = 0;
  live(m, 6, () => you({ yaw: Math.atan2(-14, 12) }));
  const face = () => Math.atan2(m.w.x, m.w.z);
  live(m, 2.5, () => you({ yaw: (yaw = face()) }));
  assert.equal(m.do, 'freeze');
  const x = m.w.x,
    z = m.w.z;
  live(m, 4, () => you({ yaw }));
  assert.ok(Math.hypot(m.w.x - x, m.w.z - z) < 0.12, 'it moved while looked at');
  live(m, 0.3, () => you({ yaw: yaw + Math.PI }));
  assert.equal(m.do, 'freeze');
  live(
    m,
    3,
    () => you({ yaw: yaw + Math.PI }),
    (t) => {
      if (m.do !== 'freeze' && !t0) t0 = t;
    },
  );
  assert.ok(t0 > 0 && t0 < 2.4, `thaws after ${t0}`);
});

test('it slips off from somebody who runs at it, and comes back', () => {
  const m = one(VEILED[0], { x: 0, z: 14 }),
    y = you({ yaw: 0 });
  let slipped = false,
    least = 99;
  live(
    m,
    5,
    () => {
      const l = far(m, y),
        vx = ((m.w.x - y.x) / l) * 4.5,
        vz = ((m.w.z - y.z) / l) * 4.5;
      Object.assign(y, { x: y.x + vx / 30, z: y.z + vz / 30, vx, vz, speed: 4.5, yaw: Math.atan2(vx, vz) });
      return y;
    },
    () => {
      slipped ||= m.do === 'slip';
      least = Math.min(least, far(m, y));
    },
  );
  assert.ok(slipped);
  assert.ok(least > 0.8, `run over at ${least.toFixed(1)} m`);
  Object.assign(y, { vx: 0, vz: 0, speed: 0 });
  live(m, 60, () => y);
  assert.ok(far(m, y) < FAR + 6 && far(m, y) > NEAR - 3, `${far(m, y).toFixed(1)} m`);
});

test('it comes close only to somebody who stands still with the heat view on, and leaves again', () => {
  const run = (heat: boolean) => {
    const m = one(VEILED[0], { x: 0, z: 18 }),
      y = you({ heat, yaw: 0 });
    let least = 99,
      visits = 0,
      was = '';
    live(
      m,
      90,
      () => y,
      () => {
        least = Math.min(least, far(m, y));
        if (m.do === 'visit' && was !== 'visit') visits++;
        was = m.do;
      },
    );
    return { least, visits, end: far(m, y) };
  };
  const warm = run(true),
    plain = run(false);
  assert.ok(warm.least < 3.6 && warm.least > 1.2, `came to ${warm.least.toFixed(1)} m`);
  assert.ok(warm.visits >= 1 && warm.visits <= 3, `${warm.visits} visits`);
  assert.ok(plain.visits === 0 && plain.least > 9, `${plain.least.toFixed(1)} m without the heat view`);
});

test('only one of them dares to come at a time', () => {
  const herd = [
      one(VEILED[0], { x: 0, z: 18 }, 3),
      one(VEILED[0], { x: 14, z: -9 }, 4),
      one(VEILED[1], { x: -16, z: 3 }, 5),
    ],
    y = you({ heat: true, yaw: 0 });
  const came = new Set<Stalker>();
  let most = 0;
  for (let t = 0; t < 120; t += 1 / 30) {
    for (const m of herd) {
      m.update(1 / 30, y, null, herd);
      m.w.update(1 / 30);
      m.w.events.length = 0;
    }
    const near = herd.filter((m) => m.do === 'visit');
    most = Math.max(most, near.length);
    for (const m of near) came.add(m);
  }
  assert.equal(most, 1);
  assert.ok(came.size >= 1);
});

test('chance comes from the seed only', () => {
  const path = (seed: number) => {
    const m = one(VEILED[1], { x: 3, z: 40 }, seed);
    live(m, 40, (t) => you({ x: Math.sin(t * 0.2) * 5, yaw: t * 0.1 }));
    return [m.w.x, m.w.z, m.do];
  };
  assert.deepEqual(path(5), path(5));
  assert.notDeepEqual(path(5), path(6));
});

test('it copes without a visitor, a gaze, a storm to run from, and never hurts anybody', () => {
  const m = one();
  m.onHit = () => assert.fail('it hit somebody');
  for (const y of [
    null,
    { x: 0, y: 1.6, z: 0, vx: 0, vz: 0, speed: 0, crouch: 0, hidden: true },
    you({ yaw: undefined }),
  ])
    for (let i = 0; i < 300; i++) {
      m.update(1 / 30, y, i % 2 ? { stay: true } : { x: 0, z: 1 }, [m]);
      m.w.update(1 / 30);
      m.w.events.length = 0;
    }
  for (const v of [m.w.x, m.w.z, m.fear, m.w.want.speed, m.w.want.turn]) assert.ok(Number.isFinite(v));
  assert.equal(m.w.free ?? false, false);
});

test('the two kinds are built like none of the eight and look like entries of the valley', () => {
  const eight = valley(1).species;
  for (const k of VEILED) {
    for (const key of [
      'form',
      'seed',
      'plan',
      'name',
      'wave',
      'many',
      'calm',
      'slow',
      'fast',
      'mood',
      'index',
    ] as const)
      assert.ok(k[key] !== undefined, key);
    assert.ok(k.veiled && k.mind === Stalker);
    assert.equal(k.plan.skin.kind, 'smooth');
    assert.equal(grow(k.seed, k.wish).name, k.name);
    assert.ok(
      !eight.some(
        (e) =>
          e.name === k.name || (e.form === k.form && Math.abs(e.plan.height - k.plan.height) < k.plan.height * 0.3),
      ),
      `${k.form} is too close to one of the eight`,
    );
  }
});
