import { DOOR } from '../plan.ts';
import type { Vec3 } from '../plan.ts';
import { DEBRIS } from './debris.ts';
import type { Debris } from './debris.ts';
import { fromTrench, toWorld } from './frames.ts';

type Circle = Vec3;

const WALL = 1.82;
const DOOR_GAP = DOOR.wide / 2 + 0.27;

function onShip(x: number, z: number, radius: number): Circle {
  const at = toWorld(x, 0, z);
  return [at[0], at[2], radius];
}

function cabinWalls(): Circle[] {
  const circles: Circle[] = [];
  for (let z = -2.6; z < 1.75; z += 0.62) {
    circles.push(onShip(-WALL, z, 0.28));
    if (Math.abs(z - DOOR.z) > DOOR_GAP) circles.push(onShip(WALL, z, 0.28));
  }
  for (const side of [-1, 1]) {
    circles.push(onShip(WALL, DOOR.z + side * DOOR_GAP, 0.25));
    circles.push(onShip(side * 1.7, 2.15, 0.3));
    circles.push(onShip(side * 1.25, 2.85, 0.34));
    circles.push(onShip(side * 0.55, 3.25, 0.4));
  }
  for (const x of [-1.3, -0.45, 0.45, 1.3]) circles.push(onShip(x, -3.15, 0.45));
  return circles;
}

function engineSection(): Circle[] {
  return [-4.1, -5.3, -6.4].flatMap((z) => [onShip(-1.1, z, 1.05), onShip(0.55, z, 0.95)]);
}

function aroundPiece(piece: Debris): Circle[] {
  const { radius } = piece;
  if (!radius) return [];
  const steps = piece.long ? [-piece.long, 0, piece.long] : [0];
  return steps.map((step) => {
    const [x, z] = fromTrench(piece.u + Math.cos(piece.turn) * step, piece.v + Math.sin(piece.turn) * step);
    return [x, z, radius];
  });
}

export const solids = (): Circle[] => [...cabinWalls(), ...engineSection(), ...DEBRIS.flatMap(aroundPiece)];
