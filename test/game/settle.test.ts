import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Vector3 } from 'three';
import { openGround } from '../../src/world/ground.ts';
import { Walker } from '../../src/animal/walker.ts';
import { Herd } from '../../src/game/herd.ts';
import { valley } from '../../src/game/valley.ts';
import { steer } from '../../src/net/steer.ts';
import { Together } from '../../src/net/together.ts';
import type { Creature } from '../../src/animal/creature.ts';
import type { Form } from '../../src/animal/types.ts';
import type { Game } from '../../src/game/game.ts';
import type { Mind } from '../../src/game/herd.ts';
import type { Room } from '../../src/net/room.ts';
import type { Follower } from '../../src/net/together.ts';
import type { GroundInfo } from '../../src/world/ground.ts';

const file = (n: string) => readFileSync(new URL('../../public/world/' + n, import.meta.url));
const ground = openGround({
  top: file('top.bin'),
  info: JSON.parse(String(file('top.json'))) as GroundInfo,
});
const kind = (form: Form, n = 1) => valley(n).species.find((k) => k.form === form)!;
const patch = { x: 45, z: 12, heading: 1.4 };

test('crabs settle all eight feet on the rough patch they picked, through a stop and restart', () => {
  for (let n = 1; n <= 4; n++) {
    const { plan } = kind('crab', n),
      w = new Walker(plan, ground, patch);
    const feet = w.legs.map((l) => l.foot.clone());
    for (let frame = 0; frame < 480; frame++) {
      w.want.speed = frame < 108 || frame >= 420 ? plan.walk : 0;
      w.update(1 / 30);
      if (frame >= 210 && frame < 420) {
        assert.equal(w.v, 0);
        w.legs.forEach((l, i) => {
          assert.ok(l.stands, 'all feet have settled');
          if (frame === 210) feet[i].copy(l.foot);
          else assert.deepEqual(l.foot, feet[i]);
        });
      }
    }
    assert.ok(w.v > 0.6 * plan.walk);
    w.place(0, 0, 0);
    for (const l of w.legs) assert.deepEqual(l.aside, [0, 0]);
  }
});

test('an animal eating beside its neighbour holds its heading, then seeks a new patch', () => {
  const k = kind('grazer'),
    h = new Herd(k, ground, patch, 37);
  for (const x of [45, 46]) {
    const w = new Walker(k.plan, ground, { x, z: 12, heading: 0 });
    h.add({ walker: w, size: 2.5, plan: k.plan, focus: new Vector3(x, 1, 12) } as Creature);
  }
  const m = h.members[0];
  m.left = 1;
  m.update(0.1, null, null, h.members);
  assert.equal(m.w.want.speed, 0);
  assert.equal(m.w.want.turn, 0);
  m.left = 0;
  m.update(0.1, null, null, h.members);
  assert.ok(m.w.want.speed > 0);
  assert.ok(Math.hypot(m.spot!.x - m.w.x, m.spot!.z - m.w.z) > 1.2);
});

test('a file slows behind its leader and resumes when the gap opens', () => {
  const k = kind('strand'),
    h = new Herd(k, ground, patch, 19);
  for (const z of [14, 12]) {
    const w = new Walker(k.plan, ground, { x: 45, z, heading: 0 });
    h.add({ walker: w, size: 2.5, plan: k.plan, focus: new Vector3(45, 1, z) } as Creature);
  }
  const [leader, next] = h.members;
  next.update(0.03, null, null, h.members);
  assert.equal(next.w.want.speed, 0);
  assert.equal(next.w.want.turn, 0);
  leader.w.z = leader.a.focus.z = 21;
  next.update(0.03, null, null, h.members);
  assert.ok(next.w.want.speed > 0);
  assert.ok(Math.abs(next.w.want.turn) < 0.1);
});

test('a remote giant approaches a stationary target from either side and comes to rest', () => {
  const { plan } = kind('giant'),
    dt = 1 / 30;
  for (const heading of [1.4, 4.16]) {
    const w = new Walker(plan, ground, { ...patch, heading });
    const goal = { x: patch.x + plan.height * 0.25, z: patch.z + plan.height * 0.7 + 0.4, yaw: 1, speed: 0, what: 1 };
    w.v = plan.walk * 0.8;
    for (let i = 0; i < 40 * 30; i++) {
      const distance = steer(w, goal, 0.06, null);
      w.update(dt);
      if (i > 35 * 30) {
        assert.ok(distance < 1);
        assert.equal(w.v, 0);
        assert.equal(w.w, 0);
        assert.ok(w.legs.every((l) => l.stands));
      }
    }
  }
});

test('a remote animal stays in view even after a long silence and can rejoin the herd', () => {
  const net = new Together({ now: () => 40 } as Room),
    k = kind('giant');
  const m = { w: new Walker(k.plan, ground, patch), a: { size: 10, plan: k.plan }, kind: k, id: 1 } as Mind;
  let removed = 0;
  net.game = {
    minds: [m],
    passers: [],
    valley: { kinds: [k] },
    nearest() {},
    lose() {
      removed++;
    },
  } as unknown as Game;
  net.strays.push(m);
  for (let i = 0; i < 30; i++) net.follow(1, () => false);
  assert.equal(removed, 0);
  assert.equal(m.w.want.turn, 0);
  net.flock.set(m.id, {
    at: 40,
    goal: { kind: 0, x: 45, z: 12, speed: 0, yaw: 1.4, what: 0, young: false, passer: false },
  } as Follower);
  net.follow(0.1, () => true);
  assert.equal(net.strays.length, 0);
  assert.equal(removed, 0);
  assert.equal(m.w.want.speed, 0);
  net.lose(net.flock.get(m.id)!);
  net.flock.clear();
  net.follow(0.1, () => true);
  assert.equal(removed, 1);
});
