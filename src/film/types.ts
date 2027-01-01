import type * as Three from 'three';
import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Creature, Nursery } from '../animal/creature.ts';
import type { Pilot } from '../animal/pilot.ts';
import type { Form, Grown, Plan, Wish } from '../animal/types.ts';
import type { Chase } from '../camera.ts';
import type { mix, StepSound, Timed } from '../sound.ts';
import type { Ground, Place, Point, World } from '../world/types.ts';
import type { Reel } from './reel.ts';

export type Vec = [number, number, number];
export type Pace = number | 'walk' | 'trot' | 'top';
export type Act = [at: number, pace: Pace, turn?: number];
export type Range = number | [number, number];

export interface CastLine extends Place {
  seed: number;
  form: Form | null;
  pace?: Pace;
  act?: Act[];
  warm?: number;
  back?: number;
  wish?: Wish;
}

export interface ShotCamera {
  on?: 'head' | 'feet';
  side: Range;
  far: Range;
  up?: Range;
  fov?: Range;
  even?: boolean;
  lift?: Range;
  lead?: Range;
  hold?: number;
  world?: boolean;
  sway?: number;
  stand?: Point & { y?: Range };
}

export interface Shot {
  secs: number;
  cast: CastLine[];
  camera: ShotCamera;
  star?: number;
}

export type Heard = Timed<StepSound>;
export type Beat = [at: number, speed: number, turn?: number];

export interface Piloted extends Creature {
  pilot: Pilot;
}

export interface Actor extends Piloted {
  act: Beat[];
  way: number;
  line: CastLine;
}

export interface Bred extends Pick<Plan, 'name' | 'form' | 'height' | 'walk' | 'trot' | 'top'> {
  size: number;
  kind: Plan['skin']['kind'];
}

export interface Film {
  mix: typeof mix;
  T: typeof Three;
  scene: Scene;
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
  world: World & { render?(): void };
  ground: Ground;
  animals: Piloted[];
  nursery: Nursery;
  chase: Chase;
  reel: Reel;
  readonly now: Piloted | null;
  grow(seed: number, wish?: Wish, place?: Place): Promise<Bred>;
  put(grown: Grown, place: Place): Piloted;
  focusOn(a: Piloted): void;
  clear(): void;
  advance(dt: number): void;
  draw(dt: number): void;
  look(eye: Vec, at: Vec, fov?: number): void;
}

export type Live = Pick<Film, 'animals' | 'camera' | 'ground' | 'now'>;
