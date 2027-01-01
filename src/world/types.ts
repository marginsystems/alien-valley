import type { Shape } from './flora.ts';
import type {
  BufferGeometry,
  Camera,
  Color,
  DataArrayTexture,
  DataTexture,
  IUniform,
  Light,
  Mesh,
  ShaderMaterial,
  PerspectiveCamera,
  Scene,
  Texture,
  Vector2,
  Vector3,
  Vector4,
  WebGLRenderer,
  WebGLRenderTarget,
} from 'three';
import type { GroundInfo } from './ground.ts';

export interface Point {
  x: number;
  z: number;
}

export interface Point3 extends Point {
  y: number;
}

export interface Place extends Point {
  heading: number;
}

export interface Circle extends Point {
  r: number;
}

export interface NamedPlace extends Circle {
  name: string;
}

export interface Start extends Place {
  run?: number;
}

export type Quality = number;

export type Uniforms = Record<string, IUniform<unknown>>;

export type Shaded<U> = ShaderMaterial & { uniforms: U };

export type Rgb = [number, number, number];

export type Quat = [number, number, number, number];

export interface HeightGrid {
  n: number;
  cell: number;
  data: Float32Array<ArrayBuffer>;
}

export interface GroundPieces {
  shift: Int16Array;
  relief: Int16Array;
  step: number;
}

export interface Stones {
  count: number;
  X: Float32Array;
  Y: Float32Array;
  Z: Float32Array;
  S: Float32Array;
  K: Uint8Array;
  turn(i: number, out: number[]): number[];
  above(x: number, z: number, soil: number): number;
}

export type Way = (k: number, out?: Point) => Point;

export interface Ground {
  half: number;
  starts: Start[];
  dip: [number, number];
  grids: HeightGrid[];
  pieces: GroundPieces;
  stones: Stones;
  places: NamedPlace[];
  solids: Circle[];
  roads: Point[][];
  height(x: number, z: number): number;
  base(x: number, z: number): number;
  stone(x: number, z: number): number;
  normal<P extends Point3>(x: number, z: number, out: P, radius?: number): P;
  path: Way;
  roam: Way;
  push(p: Point, radius?: number): boolean;
  room(x: number, z: number): number;
  free(p: Point, radius?: number): boolean;
  end(x: number, z: number, margin?: number): number;
  hold(p: Point, margin?: number): boolean;
  river: RiverRow[];
  pools: Pool[];
  planted: Growth | null;
  wet: Uint8Array;
  within(pool: number, x: number, z: number, more?: number): boolean;
  stream(x: number, z: number, out?: Partial<Stream>): Stream | null;
  deep(x: number, z: number, soil?: number): number;
}

export interface Sun {
  direction: Vector3;
  color: Color;
  readonly intensity: number;
  light: Light;
}

export interface WorldLight {
  sunDirection: IUniform<Vector3>;
  sunColor: IUniform<Color>;
  skyColor: IUniform<Color>;
  groundColor: IUniform<Color>;
  hazeColor: IUniform<Color>;
  hazeDensity: IUniform<number>;
}

export interface LandMaps {
  uHeightNear: IUniform<DataTexture>;
  uHeightFar: IUniform<DataArrayTexture>;
  uRelief: IUniform<DataTexture>;
  uPieces: IUniform<DataTexture>;
  uLandNear: IUniform<DataTexture>;
  uLandFar: IUniform<DataArrayTexture>;
  uCoverNear: IUniform<DataTexture>;
  uGroundColour: IUniform<DataArrayTexture>;
  uGroundRelief: IUniform<DataArrayTexture>;
}

export interface WeatherUniforms {
  uFront: IUniform<Vector4>;
  uFullSun: IUniform<Color>;
  uCloud: IUniform<Vector4>;
  uCloudSky: IUniform<Color>;
  uCloudGlow: IUniform<Color>;
  uUnder: IUniform<Vector2[]>;
  uAir: IUniform<Color>;
  uWind: IUniform<Vector3>;
  uKeep: IUniform<number>;
  uDrift: IUniform<Vector4>;
}

