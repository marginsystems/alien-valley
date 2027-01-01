import type {
  BufferGeometry,
  Camera,
  Matrix4,
  Mesh,
  Object3D,
  Scene,
  SkinnedMesh,
  Vector3,
  WebGLRenderer,
} from 'three';
import type { SandEvent, Wave } from './burrow.ts';
import type { Laid, Skin } from '../skin/types.ts';
import type { Uniforms, WorldLight } from '../world/types.ts';

export interface Random {
  next: () => number;
  range: (lo: number, hi: number) => number;
  bell: (lo: number, hi: number) => number;
  chance: (p: number) => boolean;
  pick: <T>(list: readonly T[]) => T;
  int: (lo: number, hi: number) => number;
}
export type Triple = [number, number, number];
export type Floats = Float32Array<ArrayBuffer>;
export type Bytes = Uint8Array<ArrayBuffer>;
export type Indices = Uint32Array<ArrayBuffer>;

export type Form = 'strider' | 'runner' | 'grazer' | 'crawler' | 'hexer' | 'skink' | 'strand' | 'crab' | 'giant';
export type WildForm = 'flier' | 'sandworm';
export type Stance = 'upright' | 'sprawl' | 'arch' | 'column';
export type Face = 'long' | 'ram' | 'broad' | 'wedge' | 'bill';
export type Coat = 'hide' | 'scales' | 'smooth';
export type Surface = Coat | 'shell' | 'feathers' | 'fur';
export type Pattern = 'plain' | 'patches' | 'stripes' | 'spots' | 'saddle';
export type Motif = 'rings' | 'bands' | 'eyespots' | 'rosettes' | 'network' | 'patches' | 'stripes' | 'saddle';
export type Horns = 'none' | 'brow' | 'swept' | 'nose' | 'crest';
export type Ridge = 'none' | 'spines' | 'plates' | 'sail' | 'knobs';

export interface Wish {
  form?: Form;
  height?: number;
  young?: number;
  coat?: number;
}

export interface SkinPlan {
  kind: Coat;
  surface: Surface;
  base: string;
  back: string;
  belly: string;
  mark: string;
  horn: string;
  display: string;
  eye: string;
  pattern: Pattern;
  motif: Motif;
  patternScale: number;
  contrast: number;
  grain: number;
  lamps?: number;
  dust: number;
  seed: number;
  eyeSeed?: number;
}

export interface Girdle {
  z: number;
  kind: 'fore' | 'hind' | 'sprawl' | 'arch';
  knee: number;
  hipOut: number;
  hipDrop: number;
  footOut: number;
  footZ: number;
  bone: number[];
  lean: number;
  toe: number;
  thigh: number;
  shank: number;
  bony: number;
  sole: number;
  toes: number;
  hoof: boolean;
}

export interface CoatedHead {
  length: number;
  broad: number;
  beak?: boolean;
  skull?: number;
  brow?: number;
  face?: Face;
}

export interface Coated {
  seed: number;
  form: Form | WildForm;
  name: string;
  height: number;
  walk: number;
  top: number;
  head: CoatedHead;
  skin: SkinPlan;
  stance?: Stance;
  leg?: number;
  girdles?: Girdle[];
}

export interface HeadPlan extends CoatedHead {
  beak: boolean;
  skull: number;
  brow: number;
  face: Face;
  snout: number;
  snoutWide: number;
  profile: number;
  gape: number;
  eyes: number;
  eye: number;
  eyeAt: number;
  tusks: number;
  tilt: number;
}

export interface NeckPlan {
  length: number;
  rise: number;
  thick: number;
  n: number;
}

export interface TailPlan {
  length: number;
  thick: number;
  heavy: boolean;
  n: number;
  lift: number;
}

export interface Extras {
  horns: Horns;
  hornLength: number;
  hornPairs: number;
  ridge: Ridge;
  ridgeHeight: number;
  ears: number;
  dewlap: number;
  club: boolean;
}

export interface Plan extends Coated {
  form: Form;
  stance: Stance;
  giant: boolean;
  big: number;
  stout: number;
  pairs: number;
  legs: number;
  leg: number;
  girdles: Girdle[];
  gap: number;
  depth: number;
  width: number;
  reach: number;
  tilt: number;
  front: number;
  rear: number;
  neck: NeckPlan;
  head: HeadPlan;
  tail: TailPlan;
  extras: Extras;
  mass: number;
  agile: boolean;
  reachHead: number;
  trot: number;
}

