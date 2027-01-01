import type { WebGLRenderer } from 'three';

export interface Measured {
  high: number;
  heat: number;
  cloud: number;
  mean: number[];
  sky: number[];
  sun: number[];
  glow: number[];
  flicker: number;
}

declare global {
  interface Window {
    warmed: number;
    bench: { renderer: WebGLRenderer };
    show(t: number, yaw: number, tip: number, frame: boolean): void;
    measure(t: number): Measured;
  }
}
