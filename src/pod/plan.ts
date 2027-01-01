export const HULL = {
  half: 1.5,
  deep: 1.38,
  corner: 0.5,
  low: 0.62,
  wall: 2.86,
  shoulder: 0.26,
  roof: 3.12,
  thick: 0.15,
};
export const FLOOR = 0.8,
  CEILING = 3.0;

export const ROOM = { left: 0.98, right: -0.95, front: 1.23, back: -0.93 };

export const DOOR = {
  half: 0.52,
  low: FLOOR,
  high: 2.76,
  corner: 0.13,
  hinge: { y: 2.86, z: 1.46 },
  angle: 1.745,
  leaf: { half: 0.575, drop: 2.09, out: 0.1, plug: 0.08 },
  strut: { x: 0.645, foot: { y: 1.25, z: 1.475 }, along: 0.5, out: 0.16 },
  time: 2.4,
};
export const PANE = { half: 0.92, low: 1.72, high: 2.82, corner: 0.16 };

export const RAMP = { half: 0.66, sill: { y: 0.785, z: 1.5 }, long: 2.12, thick: 0.06 };
export const RAIL = { x: 0.7, from: 1.6, to: 2.85, thick: 0.03, high: 0.92 };

export const LEG = {
  top: { x: 1.36, y: 1.32, z: 1.24 },
  foot: { x: 1.76, y: 0.13, z: 1.62 },
  in: 0.3,
  out: 0.46,
  pad: 0.24,
  ball: 0.13,
};
export const LEGS = [
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
];

export const MAN = { tall: 1.8 };

export interface StrutPose {
  y: number;
  z: number;
  length: number;
  lean: number;
}
export function strut(angle: number, out = {} as StrutPose): StrutPose {
  const { hinge: h, strut: s } = DOOR,
    c = Math.cos(angle),
    n = Math.sin(angle);
  out.y = h.y - s.along * c + s.out * n;
  out.z = h.z + s.along * n + s.out * c;
  out.length = Math.hypot(out.y - s.foot.y, out.z - s.foot.z);
  out.lean = Math.atan2(out.z - s.foot.z, out.y - s.foot.y);
  return out;
}
