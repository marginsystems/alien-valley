import { HULL, FLOOR, ROOM, DOOR, RAMP, RAIL, LEG, MAN } from './plan.ts';
import type { Point, Point3 } from '../world/types.ts';
import type { Spot } from './level.ts';

export interface Span {
  lo: number;
  hi: number;
}

export interface Bar {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  r: number;
}

export interface Walk {
  solve(q: Point, r?: number): number | null;
  height(q: Point): number | null;
  inside(q: Point3): number;
  outside(x: number, z: number): number;
  feet(z: number): number;
  things: Bar[];
  cosine: number;
}

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x)),
  smooth = (a: number, b: number, x: number) => {
    const t = clamp((x - a) / (b - a), 0, 1);
    return t * t * (3 - 2 * t);
  };

function reach(angle: number, r: number) {
  const { hinge: h, leaf: l } = DOOR,
    c = Math.cos(angle),
    s = Math.sin(angle),
    edge = h.y - l.drop * c - l.plug * s,
    head = FLOOR + MAN.tall;
  if (edge > head) return Infinity;
  return h.z - l.plug * c + s * clamp((h.y - l.plug * s - head) / Math.max(c, 1e-3), 0, l.drop) - r;
}
const HURRY = 4.3;
export function sweep(angle: number, r: number, feet: (z: number) => number, out = {} as Span): Span | null {
  const { hinge: h, leaf: l } = DOOR,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const inZ = h.z + l.drop * s - l.plug * c,
    outY = h.y - l.drop * c + l.out * s,
    outZ = h.z + l.drop * s + l.out * c,
    mid = (inZ + outZ) / 2,
    wide = r + Math.abs(outZ - inZ) / 2;
  let lo = reach(angle, r);
  for (let i = 0; i < 32; i++) {
    const a = (angle * i) / 32;
    lo = Math.min(lo, reach(a, r) + HURRY * (angle - a));
  }
  const low = Math.min(outY, h.y - l.drop * c - l.plug * s),
    near = clamp(1 - (low - feet(mid + wide) - MAN.tall) / 0.5, 0, 1);
  out.lo = Math.min(lo, mid);
  out.hi = mid + wide * near;
  return out.hi - out.lo > 1e-6 ? out : null;
}

