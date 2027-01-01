import { seeded } from './random.ts';
import type { Floats } from './types.ts';

export type Drops = Record<'origin' | 'speed' | 'look', Floats>;

export function spray(seed: number): Drops {
  const r = seeded(seed ^ 0xc503e),
    origin: number[] = [],
    speed: number[] = [],
    look: number[] = [];
  for (const exit of [0, 1]) {
    function toss(
      t: number,
      ring: number,
      along: number,
      up: number,
      out: number,
      life: number,
      radius: number,
      alpha: number,
      kind: number,
    ) {
      const a = r.next() * Math.PI * 2,
        x = Math.cos(a),
        z = Math.sin(a);
      origin.push(x * ring, z * ring + along, t, exit);
      speed.push(x * out, up, z * out + (exit ? 1.2 : 0.6), life);
      look.push(radius, alpha, kind, r.next());
    }
    if (!exit) {
      for (let i = 0; i < 112; i++) {
        const t = r.range(-2.86, -0.24);
        toss(
          t,
          r.range(0.8, 2.8),
          (t + 0.24) * 12,
          r.range(1.15, 5.4),
          r.range(0.8, 4.6),
          r.range(1.6, 3.7),
          r.range(2.2, 5),
          r.range(0.31, 0.57),
          0,
        );
      }
    }
    for (let i = 0; i < 310; i++) {
      const wave = i < 120,
        t = wave ? r.range(-0.48, 0.69) : r.range(0.38, 7.32);
      const power = wave ? 1 : r.range(0.15, 0.48),
        ring = wave ? r.range(2, 6.4) : r.range(4.3, 6.5);
      toss(
        t,
        ring,
        0,
        power * r.range(6, exit ? 22 : 27),
        power * r.range(3, 12),
        r.range(2.3, wave ? 5.6 : 4.2),
        r.range(2.6, wave ? 7.4 : 5.2),
        r.range(0.35, 0.77),
        0,
      );
    }
    for (let i = 0; i < 46; i++) {
      toss(
        r.range(-0.11, 0.36),
        r.range(3.8, 7.1),
        0,
        r.range(0.2, 2.1),
        r.range(9, 23),
        r.range(3.2, 6.4),
        r.range(4, 7),
        r.range(0.18, 0.43),
        0,
      );
    }
    for (let i = 0; i < 2150; i++) {
      const wave = i < 920,
        t = wave ? r.range(-0.46, 0.62) : r.range(0.18, 7.24);
      const power = wave ? 1 : r.range(0.28, 0.82),
        size = 0.026 + 0.17 * r.next() ** 4;
      const up = power * r.range(4, exit ? 18 : 25);
      toss(t, r.range(4, 6.3), 0, up, power * r.range(1.5, 11), up / 4.905 + 0.25, size, 0.93, 1);
    }
  }
  for (let i = 0; i < 84; i++) {
    const ledge = r.range(0, 5),
      side = r.chance(0.5) ? 1 : -1;
    const start = 0.45 + r.next() ** 1.43 * 3.43,
      width = r.range(6.08, 6.94);
    const along = r.range(-1.3, 1.5),
      out = r.range(0.26, 1.8),
      drift = r.range(0.6, 3);
    for (let j = 0; j < 30; j++) {
      const mist = j < 4;
      origin.push(
        side * (width + r.range(-0.26, 0.26)),
        along + r.range(-0.5, 0.5),
        start + r.range(0, 0.69),
        2 + ledge,
      );
      speed.push(
        side * (out + r.range(-0.23, 0.38)),
        r.range(0.5, 3.7),
        drift + r.range(-0.5, 0.5),
        mist ? 2.26 : 3.53,
      );
      look.push(mist ? r.range(1.45, 2.63) : r.range(0.031, 0.118), mist ? 0.34 : 0.89, mist ? 0 : 1, r.next());
    }
  }
  return { origin: Float32Array.from(origin), speed: Float32Array.from(speed), look: Float32Array.from(look) };
}
