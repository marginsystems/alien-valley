import type { BufferGeometry, Group, IUniform, PerspectiveCamera, Scene, Texture, WebGLRenderer } from 'three';
import type { Quality, World } from '../world/types.ts';

export type ToolMode = 'idle' | 'search' | 'scan' | 'done' | 'warn';

export interface ToolView {
  mode: ToolMode;
  name?: string;
  share?: number;
  far?: number;
  legs?: number;
  height?: number;
  count?: number;
  note?: string;
  storm?: number;
}

export interface ToolRoom {
  right: number;
  bottom: number;
}

export interface Turn {
  x: number;
  y: number;
}

export interface ToolMove {
  speed?: number;
  crouch?: number;
  turn?: Turn;
  raise?: number;
  storm?: number;
  room?: ToolRoom;
}

export interface ToolGlove {
  geometry: BufferGeometry;
  grain: IUniform<Texture>;
}

export interface ToolOptions {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  world: World;
  quality?: Quality;
}

export interface Tool {
  group?: Group;
  glove?: ToolGlove;
  triangles?: number;
  update(dt: number, move?: ToolMove): void;
  stow?(away: boolean, immediate?: boolean): void;
  show(view: ToolView): void;
  sound(ctx: BaseAudioContext, out: AudioNode): void;
  click(): void;
  tick(share?: number): void;
  done(): void;
  warn(): void;
  dispose(): void;
}

export type Scanner = Required<Tool>;
