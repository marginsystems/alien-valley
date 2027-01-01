export type Triple = [number, number, number];
export const K = 0.7;

export const TYRE = 1.56,
  SQUASH = 0.1,
  WHEEL = { x: 3.44, z: 6.1, half: 0.62, rest: -2.02, top: -1.6, low: -3.16 };
export const BELT = {
  x: 2.06,
  z: 2.1,
  half: 0.45,
  rest: -2.99,
  top: -1.95,
  low: -4.45,
  r: 0.5,
  span: 0.86,
  sprocket: 0.44,
};
export const REST = (TYRE - SQUASH - WHEEL.rest) * K;
export const HULL = { half: 1.95, front: 8.05, back: -8.1, floor: 0.08, roof: 2.05 };
export const AXLE = { x: 0.68, y: -1.96, long: Math.hypot(3.44 - 0.68, 0.1), tilt: Math.atan2(0.1, 3.44 - 0.68) };

export const UNITS = [
  { wheel: true, side: 1, end: 1 },
  { wheel: true, side: -1, end: 1 },
  { wheel: false, side: 1, end: 1 },
  { wheel: false, side: -1, end: 1 },
  { wheel: false, side: 1, end: -1 },
  { wheel: false, side: -1, end: -1 },
  { wheel: true, side: 1, end: -1 },
  { wheel: true, side: -1, end: -1 },
].map((u, i) => {
  const p = u.wheel ? WHEEL : BELT;
  return {
    ...u,
    i,
    x: u.side * p.x,
    z: u.end * p.z,
    rest: p.rest,
    top: p.top,
    low: p.low,
    share: u.wheel ? 0.16 : 0.09,
  };
});
export type Unit = (typeof UNITS)[number];

export const STEER = { front: 0.5, rear: -0.3 };
export const PACE = { top: 12.6, boost: 15.3, back: 5.2 };
export const RANGES = [PACE.top, 4.5, 8.5, PACE.top];
export function shift(range: number, key: string, speed: number): number {
  if (key === 'Digit0' || key === 'Auto') return 0;
  const delta = key === 'BracketLeft' || key === 'Minus' ? -1 : key === 'BracketRight' || key === 'Equal' ? 1 : 0;
  if (!delta) return range;
  const auto = Math.abs(speed) > RANGES[2] ? 3 : Math.abs(speed) > RANGES[1] ? 2 : 1;
  return Math.max(1, Math.min(3, (range || auto) + delta));
}
export const BRACE = { half: 0.352, y: 1.062, reach: 0.454 };
export const LADDER = { x: 2.25, half: 0.38, low: -2.72, high: 1.49, pitch: 0.475 };
export const HELM = { at: [0.62, 1.271, 5.09] as Triple, tilt: 0.72, radius: 0.247, lock: 0.7 };
export const PEDAL = {
  pads: [
    [0.405, 0.151],
    [0.835, 0.174],
  ] as [number, number][],
  y: 0.396,
  z: 5.97,
  tilt: 0.52,
  half: 0.107,
  depth: 0.018,
};
export const DIAL_MPS = 40 * 0.44704;

export const swing = (y: number): number => Math.asin(Math.max(-1, Math.min(1, (y - AXLE.y) / AXLE.long))) - AXLE.tilt;
export const hubX = (y: number): number => AXLE.x + Math.sqrt(Math.max(0, AXLE.long ** 2 - (y - AXLE.y) ** 2));

export const SEATS: Triple[] = [
  [0.62, 1.72, 4.68],
  [-0.62, 1.72, 4.68],
  [0.62, 1.72, 3.05],
  [-0.62, 1.72, 3.05],
];
export const DOOR = { x: 4.6, z: 0 };