export interface FacePlan {
  frame: [number, number, number, number];
  orbits: number[][];
  nose: Triple;
}

export interface Socket {
  centre: Triple;
  r: number;
  out: Triple;
  up: Triple;
  axis: Triple;
  close: number;
}

export type Hull = {
  position: Floats;
  normal: Floats;
  tone: Floats;
  part: Floats;
  grain: Floats;
  bone: Bytes;
  weight: Floats;
  index: Indices;
};

export interface Body extends Hull {
  face: FacePlan;
  sheets?: number[];
  eyes: Socket[];
  light?: Indices[];
}

export interface Eye {
  centre: Vector3;
  r: number;
  out: Vector3;
  up: Vector3;
  axis: Vector3;
  close: number;
}

export interface Wear {
  looks: BufferGeometry[];
  shades: BufferGeometry[];
  span: [number, number];
}

export interface Wardrobe extends Wear {
  eyes: Eye[];
  inverse: Matrix4[];
  users: number;
  keep?: boolean;
  dispose(): void;
}

export interface Grown {
  id?: number;
  plan: Plan;
  body: Body;
  laid?: Laid | null;
  shared?: Wardrobe | null;
}

export interface Seedling {
  seed: number;
  wish?: Wish;
  plain?: boolean;
}

export interface Gaze {
  x: number;
  y: number;
  z: number;
}

export interface Want {
  speed: number;
  turn: number;
  gaze: Gaze | null;
  low: number;
  call: number;
}

export interface StepEvent {
  x: number;
  y: number;
  z: number;
  normal: Vector3;
  heading: number;
  radius: number;
  force: number;
  leg: number;
  toes: number;
  toe: number;
  side: number;
  mass?: number;
}

export interface Spot {
  x: number;
  z: number;
}

export interface Land {
  height(x: number, z: number): number;
  half?: number;
  stone?(x: number, z: number): number;
  room?(x: number, z: number): number;
  path?(k: number, out?: Spot): Spot;
}

interface NoBone {
  i?: undefined;
  k?: undefined;
  seg?: undefined;
  side?: undefined;
  e?: undefined;
}
export type BonePart =
  | (Omit<NoBone, 'i'> & { part: 'spine' | 'neck' | 'tail'; i: number })
  | (NoBone & { part: 'head' | 'jaw' })
  | (Omit<NoBone, 'side'> & { part: 'ear'; side: number })
  | (Omit<NoBone, 'side' | 'e'> & { part: 'lid'; side: number; e: number })
  | (Omit<NoBone, 'k' | 'seg' | 'side'> & { part: 'leg'; k: number; seg: number; side: number });
export type RigBone = BonePart & { name: string; parent: number };

export interface RigIds {
  spine: number[];
  neck: number[];
  head: number;
  jaw: number;
  ears: number[];
  lids: number[];
  tail: number[];
  legs: number[][];
}

export interface WildHead {
  base: Vector3;
  dir: Vector3;
  blink?: number;
}

export interface WildWalker {
  head: WildHead;
  v: number;
  w: number;
}

export interface WildAnimal {
  group: Object3D;
  mesh: SkinnedMesh;
  shade: SkinnedMesh;
  eyes: Mesh[];
  focus: Vector3;
  size: number;
  plan: Coated;
  walker: WildWalker;
  wear: Wear;
  skin: Skin;
}

export interface WildGroup {
  animals: WildAnimal[];
  readonly tremor?: SandEvent | null;
  at(seconds: number, wave?: Wave | null): void;
  dispose(): void;
}

export interface WildWorld {
  ground: Land;
  light: Partial<WorldLight>;
  uniforms: Uniforms;
}

export interface WildOptions {
  seed: number;
  scene: Scene;
  world: WildWorld;
  renderer?: WebGLRenderer;
  camera?: Camera;
  signal?: AbortSignal;
}

export interface WorkerScope {
  postMessage(message: unknown, transfer: Transferable[]): void;
}

export interface Voiced {
  sound(ctx: AudioContext, out: AudioNode): void;
}
