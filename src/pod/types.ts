import type { Color, Group, Scene, Vector3, WebGLRenderer } from 'three';
import type { StormPhase } from '../storm/types.ts';
import type { Circle, Place, Point, Point3, Quality, World } from '../world/types.ts';

export interface PodPoint extends Point {
  y?: number;
}

export interface Stand extends Point3, Place {}

export interface PodLamp {
  position: Vector3;
  colour: Color;
}

export interface PodMoment {
  eye?: Vector3;
  storm?: number;
}

export type BoardPicture = HTMLCanvasElement | HTMLImageElement | ImageBitmap;

export interface BoardSpecies {
  name: string;
  legs: number;
  height: number;
  found: boolean;
  carried?: boolean;
  picture?: BoardPicture | null;
}

export interface BoardView {
  species?: BoardSpecies[];
  stored?: number | unknown[];
  carried?: number | unknown[];
  eta?: number;
  from?: number;
  phase?: StormPhase;
}

export interface PodOptions {
  renderer: WebGLRenderer;
  scene: Scene;
  world: World;
  place?: Place;
  quality?: Quality;
}

export interface Pod {
  group: Group;
  readonly open: number;
  solid: Circle[];
  stand: Stand;
  lamps?: PodLamp[];
  door(open: boolean): void;
  inside(p: PodPoint): number;
  walk(p: PodPoint, radius?: number): number | null;
  lit?(p: PodPoint): number;
  glow?(p: Vector3, win: Color, toWin: Vector3, room: Color, bulb?: Color, toBulb?: Vector3): number;
  step?(p: PodPoint, force?: number): boolean;
  slam?(): void;
  board(view: BoardView): void;
  update(dt: number, moment?: PodMoment): void;
  sound(ctx: BaseAudioContext, out: AudioNode): void;
  dispose(): void;
}

export type LandingPod = Required<Pod>;
