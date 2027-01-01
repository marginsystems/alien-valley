export type Vec3 = [number, number, number];

export interface SidePane {
  side: 1 | -1;
  z: number;
  y: number;
  wide: number;
  high: number;
  corner: number;
}

const DEGREE = Math.PI / 180;

export const SHIP = { x: 62, y: -0.3, z: -9, heading: -1.48, pitch: 3.2 * DEGREE, roll: -4 * DEGREE };

export const ROOM = {
  side: [
    [1.16, 0],
    [1.55, 0.4],
    [1.55, 1.46],
    [0.98, 2.06],
    [0, 2.16],
  ] as [number, number][],
  back: -2.7,
  dash: 1.28,
  nose: 2.75,
  thick: 0.4,
};

export const DOOR = {
  z: 0.81,
  wide: 1.04,
  high: 1.96,
  corner: 0.16,
  inner: 1.4,
  outer: 2,
  hinge: { x: 1.98, y: -0.02 },
  leaf: { long: 1.98, thick: 0.1 },
  port: { y: 1.46, r: 0.13 },
};

export const PANES: { front: Vec3[]; left: Vec3[]; right: Vec3[]; side: SidePane[] } = {
  front: [
    [0.82, 0.88, 2.72],
    [-0.82, 0.88, 2.72],
    [-0.7, 1.9, 2],
    [0.7, 1.9, 2],
  ],
  left: [
    [1.55, 0.88, 1.85],
    [0.9, 0.88, 2.66],
    [0.78, 1.9, 1.94],
    [1.22, 1.9, 1.5],
  ],
  right: [
    [-0.9, 0.88, 2.66],
    [-1.55, 0.88, 1.85],
    [-1.22, 1.9, 1.5],
    [-0.78, 1.9, 1.94],
  ],
  side: [
    { side: 1, z: -0.32, y: 1.12, wide: 0.52, high: 0.4, corner: 0.1 },
    { side: -1, z: 0.81, y: 1.28, wide: 0.52, high: 0.4, corner: 0.1 },
  ],
};

export const EYE: { seat: Vec3; stand: number } = { seat: [0, 1.25, 0.1], stand: 1.7 };

export const TRENCH = { from: { x: 97, z: -12.2 }, to: { x: 58.5, z: -8.7 }, half: 2.3, deep: 0.62, berm: 0.55 };

export const POD = { x: 3, z: 32, heading: 1.15 };

export const CRAWLER = { x: 14, z: -22, heading: -2.4 };
