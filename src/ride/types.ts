import type { Group, Mesh, PerspectiveCamera, Quaternion, Scene, SkinnedMesh, Vector3, WebGLRenderer } from 'three';
import type { Warm } from '../heat/types.ts';
import type { Circle, Place, Point, Point3, Quality, World } from '../world/types.ts';
import type { Drive } from './drive.ts';
import type { Follow } from './follow.ts';
import type { Grip } from './hands.ts';
import type { CabinLight } from './light.ts';
import type { Lamps } from './lamps.ts';
import type { Model } from './model.ts';
import type { Paint } from './paint.ts';
import type { Rig } from './rig.ts';
import type { RideSound } from './sound.ts';
import type { Puffs, Ruts, Trail } from './trail.ts';
import type { View } from './view.ts';

export interface RideWant {
  drive?: number;
  steer?: number;
  brake?: boolean;
  boost?: boolean;
  lamps?: boolean;
  gear?: number;
}

export interface Seat {
  eye: Vector3;
  turn: Quaternion;
  hands: Grip[] | null;
  side: number;
  out: Place;
}

export interface RideLook {
  seat?: number;
  yaw?: number;
  pitch?: number;
  chase?: boolean;
}

export interface Ride {
  readonly yaw: number;
  readonly speed: number;
  group: Group;
  pos: Vector3;
  hands: Grip[];
  drive: Drive;
  line: Follow;
  rig: Rig;
  body: SkinnedMesh;
  panes: SkinnedMesh;
  cabin: SkinnedMesh;
  film: Mesh;
  camera: View;
  trail: Trail;
  light: CabinLight;
  voice?: RideSound | null;
  gain: number;
  shine: number;
  glow: number;
  lit: boolean;
  far: number;
  inside: number | null;
  solid: Circle[];
  warm: Warm[];
  update(dt: number, want: RideWant | null): void;
  follow(packed: number[], dt: number): void;
  pack(): number[];
  to?(p: Point): [number, number];
  near(p: Point3, taken?: number[]): { seat: number } | null;
  seat(i: number, prefer?: number): Seat;
  view(camera: PerspectiveCamera, dt: number, look?: RideLook): void;
  leave(): void;
  keep<P extends Point3>(p: P, radius?: number): P;
  sound(ctx: BaseAudioContext, out: AudioNode): RideSound;
  remove(): void;
}

export interface RideOptions {
  renderer: WebGLRenderer;
  scene: Scene;
  world: World;
  quality?: Quality;
  at?: string;
}

export interface Rides {
  list: Ride[];
  model: Model;
  paint: Paint;
  lamps: Lamps;
  ruts: Ruts;
  puffs: Puffs;
  add(place?: Partial<Place>): Ride;
  clear(): void;
  dispose(): void;
}
