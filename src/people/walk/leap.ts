import { clamp, quintic } from './curves.ts';
import { GRAVITY } from './gaits.ts';

export type Moment = [height: number, speed: number, pull: number];
export interface Path {
  time: number;
  at(t: number): number;
}
export interface Dip extends Path {
  down: number;
}
export interface Fall extends Path {
  speed: number;
}

export function dip(from: Moment, depth: number, to: Moment, down: number, up: number): Dip {
  const [p0, v0, a0] = from,
    [p1, v1, a1] = to,
    before = (-60 * p0 - 24 * down * v0 - 3 * down ** 2 * a0 - 60 * depth) / down ** 3,
    after = (60 * depth + 60 * p1 - 24 * up * v1 + 3 * up ** 2 * a1) / up ** 3,
    low: Moment = [-depth, 0, (after - before) / (9 / down + 9 / up)];
  return {
    time: down + up,
    down,
    at: (t) =>
      t < down ? quintic(t / down, down, ...from, ...low) : quintic(Math.min(1, (t - down) / up), up, ...low, ...to),
  };
}
function fastest(path: Dip) {
  let most = 0;
  const h = path.down / 24;
  for (let i = 1; i < 24; i++)
    most = Math.min(most, (path.at((i + 1) * h) - 2 * path.at(i * h) + path.at((i - 1) * h)) / h ** 2);
  return -most;
}
export function windup(from: Moment, depth: number, to: Moment): Dip {
  depth = Math.max(depth, 0.08 - to[0], 0.02 - from[0]);
  const up = (depth + to[0]) / (0.52 * to[1]),
    push = Math.max(0, from[2]),
    fade = 0.2,
    still: Moment = [from[0], from[1], from[2] - push];
  for (let down = 0.12; ; down += 0.02) {
    const path = dip(still, depth, to, down, up),
      { at } = path;
    path.at = (t) => at(t) + (t < fade ? 0.5 * push * t * t * (1 - t / fade) ** 3 : 0);
    if (down > 0.7 || fastest(path) < 0.8 * GRAVITY) return path;
  }
}
export function touchdown(from: Moment, depth: number, rise = 0.42): Dip {
  const low = Math.max(depth, 0.04 - from[0]),
    room = low + from[0],
    down = Math.min(room / (0.5 * Math.max(0.1, -from[1])), 2.2 * Math.sqrt(room / GRAVITY));
  return dip(from, low, [0, 0, 0], Math.max(0.05, down), rise);
}
export function rebound(from: Moment, to: Moment, time: number): Dip {
  return { time, down: time / 2, at: (t) => quintic(Math.min(1, t / time), time, ...from, ...to) };
}
export function sinks(depth: number, speed: number): number {
  const a = GRAVITY / 32,
    b = (5 / 16) * speed;
  return (Math.sqrt(b * b + 4 * a * depth) - b) / (2 * a);
}
export function deepest(path: Path): number {
  let low = 0;
  for (let i = 1; i < 16; i++) low = Math.min(low, path.at((i * path.time) / 16));
  return low;
}
export function ballistic([height, speed]: [height: number, speed: number, pull?: number], land: number): Fall {
  const time = (speed + Math.sqrt(Math.max(0, speed ** 2 + 2 * GRAVITY * (height - land)))) / GRAVITY;
  return { time, speed: speed - GRAVITY * time, at: (t) => height + speed * t - 0.5 * GRAVITY * t * t };
}
export function glide(u: number, quick: number): number {
  u = clamp(u, 0, 1);
  if (quick <= 1) return u;
  const ease = Math.min(0.1, 0.4 / quick),
    end = Math.exp(-1 / ease),
    edge = ((quick - 1) * ease) / (1 - 2 * ease);
  return u * (1 - 2 * edge * (1 - end)) + edge * (1 - Math.exp(-u / ease) + Math.exp((u - 1) / ease) - end);
}
