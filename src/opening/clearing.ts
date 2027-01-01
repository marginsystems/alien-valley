import { CRAWLER } from './plan.ts';
import type { Vec3 } from './plan.ts';
import { SHIP_ALONG, fromTrench } from './wreck/frames.ts';

export const LANDED = [
  { x: CRAWLER.x, z: CRAWLER.z, heading: CRAWLER.heading },
  { x: CRAWLER.x - 7.5, z: CRAWLER.z - 3, heading: CRAWLER.heading + 0.3 },
];

const TRENCH_SIDE = 6.5;
const LANDING = 11;
const LANE = { wide: 5.5, long: 32 };

export function bareGround(): Vec3[] {
  const circles: Vec3[] = LANDED.map(({ x, z }) => [x, z, LANDING]);
  for (let u = -2; u < SHIP_ALONG + 8; u += 2.5) circles.push([...fromTrench(u, 0), TRENCH_SIDE]);
  for (const { x, z, heading } of LANDED) {
    for (let far = LANDING; far < LANE.long; far += LANE.wide) {
      circles.push([x + Math.sin(heading) * far, z + Math.cos(heading) * far, LANE.wide]);
    }
  }
  return circles;
}