export function createWalk({ spot, angle }: { spot: Spot; angle: () => number }): Walk {
  const cosine = Math.cos(spot.ramp.lean),
    slope = Math.tan(spot.ramp.lean);
  const wide = DOOR.half,
    inner = ROOM.front,
    face = HULL.deep;
  const ramp = (z: number) => RAMP.sill.y + (z - RAMP.sill.z) * slope;
  const feet = (z: number) =>
    z < RAMP.sill.z ? FLOOR : z < spot.ramp.end ? Math.min(FLOOR, ramp(z)) : spot.at(0, z) - spot.y;
  const legs = spot.legs.map((l) => ({
    ax: l.side * (LEG.top.x - 0.06),
    az: l.end * (LEG.top.z - 0.06),
    bx: l.x,
    bz: l.z,
    r: 0.13,
  }));
  const rails = [1, -1].map((i) => ({
    ax: i * RAIL.x,
    az: RAIL.from,
    bx: i * RAIL.x,
    bz: Math.min(RAIL.to, spot.ramp.end - 0.2),
    r: RAIL.thick,
  }));
  const pads = spot.legs.map((l) => ({ ax: l.x, az: l.z, bx: l.x, bz: l.z, r: LEG.pad }));
  const things: Bar[] = [...legs, ...rails, ...pads],
    gap = {} as Span;

  function away(q: Point, x: number, z: number, r: number) {
    const dx = q.x - x,
      dz = q.z - z,
      d = Math.hypot(dx, dz);
    if (d < r) {
      if (d < 1e-6) {
        q.z += r;
      } else {
        q.x = x + (dx / d) * r;
        q.z = z + (dz / d) * r;
      }
      return true;
    }
    return false;
  }
  function hull(q: Point, r: number) {
    const R = HULL.corner,
      ax = Math.abs(q.x) - (HULL.half - R),
      az = Math.abs(q.z) - (face - R),
      sx = q.x < 0 ? -1 : 1,
      sz = q.z < 0 ? -1 : 1;
    if (ax > 0 && az > 0) {
      const d = Math.hypot(ax, az);
      if (d < R + r) {
        const k = (R + r) / Math.max(d, 1e-6);
        q.x = sx * (HULL.half - R + ax * k);
        q.z = sz * (face - R + az * k);
      }
    } else if (ax > az) q.x = sx * Math.max(Math.abs(q.x), HULL.half + r);
    else q.z = sz * Math.max(Math.abs(q.z), face + r);
  }
  const outside = (x: number, z: number) => {
    const R = HULL.corner,
      ax = Math.abs(x) - (HULL.half - R),
      az = Math.abs(z) - (face - R);
    return Math.hypot(Math.max(ax, 0), Math.max(az, 0)) + Math.min(Math.max(ax, az), 0) - R;
  };

  function aside(q: Point, r: number) {
    const d = Math.max(0, inner - q.z, q.z - face);
    if (d < r && Math.abs(q.x) < wide + r)
      q.x = Math.sign(q.x) * Math.min(Math.abs(q.x), Math.max(0.02, wide - Math.sqrt(r * r - d * d) - 1e-4));
  }

  function walls(q: Point, r: number) {
    const gate = Math.max(0.02, wide - r),
      side = q.x < 0 ? -1 : 1;
    if (outside(q.x, q.z) >= 0) {
      if (q.z > face - 0.01 && Math.abs(q.x) < wide) {
        away(q, side * wide, face, r);
        return;
      }
      if (outside(q.x, q.z) < r) hull(q, r);
      return;
    }
    const inRoom = q.x > ROOM.right && q.x < ROOM.left && q.z > ROOM.back && q.z < inner;
    if (!inRoom && !(Math.abs(q.x) < wide && q.z >= inner)) {
      const room = { x: clamp(q.x, ROOM.right + r, ROOM.left - r), z: clamp(q.z, ROOM.back + r, inner - r) },
        way = { x: clamp(q.x, -gate, gate), z: clamp(q.z, inner - r, face) },
        free = { x: q.x, z: q.z };
      hull(free, r);
      let best: Point | null = null,
        near = Infinity;
      for (const c of [room, way, free]) {
        const d = Math.hypot(c.x - q.x, c.z - q.z);
        if (d < near) {
          near = d;
          best = c;
        }
      }
      q.x = best!.x;
      q.z = best!.z;
      return;
    }
    if (inRoom) {
      q.x = clamp(q.x, ROOM.right + r, ROOM.left - r);
      q.z = Math.max(q.z, ROOM.back + r);
      if (q.z > inner - r) {
        if (Math.abs(q.x) < wide) {
          const s = q.x < 0 ? -1 : 1;
          if (!away(q, s * wide, inner, r)) return;
        } else q.z = inner - r;
      }
      return;
    }
    q.x = clamp(q.x, -gate, gate);
  }

  return {
    solve(q, r = 0.3) {
      for (let n = 0; n < 6; n++) {
        const x = q.x,
          z = q.z;
        for (const t of things) {
          const dx = t.bx - t.ax,
            dz = t.bz - t.az,
            l = dx * dx + dz * dz,
            k = l ? clamp(((q.x - t.ax) * dx + (q.z - t.az) * dz) / l, 0, 1) : 0;
          away(q, t.ax + dx * k, t.az + dz * k, r + t.r);
        }
        if (Math.abs(q.x) < DOOR.leaf.half + r * 0.8 && q.z > 0.6) {
          const g = sweep(angle(), r, feet, gap);
          if (g && q.z > g.lo && q.z < g.hi) {
            q.z = q.z * 2 < g.lo + g.hi ? g.lo : g.hi;
            if (q.z === g.lo) aside(q, r);
          }
        }
        walls(q, r);
        if (Math.abs(q.x - x) + Math.abs(q.z - z) < 1e-5) break;
      }
      return this.height(q);
    },
    height(q) {
      if (outside(q.x, q.z) < 0 || (Math.abs(q.x) < wide && q.z > 0 && q.z < RAMP.sill.z)) return FLOOR;
      const side = Math.abs(q.x) - RAMP.half,
        soil = spot.at(q.x, q.z) - spot.y;
      if (q.z < face || q.z > spot.ramp.end + 0.25 || side > 0.25) return null;
      const on = Math.min(FLOOR, ramp(Math.min(q.z, spot.ramp.end))),
        k = (1 - smooth(-0.02, 0.25, side)) * (1 - smooth(-0.02, 0.25, q.z - spot.ramp.end));
      return on > soil ? soil + (on - soil) * k : null;
    },
    inside(q) {
      return outside(q.x, q.z) > 0.25 || q.y < FLOOR - 0.6 || q.y > CEIL
        ? 0
        : 1 - smooth(inner - 0.03, face + 0.17, q.z);
    },
    outside,
    feet,
    things,
    cosine,
  };
}
const CEIL = 3.2;
