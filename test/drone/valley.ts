import { readFileSync } from 'node:fs';
import { openGround } from '../../src/world/ground.ts';
import type { GroundInfo } from '../../src/world/ground.ts';
import type { PatrolPose } from '../../src/drone/patrol.ts';
import { isHidden } from '../../src/drone/sight.ts';
import type { Ground, Prey, Valley } from '../../src/drone/types.ts';
import { Warden } from '../../src/drone/warden.ts';
import type { Surroundings, WardenEvent } from '../../src/drone/warden.ts';

const worldFile = (name: string) => readFileSync(new URL(`../../public/world/${name}`, import.meta.url));

export const valley: Valley = openGround({
  top: worldFile('top.bin'),
  info: JSON.parse(worldFile('top.json').toString()) as GroundInfo,
});

export const home = { x: 3, z: 32, heading: 1.15 };

export const flatGround: Ground = { height: () => 0, base: () => 0, room: () => 20 };

export const hoverPose: PatrolPose = {
  x: 0,
  y: 5,
  z: 0,
  yaw: 0,
  scan: 1,
  lookYaw: 0,
  lookDistance: 10,
  stop: null,
};

export const preyAt = (changes: Partial<Prey> = {}): Prey => ({
  x: 0,
  y: 1.7,
  z: 10,
  speed: 0,
  crouch: 0,
  exposed: true,
  machine: false,
  loudness: 0,
  ...changes,
});

export interface Watch {
  warden: Warden;
  events: WardenEvent[];
  lockedAfter: number | null;
}

interface WatchOptions extends Partial<Surroundings> {
  ground?: Ground;
  columns?: Parameters<typeof isHidden>[3];
  balls?: Parameters<typeof isHidden>[4];
}

const FRAME = 1 / 60;

export function advance(warden: Warden, seconds: number, around: Surroundings, until = () => false): number | null {
  for (let frame = 0; frame < seconds / FRAME; frame++) {
    warden.update(FRAME, frame * FRAME, around);
    if (until()) return frame * FRAME;
  }
  return null;
}

export function watch(prey: Prey, seconds: number, options: WatchOptions = {}): Watch {
  const { ground = flatGround, columns, balls, ...around } = options;
  const warden = new Warden({ id: 0, patrol: { poseAt: () => ({ ...hoverPose }) }, ground });
  advance(warden, 3, { prey: preyAt({ exposed: false }), visibleShare: () => 0 });
  const visibleShare: Surroundings['visibleShare'] = (eye, { x, y, z }) =>
    isHidden(ground, eye, { x, y: y - 0.5, z }, columns, balls) ? 0 : 1;
  const events: WardenEvent[] = [];
  let lockedAfter: number | null = null;
  let frame = 0;
  advance(warden, seconds, { prey, visibleShare, ...around }, () => {
    events.push(...warden.events);
    if (warden.events.includes('locked')) lockedAfter ??= frame * FRAME;
    frame++;
    return false;
  });
  return { warden, events, lockedAfter };
}
