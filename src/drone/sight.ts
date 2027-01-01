import { clamp, lerp, smoothstep } from './math.ts';
import { DETECTION, EYE } from './tuning.ts';
import type { Ball, Column, Ground, Point, Prey } from './types.ts';

const STEP = 0.45;
const FOOT_ALLOWANCE = 0.35;
const OBSTACLE_HEIGHT = 6;

function columnHides(from: Point, to: Point, column: Column): boolean {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const offX = from.x - column.x;
  const offZ = from.z - column.z;
  const a = dx * dx + dz * dz || 1e-9;
  const b = offX * dx + offZ * dz;
  const inside = b * b - a * (offX * offX + offZ * offZ - column.radius * column.radius);
  if (inside <= 0) return false;
  const root = Math.sqrt(inside);
  const enters = Math.max(0, (-b - root) / a);
  const leaves = Math.min(1, (-b + root) / a);
  if (enters >= leaves || leaves <= 0.001) return false;
  const lowest = Math.min(lerp(from.y, to.y, enters), lerp(from.y, to.y, leaves));
  return lowest < column.y + column.tall;
}

function ballHides(from: Point, to: Point, ball: Ball): boolean {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dz = to.z - from.z;
  const along = (ball.x - from.x) * dx + (ball.y - from.y) * dy + (ball.z - from.z) * dz;
  const share = clamp(along / (dx * dx + dy * dy + dz * dz || 1e-9), 0, 1);
  if (share > 0.999) return false;
  const offX = from.x + dx * share - ball.x;
  const offY = from.y + dy * share - ball.y;
  const offZ = from.z + dz * share - ball.z;
  return offX * offX + offY * offY + offZ * offZ < ball.radius * ball.radius;
}

function groundHides(ground: Ground, from: Point, to: Point): boolean {
  const flat = Math.hypot(to.x - from.x, to.z - from.z);
  const whole = Math.hypot(flat, to.y - from.y);
  const steps = Math.max(4, Math.ceil(flat / STEP));
  for (let i = 1; i < steps; i++) {
    const share = i / steps;
    if ((1 - share) * whole < FOOT_ALLOWANCE) return false;
    const x = lerp(from.x, to.x, share);
    const y = lerp(from.y, to.y, share);
    const z = lerp(from.z, to.z, share);
    if (ground.height(x, z) > y) return true;
    if (ground.room(x, z) < 0 && y < ground.base(x, z) + OBSTACLE_HEIGHT) return true;
  }
  return false;
}

export function isHidden(
  ground: Ground,
  from: Point,
  to: Point,
  columns: readonly Column[] = [],
  balls: readonly Ball[] = [],
): boolean {
  return (
    columns.some((column) => columnHides(from, to, column)) ||
    balls.some((ball) => ballHides(from, to, ball)) ||
    groundHides(ground, from, to)
  );
}

export function lightOn(eye: Point, look: Point, target: Point, reach = EYE.reach): number {
  const dx = target.x - eye.x;
  const dy = target.y - eye.y;
  const dz = target.z - eye.z;
  const distance = Math.hypot(dx, dy, dz);
  const along = dx * look.x + dy * look.y + dz * look.z;
  if (along <= 0.3 || distance > reach) return 0;
  const offAxis = Math.sqrt(Math.max(0, distance * distance - along * along)) / along;
  return smoothstep(EYE.spread * 1.04, EYE.spread * 0.72, offAxis) * smoothstep(reach, reach * 0.72, distance);
}

export function conspicuousness(prey: Prey): number {
  const { running, walking, standing, crouchedShare, machineShare } = DETECTION;
  const moving =
    prey.speed < 2.4
      ? lerp(standing, walking, smoothstep(0.25, 1.4, prey.speed))
      : lerp(walking, running, smoothstep(2.4, 4.2, prey.speed));
  return moving * lerp(1, crouchedShare, clamp(prey.crouch, 0, 1)) * (prey.machine ? machineShare : 1);
}
