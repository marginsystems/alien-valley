import type * as T from 'three';
import type { RideWant } from '../ride/types.ts';
import type { ValleyLight } from './light.ts';
import type { Spot, Walker } from './walk.ts';

export interface Want {
  x: number;
  z: number;
  turnX: number;
  turnY: number;
  hits: string[];
  run?: boolean;
  crouch?: boolean;
  jump?: boolean;
  scan?: boolean;
}

export interface PlayerPart {
  pos: T.Vector3;
  eye: T.Vector3;
  yaw: number;
  pitch: number;
  shake: number;
  pod: Pick<Walker, 'walk'> | null;
  place(at: Spot & { heading: number }, pitch?: number): void;
  aim(camera: T.PerspectiveCamera): void;
}

export interface MindPart {
  w: { x: number; z: number };
}

export interface HerdPart {
  kind: { form: string };
  x: number;
  z: number;
  stay: number;
}

export interface GamePart {
  camera: T.PerspectiveCamera;
  herds: HerdPart[];
  state: 'title' | 'play' | 'end';
  player: PlayerPart;
  home: { x: number; z: number; heading: number };
  minds: MindPart[];
  found: Map<unknown, unknown>;
  seat: { ride: number; place: number } | null;
  next: number;
  black: number;
  shut: boolean;
  unarmed?: boolean;
  opening?: Stage | null;
  begin(place?: Spot & { heading: number }): void;
  toggleDoor(): void;
}

export interface RidePart {
  pos: T.Vector3;
  lit: boolean;
}

export interface WorldPart {
  ground: { height(x: number, z: number): number };
  light: ValleyLight;
}

export interface HudPart {
  words: { update(dt: number): void }[];
  shows: { update(dt: number): void }[];
}

export interface Stage {
  readonly flying: boolean;
  readonly landing: boolean;
  paint(dt: number): boolean;
  wake(ride: number): RideWant | null;
  view(camera: T.PerspectiveCamera, dt: number): void;
}
