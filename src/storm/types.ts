import type { Object3D, PerspectiveCamera, Scene, ShaderMaterial, Vector3, WebGLRenderer } from 'three';
import type { Point, Quality, Uniforms, World } from '../world/types.ts';

export type StormPhase = 'calm' | 'coming' | 'here' | 'passing';

export interface StormSurge {
  index: number;
  age: number;
  opening: number;
}

export interface StormStart {
  from?: number;
  warn?: number;
  hold?: number;
  strength?: number;
  seed?: number;
  lightning?: number;
}

export interface StormRoom extends Point {
  heading?: number;
  width?: number;
  depth?: number;
}

export interface StormAir {
  uniforms: Uniforms;
  helpers: Object3D[];
  materials: ShaderMaterial[];
  readonly on: boolean;
  low(x: number, z: number): number;
}

export type StormHeard = Pick<Storm, 'phase' | 'eta' | 'shelter'>;

export interface StormSound {
  out: GainNode;
  update(storm: StormHeard, wind: Point, thick: number): void;
  thunder(strength: number, metres: number, n?: number): void;
  dispose(): void;
}

export interface Storm {
  readonly surge: StormSurge | null;
  follow: boolean;
  readonly phase: StormPhase;
  readonly eta: number;
  readonly time: number;
  readonly end: number;
  readonly lull: number;
  shelter: number;
  room: StormRoom | null;
  wind: Vector3;
  air: StormAir;
  start(wish?: StormStart): void;
  update(dt: number, at?: Vector3 | null): void;
  at(x: number, z: number): number;
  ease(seconds?: number): void;
  flash(strength?: number, x?: number, z?: number, y?: number): void;
  sound(ctx: BaseAudioContext, out: AudioNode): StormSound;
  clear(): void;
  dispose(): void;
}

export interface StormOptions {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  world: World;
  quality?: Quality;
}
