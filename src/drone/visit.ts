import type * as T from 'three';
import type { Relay } from '../animal/wildlife.ts';
import type { WorldLight } from './body-paint.ts';
import type { Column, Flat, Home, Point, Valley } from './types.ts';

export interface Species {
  name: string;
}

export interface Body {
  plan: { width: number; giant?: boolean };
}

export interface Walker extends Flat {
  parts: number;
  spine: { p: Point }[];
}

export interface Animal {
  a: Body;
  w: Walker;
  do?: string;
  fear: number;
  knows: number;
}

export interface Ride {
  pos: Point;
  speed: number;
  solid: { x: number; z: number; r: number }[];
}

export interface RemotePlayer {
  you?: (Point & { speed: number }) | null;
}

export interface Net {
  leads: boolean;
  room?: Relay | null;
  warden?(id: number, found: boolean): void;
}

export interface Visit {
  state: string;
  time: number;
  home: Home;
  inside: number;
  black: number;
  faint?: number;
  climb?: unknown;
  opening?: { readonly flying: boolean; readonly landing: boolean } | null;
  reading?: boolean;
  chase?: boolean;
  lamps?: boolean;
  seat: { ride: number; place: number } | null;
  valley: { number: number };
  rides: Ride[];
  minds: Animal[];
  passers: Pick<Animal, 'a' | 'w'>[];
  found: Map<Species, { at?: number }>;
  stored: Set<Species>;
  known: Set<Species>;
  scanner: { shares: Map<Species, number> };
  storm: { at(x: number, z: number): number; wind: Point };
  player: { pos: Point; eye: Point; yaw: number; speed: number; crouch: number; shake: number };
  hud?: { key(name: string, touch: string): string } | null;
  tool?: { group?: T.Object3D } | null;
  net: Net | null;
  wall(from: Point, to: Point): boolean;
  say(text: string, seconds: number, once?: string): void;
}

export interface World {
  ground: Valley;
  light: WorldLight;
}

export const columnsOfRide = (ride: Ride): Column[] =>
  ride.solid.map(({ x, z, r }) => ({ x, y: ride.pos.y, z, radius: r * 0.9, tall: 2.3 }));
