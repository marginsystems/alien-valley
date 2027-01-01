import * as T from 'three';
import { FLOOR, ROOM } from './plan.ts';
import { stand } from './level.ts';
import { createDoor } from './door.ts';
import { createWalk } from './walk.ts';
import { createBoard } from './board.ts';
import { createPodSound, type PodSound } from './sound.ts';
import { buildPod } from './build.ts';
import { LAMPS } from './model.ts';
import type { LandingPod, PodOptions } from './types.ts';

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export const pods = new Set<LandingPod>();

export async function createPod({
  renderer,
  scene,
  world,
  place = { x: 0, z: 0, heading: 0 },
  quality = 1,
}: PodOptions): Promise<LandingPod> {
  const spot = stand(world.ground, place),
    door = createDoor(false),
    walk = createWalk({ spot, angle: () => door.angle });
  const board = createBoard({ anisotropy: Math.min(8, renderer?.capabilities.getMaxAnisotropy() ?? 1) }),
    model = await buildPod({ renderer, scene, world, spot, board, quality }),
    { group } = model;
  group.name = 'pod';
  group.position.set(spot.x, spot.y, spot.z);
  group.rotation.y = spot.heading;
  scene.add(group);
  const q = { x: 0, y: 0, z: 0 },
    s = Math.sin(spot.heading),
    c = Math.cos(spot.heading),
    at = spot.out({ x: 0, y: FLOOR, z: ROOM.back + 0.31 });
  let sound: PodSound | null = null,
    now = 0,
    chance = 7919,
    groan = 2,
    far = 99,
    within = 0;
  const luck = () => (chance = (chance * 16807) % 2147483647) / 2147483647;
  const near = () => clamp(3.2 / (2 + far), 0, 1);

  const pod: LandingPod = {
    group,
    stand: {
      x: at.x,
      y: at.y,
      z: at.z,
      heading: Math.atan2(Math.sin(spot.heading + Math.PI), Math.cos(spot.heading + Math.PI)),
    },
    solid: [
      { x: 0, z: 0, r: 2.6 },
      { x: 0, z: 2.5, r: 1 },
      { x: 0, z: 3.2, r: 0.9 },
    ].map((k) => {
      const p = spot.out(k);
      return { x: p.x, z: p.z, r: k.r };
    }),
    lamps: (
      [
        [LAMPS.mast, model.paint.uniforms.uLampMast],
        [LAMPS.door, model.paint.uniforms.uLampOut],
      ] as const
    ).map(([l, u]) => {
      const p = spot.out({ x: l.x, y: l.y, z: l.z });
      return { position: new T.Vector3(p.x, spot.y + l.y, p.z), colour: u.value };
    }),
    get open() {
      return door.open;
    },
    door(open) {
      door.ask(!!open);
    },
    inside(p) {
      return walk.inside(spot.local(p, q));
    },
    walk(p, radius = 0.3) {
      spot.local(p, q);
      const x = q.x,
        z = q.z,
        h = walk.solve(q, radius);
      if (q.x !== x || q.z !== z) {
        p.x = spot.x + q.x * c + q.z * s;
        p.z = spot.z - q.x * s + q.z * c;
      }
      return h === null ? null : spot.y + h;
    },
    lit(p) {
      const k = pod.inside(p);
      return 1 - k * (1 - (0.04 + 0.34 * door.open));
    },
    glow(p, win, toWin, room, bulb, toBulb) {
      return model.glow(p, pod.inside(p), win, toWin, room, bulb, toBulb);
    },
    step(p, force = 0.5) {
      spot.local(p, q);
      const h = walk.height(q);
      if (h === null) return false;
      sound?.step({ ramp: q.z > 1.45, force, near: near() });
      return true;
    },
    slam() {
      door.slam();
      model.loose.kick(2.2);
    },
    board(d) {
      board.show(d);
    },
    update(dt, { eye, storm = 0 } = {}) {
      now += dt;
      door.update(dt);
      if (eye) {
        within = pod.inside(eye);
        far = within ? 0 : Math.hypot(eye.x - spot.x, eye.y - spot.y - 1.8, eye.z - spot.z);
      }
      const g = storm * storm,
        a = now * 2 * Math.PI;
      model.hull.position.set(
        g * (0.0022 * Math.sin(a * 3.1) + 0.0014 * Math.sin(a * 7.7 + 1)),
        g * 0.0008 * Math.sin(a * 9.3),
        g * (0.0018 * Math.sin(a * 2.6 + 2) + 0.0012 * Math.sin(a * 8.9)),
      );
      model.hull.rotation.set(g * 0.0011 * Math.sin(a * 2.2 + 0.6), 0, g * 0.0014 * Math.sin(a * 1.7));
      model.pose(door.angle);
      board.update(dt, far < 5);
      model.update(dt, { open: door.open, storm, within, now, far, eye });
      if (sound) {
        for (const e of door.events) sound.event(e.name, near());
        sound.set({ speed: door.speed, open: door.open, far, inside: within, storm });
        groan -= dt * (0.15 + storm * 1.6);
        if (groan < 0) {
          groan = 1.2 + 2.2 * luck();
          if (storm > 0.15) sound.creak(storm * (0.35 + 0.65 * within) * Math.max(within, near() * 0.5), luck());
        }
      }
      if (sound && within > 0.4) for (const e of model.loose.events) sound.clink(e.level * within, e.of);
      model.loose.events.length = 0;
      for (const e of door.events)
        if (e.name === 'shut' || e.name === 'up') model.loose.kick(e.name === 'shut' ? 0.9 : 0.5);
      door.events.length = 0;
    },
    sound(ctx, out) {
      sound?.dispose();
      sound = createPodSound(ctx, out);
    },
    dispose() {
      pods.delete(pod);
      scene.remove(group);
      model.dispose();
      board.dispose();
      sound?.dispose();
      sound = null;
    },
  };
  pods.add(pod);
  pod.update(0, {});
  return pod;
}
