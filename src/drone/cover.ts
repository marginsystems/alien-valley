import { isHidden } from './sight.ts';
import type { Ball, Column, Ground, Point, Prey } from './types.ts';
import { columnsOfRide } from './visit.ts';
import type { Animal, Ride, Visit } from './visit.ts';

const SMALLEST_COVER = 0.22;
const SPINE_SHARES = [0, 0.33, 0.66, 1];
const ON_FOOT = [0.12, 0.62];
const IN_MACHINE = [-0.5, 0.9];

function ballsOfAnimal({ a, w }: Pick<Animal, 'a' | 'w'>): Ball[] {
  const radius = a.plan.width * 0.5;
  if (radius < SMALLEST_COVER) return [];
  return SPINE_SHARES.flatMap((share) => {
    const joint = w.spine[Math.round(share * w.parts)]?.p;
    return joint ? [{ x: joint.x, y: joint.y, z: joint.z, radius: radius * 0.92 }] : [];
  });
}

export class Cover {
  declare private readonly ground: Ground;
  private columns: Column[] = [];
  private balls: Ball[] = [];

  constructor(ground: Ground) {
    this.ground = ground;
  }

  gather(visit: Visit, ownRide: Ride | null): void {
    this.columns = visit.rides.filter((ride) => ride !== ownRide).flatMap(columnsOfRide);
    this.balls = [...visit.minds, ...visit.passers].flatMap(ballsOfAnimal);
  }

  visibleShare(visit: Visit, eye: Point, prey: Prey): number {
    const depths = prey.machine ? IN_MACHINE : ON_FOOT;
    const seen = depths.filter((depth) => {
      const target = { x: prey.x, y: prey.y - depth, z: prey.z };
      return !visit.wall(eye, target) && !isHidden(this.ground, eye, target, this.columns, this.balls);
    });
    return seen.length / depths.length;
  }
}
