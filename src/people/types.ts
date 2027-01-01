import type { Group, Material, PerspectiveCamera, Quaternion, Scene, Vector3, WebGLRenderer } from 'three';
import type { Point3, Quality, World } from '../world/types.ts';
import type { Body } from './body.ts';
import type { Motion } from './motion.ts';
import type { Paint } from './paint.ts';

export interface Look {
  suit: string;
  trim: string;
  visor: string;
  patch: number;
}

export interface Floor {
  half?: number;
  height(x: number, z: number): number;
}

export interface Chair {
  eye: Vector3;
  turn: Quaternion;
  hands?: { wrist: Point3 }[] | null;
}

export interface ExplorerState {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  crouch: number;
  air: boolean;
  scan: boolean;
  seat: Chair | null;
}
export type Sitting = Pick<ExplorerState, 'yaw' | 'pitch'> & { seat: Chair };

export interface Footstep {
  kind: 'step';
  side: number;
  x: number;
  z: number;
  heading: number;
  force: number;
}
export interface Landing {
  kind: 'land';
  force: number;
}
export type StepSound = Footstep | Landing;

export interface StridePlace {
  x: number;
  y?: number;
  z: number;
  yaw: number;
  vx?: number;
  vz?: number;
}
export interface StrideWant {
  x: number;
  y?: number;
  z: number;
  vx: number;
  vz: number;
  face: number;
  strafe?: boolean;
  dip: number;
}
export interface Stride {
  flat: number | null;
  readonly yaw: number;
  contacts?: boolean[] | null;
  place(at: StridePlace): void;
  step(want: StrideWant, tempo?: number): void;
  read(body: Body): unknown;
}
export interface Engine {
  name: string;
  tick: number;
  join(ground: Floor): Stride;
}
export interface EngineModule {
  file(): string;
  open(bytes: ArrayBuffer, stand: () => Group): Engine | Promise<Engine>;
}

export interface ExplorerOptions {
  name?: string;
  look?: Partial<Look>;
  close?: boolean;
  cabin?: { dress(material: Material): unknown } | null;
}
export interface Explorer {
  name: string;
  group: Group;
  head: Vector3;
  steps: StepSound[];
  motion: Motion;
  set(change?: { name?: string; look?: Partial<Look> | null }): void;
  update(dt: number, input: ExplorerState): void;
  sit(input: Sitting, inside: boolean, reading: boolean): void;
  remove(): void;
}

export interface PeopleOptions {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  world: Pick<World, 'light' | 'ground'> & Partial<Pick<World, 'step'>>;
  quality?: Quality;
  recorded?: boolean;
  assets?: string;
}
export interface People {
  add(options?: ExplorerOptions): Explorer;
  all: Set<Explorer>;
  engine: string;
  paint: Paint;
  readonly ready: boolean;
  dispose(): void;
}
