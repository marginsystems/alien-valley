export interface Debris {
  name: string;
  u: number;
  v: number;
  turn: number;
  tip: number;
  roll: number;
  sunk: number;
  scale?: number;
  radius?: number;
  long?: number;
}

export const DEBRIS: Debris[] = [
  { name: 'nacelle_torn', u: 14.8, v: 1.35, turn: 0.42, tip: 0.1, roll: 0.15, sunk: 0.2, radius: 0.52, long: 0.85 },
  { name: 'skin0', u: 30.6, v: 3.55, turn: 0.5, tip: -0.1, roll: -0.32, sunk: 0.06, radius: 0.42, long: 0.3 },
  { name: 'box', u: 31.9, v: 2.75, turn: -0.7, tip: 0.05, roll: 0.12, sunk: 0.035 },
  { name: 'lid', u: 32.7, v: 4.35, turn: 1.9, tip: -0.12, roll: 0.05, sunk: 0.02 },
  { name: 'bottle', u: 30.2, v: 5.3, turn: 1.1, tip: 0.1, roll: 0, sunk: 0.03 },
  { name: 'truss', u: 28.3, v: 3.9, turn: 1, tip: 0, roll: 0.1, sunk: 0.05, radius: 0.3, long: 0.5 },
  { name: 'tank', u: 25.9, v: 4.7, turn: 0.3, tip: 0.2, roll: 0.1, sunk: 0.09, radius: 0.42 },
  { name: 'cable', u: 33.1, v: 3.1, turn: 0.2, tip: 0, roll: 0, sunk: 0.004 },
  { name: 'tiles', u: 33.4, v: 5.1, turn: 0.8, tip: 0, roll: 0, sunk: 0.008 },
  { name: 'skin4', u: 32.2, v: 5.9, turn: 2.2, tip: 0.1, roll: -0.1, sunk: 0.02 },
  { name: 'glass', u: 39.4, v: 1.9, turn: 0.4, tip: 0, roll: 0, sunk: 0 },
  { name: 'tiles', u: 40.6, v: 0.7, turn: 2.5, tip: 0, roll: 0, sunk: 0.01 },
  { name: 'skin5', u: 40.2, v: 2.6, turn: 0.9, tip: 0.05, roll: 0.1, sunk: 0.015 },
  { name: 'thruster', u: 29.5, v: 2.55, turn: 0.6, tip: 0.3, roll: 0.2, sunk: 0.04 },
  { name: 'skin3', u: 27, v: 2.9, turn: 1.3, tip: -0.2, roll: 0.35, sunk: 0.08 },
  { name: 'foil', u: 31.2, v: 6.7, turn: 0.2, tip: 0, roll: 0.05, sunk: 0.02 },
  { name: 'bar', u: 33, v: 7, turn: 0.9, tip: 0.04, roll: 0, sunk: 0.02 },
  { name: 'dish', u: 38.6, v: -3.3, turn: 2.4, tip: 0.15, roll: -0.1, sunk: 0.03, radius: 0.3 },
  { name: 'skin2', u: 36.9, v: -4, turn: 0.3, tip: 0.1, roll: 0.2, sunk: 0.05 },
  { name: 'lid', u: 33.2, v: -3.5, turn: -0.6, tip: 0.2, roll: -0.15, sunk: 0.05, scale: 0.8 },
  { name: 'tiles', u: 35, v: -3.1, turn: 1.7, tip: 0, roll: 0.1, sunk: 0.01 },
  { name: 'cable', u: 28.9, v: -2.9, turn: 1.9, tip: 0, roll: 0, sunk: 0.006, scale: 0.8 },
  { name: 'foot', u: 23.2, v: -2.2, turn: 2, tip: 0.05, roll: -0.1, sunk: 0.05, radius: 0.35 },
  { name: 'rib', u: 25, v: -0.7, turn: 0.7, tip: 0.1, roll: 0.05, sunk: 0.1, radius: 0.35 },
  { name: 'foil', u: 26.4, v: -3.6, turn: 2.6, tip: 0.1, roll: 0, sunk: 0.03, scale: 0.8 },
  { name: 'bar', u: 26.8, v: 0.8, turn: 2.3, tip: 0.1, roll: 0.3, sunk: 0.04, scale: 0.9 },
  { name: 'skin1', u: 21.4, v: 1.9, turn: -0.4, tip: 0.35, roll: -0.2, sunk: 0.16, radius: 0.35 },
  { name: 'skin3', u: 22, v: -0.4, turn: 2, tip: 0, roll: 0.1, sunk: 0.03 },
  { name: 'skin2', u: 18.9, v: -2.8, turn: 1.1, tip: -0.5, roll: 0.1, sunk: 0.15, scale: 1.1 },
  { name: 'truss', u: 17.4, v: -0.6, turn: -0.9, tip: 0.1, roll: 0.3, sunk: 0.1, radius: 0.3, long: 0.5 },
  { name: 'bottle', u: 19.6, v: 0.7, turn: 0.3, tip: -0.2, roll: 0, sunk: 0.07 },
  { name: 'skin4', u: 16.6, v: 2.9, turn: 0.1, tip: 0.2, roll: 0.3, sunk: 0.05 },
  { name: 'box', u: 16, v: -1.9, turn: 1.2, tip: 0.5, roll: -0.3, sunk: 0.09, scale: 0.85 },
  { name: 'skin5', u: 13.4, v: -0.5, turn: 2.9, tip: 0.1, roll: 0, sunk: 0.02, scale: 1.2 },
  { name: 'cable', u: 13, v: 2.2, turn: 2.8, tip: 0, roll: 0, sunk: 0.006 },
  { name: 'skin1', u: 10.6, v: -1.8, turn: 1.8, tip: -0.15, roll: 0.5, sunk: 0.14, scale: 0.8 },
  { name: 'rib', u: 9.6, v: 1.6, turn: -1.3, tip: 0, roll: 0.2, sunk: 0.12, scale: 0.8 },
  { name: 'tiles', u: 11.8, v: 0.5, turn: 0.1, tip: 0.1, roll: 0, sunk: 0.015 },
  { name: 'skin5', u: 7.4, v: -0.9, turn: 0.6, tip: 0.3, roll: 0, sunk: 0.03 },
  { name: 'bar', u: 5.6, v: 0.9, turn: 1.5, tip: 0.1, roll: 0.1, sunk: 0.05 },
  { name: 'tiles', u: 4.4, v: -0.7, turn: 1.2, tip: 0, roll: 0.1, sunk: 0.02 },
  { name: 'skin4', u: 2.4, v: 0.4, turn: 2.4, tip: 0.15, roll: 0.2, sunk: 0.05 },
];
