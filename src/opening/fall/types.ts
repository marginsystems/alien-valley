import type { Camera, Color, Vector3, WebGLRenderer } from 'three';

export interface FallState {
  high: number;
  heading: number;
  pitch: number;
  roll: number;
  heat: number;
  cloud: number;
  sun: Vector3;
}

export interface FallLight {
  sky: Color;
  sun: Color;
  glow: Color;
  flicker: number;
}

export interface FallOptions {
  renderer: WebGLRenderer;
  quality?: number;
  assets?: string;
}

export interface Fall {
  update(dt: number, state: FallState): void;
  render(camera: Camera): void;
  light(out?: Partial<FallLight>): FallLight;
  warm(): void;
  dispose(): void;
}
