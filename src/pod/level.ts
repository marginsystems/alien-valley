import { HULL, LEG, LEGS, RAMP } from './plan.ts';
import type { Ground, Point, Point3 } from '../world/types.ts';
import type { PodPoint } from './types.ts';

export type Soil = Pick<Ground, 'height'>;

export interface StandingLeg extends Point3 {
  side: number;
  end: number;
  normal: Point3;
  slide: number;
  gap: number;
}

export interface Spot extends Point3 {
  heading: number;
  legs: StandingLeg[];
  ramp: { lean: number; end: number; toe: number };
  at(a: number, b: number): number;
  out(p: PodPoint): Point3;
  local(p: PodPoint, o?: Point3): Point3;
}

export function stand(ground: Soil, { x, z, heading = 0 }: Point & { heading?: number }): Spot {
  const s = Math.sin(heading),
    c = Math.cos(heading);
  const wx = (a: number, b: number) => x + a * c + b * s,
    wz = (a: number, b: number) => z - a * s + b * c;
  const at = (a: number, b: number) => ground.height(wx(a, b), wz(a, b));
  const under = (a: number, b: number, r: number) => {
    let h = at(a, b);
    for (let i = 0; i < 8; i++) h = Math.max(h, at(a + r * Math.sin(i * 0.7854), b + r * Math.cos(i * 0.7854)) - 0.03);
    return h;
  };
  const { top, foot } = LEG,
    fall = top.y - foot.y,
    sx = (foot.x - top.x) / fall,
    sz = (foot.z - top.z) / fall;
  let most = -Infinity,
    belly = -Infinity;
  for (const [i, k] of LEGS) most = Math.max(most, under(i * foot.x, k * foot.z, LEG.pad * 0.7));
  let mean = 0;
  for (const [i, k] of LEGS) mean += under(i * foot.x, k * foot.z, LEG.pad * 0.7) / 4;
  for (let i = -6; i <= 6; i++)
    for (let k = -6; k <= 6; k++) belly = Math.max(belly, at((i * HULL.half) / 6, (k * HULL.deep) / 6));
  const y = Math.max(mean, most - LEG.in, belly - 0.26);
  const legs = LEGS.map(([i, k]) => {
    let fy = foot.y,
      fx = i * foot.x,
      fz = k * foot.z;
    for (let n = 0; n < 8; n++) {
      const h = under(fx, fz, LEG.pad * 0.7) - y + LEG.ball;
      fy = Math.min(foot.y + LEG.in, Math.max(foot.y - LEG.out, h));
      fx = i * (top.x + sx * (top.y - fy));
      fz = k * (top.z + sz * (top.y - fy));
    }
    const n = { x: 0, y: 1, z: 0 },
      r = LEG.pad;
    const gx = (at(fx + r, fz) - at(fx - r, fz)) / (2 * r),
      gz = (at(fx, fz + r) - at(fx, fz - r)) / (2 * r),
      m = Math.min(1, 0.38 / Math.max(1e-6, Math.hypot(gx, gz))),
      l = 1 / Math.hypot(gx * m, gz * m, 1);
    n.x = -gx * m * l;
    n.y = l;
    n.z = -gz * m * l;
    return {
      x: fx,
      y: fy,
      z: fz,
      side: i,
      end: k,
      normal: n,
      slide: foot.y - fy,
      gap: under(fx, fz, r * 0.7) - y + LEG.ball - fy,
    };
  });
  let lean = 0;
  for (let n = 0; n < 24; n++) {
    let need = -1;
    for (const u of [0.8, 0.9, 1]) {
      const zz = RAMP.sill.z + Math.cos(lean) * RAMP.long * u;
      let h = -Infinity;
      for (let i = -3; i <= 3; i++) h = Math.max(h, at((i * RAMP.half) / 3, zz));
      need = Math.max(need, (h - y - RAMP.sill.y + 0.012) / (RAMP.long * u));
    }
    const a = Math.asin(Math.max(-0.62, Math.min(0.05, need)));
    lean += (a - lean) * 0.6;
  }
  return {
    x,
    z,
    y,
    heading,
    legs,
    ramp: { lean, end: RAMP.sill.z + Math.cos(lean) * RAMP.long, toe: RAMP.sill.y + Math.sin(lean) * RAMP.long },
    at,
    out: (p) => ({ x: wx(p.x, p.z), y: y + (p.y ?? 0), z: wz(p.x, p.z) }),
    local(p, o = {} as Point3) {
      const dx = p.x - x,
        dz = p.z - z;
      o.x = dx * c - dz * s;
      o.z = dx * s + dz * c;
      o.y = (p.y ?? y) - y;
      return o;
    },
  };
}
