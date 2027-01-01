import { LCD } from './shape.ts';
import type { ToolMove, ToolRoom, Turn } from './types.ts';

export interface Hold {
  x: number;
  y: number;
  far: number;
  pitch: number;
  yaw: number;
  roll: number;
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  pitch: number;
  yaw: number;
  roll: number;
}

export interface Motion {
  at: Pose;
  raise: number;
  fit(tall: number, aspect: number, room?: ToolRoom): void;
  update(dt: number, move?: ToolMove): void;
}

export const HELD = {
  low: { x: 0.44, y: -0.67, far: 0.415, pitch: -0.32, yaw: -0.16, roll: -0.09 },
  high: { x: 0.32, y: -0.49, far: 0.308, pitch: -0.14, yaw: -0.2, roll: -0.02 },
};
const mix = (a: number, b: number, k: number) => a + (b - a) * k,
  KEYS = ['x', 'y', 'z', 'pitch', 'yaw', 'roll'] as const,
  STEP = 1 / 240,
  WIDE = 0.094;

export function held(h: Hold, tall: number, aspect: number, out = {} as Pose, room?: ToolRoom): Pose {
  const slim = Math.min(1, Math.max(0, (1.25 - aspect) / 0.7)),
    far = Math.max(h.far + 0.09 * slim, (WIDE * 1.06) / (tall * aspect)),
    half = tall * aspect * far;
  const top = tall * far;
  const right = room?.right! < 1 ? room!.right * half - LCD.w * 0.75 : half - WIDE;
  const bottom = room?.bottom! < 1 ? -room!.bottom * top + LCD.h * 0.78 : -top;
  const x = Math.min(h.x * top * Math.min(aspect, 1.9), half - WIDE, right),
    y = Math.max(h.y * top, bottom);
  const cp = Math.cos(h.pitch),
    sp = Math.sin(h.pitch),
    cw = Math.cos(h.yaw),
    sw = Math.sin(h.yaw),
    b = LCD.y * cp - LCD.z * sp,
    c = LCD.y * sp + LCD.z * cp;
  out.x = x - c * sw;
  out.y = y - b;
  out.z = -far - c * cw;
  out.pitch = h.pitch;
  out.yaw = h.yaw;
  out.roll = h.roll;
  return out;
}
export function createMotion(): Motion {
  const low = held(HELD.low, 0.6249, 1.78),
    high = held(HELD.high, 0.6249, 1.78),
    at = { ...low },
    v = Object.fromEntries(KEYS.map((k) => [k, 0])) as Record<keyof Pose, number>,
    turn: Turn = { x: 0, y: 0 },
    want = { ...low };
  let walk = 0,
    time = 0,
    rest = 0,
    pace = 0,
    down = 0,
    shake = 0,
    tall0 = 0.6249,
    wide0 = 1.78,
    room0: ToolRoom | undefined;
  return {
    at,
    fit(tall, aspect, room) {
      const jump = Math.abs(aspect - wide0) >= 1e-3 || room !== room0;
      if (!jump && Math.abs(tall - tall0) < 1e-4) return;
      const was = KEYS.map((k) => [low[k], high[k]]);
      held(HELD.low, tall, aspect, low, room);
      held(HELD.high, tall, aspect, high, room);
      tall0 = tall;
      wide0 = aspect;
      room0 = room;
      KEYS.forEach((k, i) => {
        const d = jump ? mix(low[k] - was[i][0], high[k] - was[i][1], this.raise ?? 0) : 0;
        at[k] += d;
      });
    },
    raise: 0,
    update(dt, { speed = 0, crouch = 0, turn: t = turn, raise = 0, storm = 0 } = {}) {
      rest += Math.min(0.1, dt);
      this.raise = raise;
      while (rest >= STEP) {
        rest -= STEP;
        time += STEP;
        pace += (Math.min(1.6, speed / 3) - pace) * STEP * 6;
        down += (crouch - down) * STEP * 7;
        shake += (storm - shake) * STEP * 3;
        walk += STEP * (speed > 0.1 ? 3.4 + 1.55 * speed : 0);
        const calm = 1 - 0.72 * Math.min(1, raise),
          side = Math.sin(walk),
          step = Math.abs(Math.sin(walk)),
          breath = Math.sin(time * 1.45);
        for (const k of KEYS) want[k] = mix(low[k], high[k], raise);
        want.x += pace * calm * 0.013 * side;
        want.y +=
          -pace * calm * 0.017 * step +
          0.0022 * breath -
          down * 0.012 * (1 - raise) +
          shake * 0.003 * Math.sin(time * 23);
        want.z += pace * calm * 0.008 * Math.cos(walk * 2);
        want.roll += pace * calm * 0.035 * side;
        want.pitch +=
          pace * calm * 0.03 * Math.cos(walk * 2 + 0.6) + 0.006 * breath + shake * 0.008 * Math.sin(time * 19.3);
        want.yaw += 0.004 * Math.sin(time * 0.9) + shake * 0.007 * Math.sin(time * 16.1);
        const tx = Math.max(-6, Math.min(6, t.x || 0)),
          ty = Math.max(-5, Math.min(5, t.y || 0));
        want.x += tx * 0.009;
        want.y -= ty * 0.008;
        want.yaw += tx * 0.035;
        want.pitch -= ty * 0.03;
        want.roll += tx * 0.02;
        for (const k of KEYS) {
          const s = k === 'x' || k === 'y' || k === 'z' ? 130 : 155,
            c = 2 * 0.82 * Math.sqrt(s);
          v[k] += (s * (want[k] - at[k]) - c * v[k]) * STEP;
          at[k] += v[k] * STEP;
        }
      }
    },
  };
}
