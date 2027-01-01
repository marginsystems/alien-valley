export interface Flat {
  x: number;
  z: number;
}

export interface Point extends Flat {
  y: number;
}

export interface Home extends Flat {
  heading: number;
}

export interface Ground {
  height(x: number, z: number): number;
  base(x: number, z: number): number;
  room(x: number, z: number): number;
}

export type Way = (share: number, out: Flat) => unknown;

export interface Valley extends Ground {
  deep?(x: number, z: number): number;
  path: Way;
  roam: Way;
}

export interface Column extends Point {
  radius: number;
  tall: number;
}

export interface Ball extends Point {
  radius: number;
}

export interface Prey extends Point {
  speed: number;
  crouch: number;
  exposed: boolean;
  machine: boolean;
  loudness: number;
}
