import { clamp } from '../animal/random.ts';
import type { Walker } from '../animal/walker.ts';
import type { Animal } from '../game/types.ts';
import type { Point3 } from '../world/types.ts';
import type { Goal } from './types.ts';
const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
export const FEED = 1,
  LOOK = 2,
  ANGRY = 3,
  STAY = 4;

export const doing = (m: Animal): number => {
  const w = m.w.want;
  return m.do === 'stay' ? STAY : m.anger! > 0 ? ANGRY : w.low > 0.7 ? FEED : w.gaze ? LOOK : 0;
};

export function steer(w: Walker, goal: Goal, age: number, gaze: Point3 | null): number {
  const { plan, want } = w,
    on = Math.min(age, 0.7),
    s = Math.sin(goal.yaw),
    c = Math.cos(goal.yaw),
    x = goal.x + s * goal.speed * on,
    z = goal.z + c * goal.speed * on,
    dx = x - w.x,
    dz = z - w.z,
    far = Math.hypot(dx, dz);
  want.gaze = goal.what === LOOK || goal.what === ANGRY ? gaze : null;
  want.low = [0, 1, 0, 0.3, 0.55][goal.what] ?? 0;
  w.near = 0;
  w.free = true;
  const lazy = 0.45 + plan.height * 0.22;
  if (goal.speed < 0.08 && far < (w.v > 0.05 || w.late ? lazy * 0.5 : lazy)) {
    w.late = false;
    want.speed = 0;
    const off = wrap(goal.yaw - w.yaw);
    w.round = Math.abs(off) > (w.round ? 0.12 : 0.5);
    want.turn = w.round ? clamp(off * 2.4, -1, 1) * (plan.giant ? 1 : 0.5) : 0;
    return far;
  }
  const lead =
      goal.speed < 0.08 ? 0 : clamp(plan.height * 1.3 + goal.speed * 0.9, 1, 9) * clamp(1.4 - far / 12, 0.15, 1),
    way = Math.atan2(dx + s * lead, dz + c * lead),
    off = wrap(way - w.yaw),
    ahead = dx * Math.sin(w.yaw) + dz * Math.cos(w.yaw);
  w.late = goal.speed < 0.08;
  w.round = false;
  const most = far > 5 ? plan.top : Math.max(plan.trot, goal.speed * 1.35);
  want.turn = clamp(off * 2, -1, 1);
  if (w.late) {
    want.speed = Math.min(plan.trot, far * (plan.giant ? 0.34 : 0.9)) * clamp(1.4 - Math.abs(off), 0, 1);
  } else
    want.speed =
      clamp(goal.speed + clamp(ahead * 0.7, -goal.speed * 0.6, 4), 0, most) * (Math.abs(off) > 1.2 ? 0.5 : 1);
  return far;
}
