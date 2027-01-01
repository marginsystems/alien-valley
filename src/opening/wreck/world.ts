import type * as THREE from 'three';
import type { Ground } from './trench.ts';

export interface ValleyLight {
  sunDirection: THREE.IUniform<THREE.Vector3>;
  sunColor: THREE.IUniform<THREE.Color>;
  skyColor: THREE.IUniform<THREE.Color>;
  groundColor: THREE.IUniform<THREE.Color>;
  hazeColor: THREE.IUniform<THREE.Color>;
  hazeDensity: THREE.IUniform<number>;
}

export interface ValleyWorld {
  ground: Ground;
  light: ValleyLight;
  uniforms: Record<string, THREE.IUniform>;
}

export interface OwnShadow {
  map: THREE.IUniform;
  matrix: THREE.IUniform<THREE.Matrix4>;
  texel: THREE.IUniform<number>;
  draw(group: THREE.Object3D, middle: THREE.Vector3, sun?: THREE.Vector3): void;
  dispose(): void;
}

export interface WreckState {
  here: boolean;
  smoke: number;
  sparks: number;
  broken: boolean;
}
