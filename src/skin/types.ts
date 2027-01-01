import type {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  InterleavedBufferAttribute,
  MeshDepthMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Vector3,
  Vector4,
  WebGLRenderer,
} from 'three';
import type { Coat, FacePlan, SkinPlan } from '../animal/types.ts';
import type { WorldLight } from '../world/types.ts';

export type SkinLook = Pick<SkinPlan, 'kind' | 'grain'> & Partial<SkinPlan>;

export interface Wearer {
  skin: SkinLook;
  form?: string;
  height?: number;
  leg?: number;
  head?: { length?: number; broad?: number; skull?: number; brow?: number; face?: string; beak?: boolean };
  girdles?: { bone?: number[] }[];
}

export interface ScaleStyle {
  name: 'feathers' | 'shell' | 'beads' | 'shingles' | 'plates';
  lap: number;
  keel: number;
  square: number;
  ridge: number;
  belly: number;
}

export interface ScaleTable {
  low: number[];
  high: number[];
  cell: number;
  big: number;
  dims: [number, number, number];
  spots: Uint32Array<ArrayBuffer>;
  rows: number;
  cells: number;
  lost: number;
  slots: number;
  shifts: number;
  shift: Uint32Array<ArrayBuffer>;
  lists: Uint32Array<ArrayBuffer>;
}

export interface Scales extends ScaleTable {
  size?: Float32Array<ArrayBuffer>;
  many: number;
  small: number;
  grow: number;
  style: ScaleStyle;
}

export interface Laid {
  vertices: number;
  data: Float32Array<ArrayBuffer>;
  scales?: Scales | null;
  buffers?: ArrayBuffer[];
}

export interface FitMesh {
  position: ArrayLike<number>;
  normal: ArrayLike<number>;
  index?: ArrayLike<number> | null;
  tone?: ArrayLike<number> | null;
  part?: ArrayLike<number> | null;
  grain?: ArrayLike<number> | null;
}

export interface FitLook {
  kind?: string;
  grain: number;
  seed?: number;
  surface?: string;
  face?: number;
  leg?: number;
}

export interface Fitted {
  fit: DataTexture;
  body: Omit<Laid, 'data'> & { data: Laid['data'] | null };
  bytes: number;
  spots?: DataTexture;
  lists?: DataTexture;
  shift?: DataTexture;
  grid?: number[];
  dims?: number[];
  span?: number[];
}

export interface Skin {
  material: MeshPhysicalMaterial;
  eye: MeshPhysicalMaterial;
  depth: MeshDepthMaterial;
  fit(geometry: BufferGeometry, made?: Laid | null): Fitted;
  fits: Map<BufferAttribute | InterleavedBufferAttribute, Fitted>;
  kind: Coat;
  laid?: Laid | null;
  face(marks: FacePlan): void;
  scan: Vector4;
  ready(geometry: BufferGeometry): void;
  update(dt: number, moves?: { jiggle?: Vector3; blink?: number }): void;
  dispose(): void;
}

export type PlainSkin = Pick<Skin, 'eye' | 'update' | 'dispose'> &
  Partial<Omit<Skin, 'material'>> & {
    material: MeshStandardMaterial;
  };

export interface SkinOptions {
  plan: Wearer;
  light?: Partial<WorldLight>;
  renderer?: WebGLRenderer;
  laid?: Laid | null;
  twin?: Pick<Skin, 'laid' | 'fits'>;
}