export interface LightUniforms {
  uSkyBase: IUniform<DataTexture>;
  uFilm: IUniform<Vector4>;
  uGrains: IUniform<number>;
  uSunDirection: IUniform<Vector3>;
  uHaze: IUniform<number>;
  uBounce: IUniform<Color>;
  uSoil: IUniform<Color>;
  uNow: IUniform<number>;
  uNoise: IUniform<DataTexture>;
  uPrints: IUniform<DataTexture>;
  uBodies: IUniform<Texture>;
  uBodiesAt: IUniform<Vector4>;
  uLandFine: IUniform<DataTexture>;
  uFineIn: IUniform<number>;
  uFineAt: IUniform<number>;
  uReliefAt: IUniform<number>;
}

export type WorldUniforms = LightUniforms & LandMaps & WeatherUniforms & Uniforms;

export interface FullLight {
  sun: Color;
  sky: Color;
  ground: Color;
  haze: Color;
  lamp: Color;
  strength: number;
}

export interface DayLight extends FullLight {
  target: WebGLRenderTarget;
}

export interface WeatherView {
  sun: Color;
  open: number;
  glow: Color;
  air: Color;
  wind: Vector3;
  keep: number;
  front: Point & { distance: number; high: number; deep: number; thick: number; lean: number; glow: Color };
  under(i: number, out: Vector2): void;
}

export interface Weather {
  texture: Texture;
  full: FullLight & { hour: number };
  PLACES: number;
  readonly calm: boolean;
  set(view: WeatherView): void;
  still(): void;
  day(hour: DayLight): void;
  fill(seed?: number, x?: number, z?: number): void;
  drift(share: number): void;
  dispose(): void;
}

export interface Footfall {
  x: number;
  y?: number;
  z: number;
  heading?: number;
  radius?: number;
  force?: number;
  leg?: number;
  side?: number;
  toes?: number;
  toe?: number;
  mass?: number;
}

export interface World {
  ground: Ground;
  light: WorldLight;
  weather: Weather;
  uniforms: WorldUniforms;
  sun: Sun;
  readonly today: number;
  readonly settled: boolean;
  touch(focus: Vector3): void;
  update(dt: number, view?: Camera, focus?: Vector3 | null, radius?: number, exact?: number): void;
  step(footfall: Footfall): void;
  prepareDay(step: number): Promise<void>;
  day(step: number): boolean;
  clear(keepHour?: boolean): void;
  dispose(): void;
}

export interface LandShape {
  solids: GroundInfo['solids'];
  bare: GroundInfo['bare'];
  ground(ground: Ground, info: GroundInfo): void;
}

export interface WorldOptions {
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  onProgress?: (share: number) => void;
  onLight?: (world: World) => void;
  shape?: LandShape | null;
  assets?: string;
  quality?: Quality;
}

export interface Look {
  shadow: number;
  contact: number;
  reach: Rgb;
  slide: number;
  side: number;
  shade: number;
  error: number;
  litter: number;
  texture: number;
  fine: number;
  quality: Quality;
  defines: Record<string, number | string>;
}

export type RiverRow = [x: number, z: number, level: number, half: number, ford: number];
export type Pool = [x: number, z: number, level: number, radius: number];
export type Kind = 'tree' | 'fan' | 'pipes' | 'reeds' | 'cushion' | 'tuft' | 'crystals';
export type Plant = [
  x: number,
  y: number,
  z: number,
  size: number,
  cos: number,
  sin: number,
  seed: number,
  glow: number,
  leanX: number,
  leanZ: number,
];

export interface Solid extends Circle {
  kind: Kind;
}

export interface Stream {
  level: number;
  away: number;
  half: number;
  ford: number;
  k: number;
  dx: number;
  dz: number;
  rough: number;
  still: number;
  speed: number;
}

export interface Growth {
  lists: Record<Kind, Plant[]>;
  big: Solid[];
  missed: string[];
}

export interface PlantKind {
  make: (seed: number, level: number) => ReturnType<Shape['done']>;
  shapes: number;
  near: number;
  far: number;
}

export interface Stand {
  draw(meshes: Mesh<BufferGeometry>[], sun: Vector3): void;
  dispose(): void;
}

export interface StandOptions {
  renderer: WebGLRenderer;
  uniforms: Uniforms;
  quality: Quality;
  half?: number;
}
