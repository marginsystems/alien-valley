import type {
  Data3DTexture,
  IUniform,
  Material,
  Matrix4,
  Object3D,
  PerspectiveCamera,
  Scene,
  ShaderMaterial,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import type { Plan } from '../animal/types.ts';
import type { Point3, Quality, World } from '../world/types.ts';
import type { Bodies } from './body.ts';
import type { Cold } from './cold.ts';
import type { Presence } from './sound.ts';
import type { WarmStep, WarmTrail } from './trail.ts';
import type { Veil } from './veil.ts';

export interface Dressed extends Object3D {
  material: Material | Material[];
}

export interface HeatAnimal {
  group: Object3D;
  mesh: Dressed;
  shade?: Dressed | null;
  eyes?: Dressed[];
  focus: Vector3;
  plan: Pick<Plan, 'height'> & {
    seed?: number;
    head: { length: number };
    skin?: { kind: string } | null;
  };
  skin?: { scan?: Vector4 } | null;
  walker: { head: { base: Point3; dir: Point3 }; lungs?: number };
  veiled?: Veiled | null;
}

export interface VeilAnimal extends HeatAnimal {
  shade: Dressed;
  eyes: Dressed[];
  size: number;
  plan: HeatAnimal['plan'] & Pick<Plan, 'walk' | 'top' | 'stance'>;
  walker: HeatAnimal['walker'] & { v: number; w: number };
}

export interface Warm {
  object: Object3D;
  heat: number;
  at?: undefined;
  radius?: undefined;
}

export interface WarmSpot {
  at: Point3;
  radius?: number;
  heat?: number;
  object?: undefined;
}

export type WarmPerson = Object3D | { group: Object3D };

export interface HeatView {
  animals?: HeatAnimal[];
  people?: WarmPerson[];
  warm?: (Warm | WarmSpot)[];
  storm?: number;
  eye?: Vector3 | null;
}

export interface Veiled {
  skin: ShaderMaterial;
  ball: ShaderMaterial;
  mine: { uTall: IUniform<number>; uStir: IUniform<number>; uFoot: IUniform<number> };
  stir: number;
  dispose(keep?: boolean): void;
}

export interface HeatUniforms {
  uHum: IUniform<Data3DTexture>;
  uCam: IUniform<Matrix4>;
  uStorm: IUniform<Vector4>;
  uTick: IUniform<number>;
  uPixel: IUniform<number>;
  uSun: IUniform<Vector3>;
  uWarmAt: IUniform<Vector4[]>;
  uWarmth: IUniform<number[]>;
}

export interface HeatOptions {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  world: World;
  quality?: Quality;
}

export interface Heat {
  on: boolean;
  readonly amount: number;
  zoom: number;
  fov(base: number): number;
  advance(dt: number): void;
  render(dt: number, view?: HeatView): void;
  look(): void;
  draw(camera: PerspectiveCamera, animals: HeatAnimal[]): void;
  veil(a: VeilAnimal): Veiled;
  step(e: WarmStep): void;
  sound(ctx: BaseAudioContext, out: AudioNode): Presence;
  warm(view?: HeatView): Promise<void>;
  dispose(): void;
  clear(): void;
  parts: { uniforms: HeatUniforms; bodies: Bodies; cold: Cold; trail: WarmTrail; veil: Veil };
}
