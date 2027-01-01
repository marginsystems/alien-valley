import type { Creature } from '../animal/creature.ts';
import type { Form, Grown, Plan, Wish } from '../animal/types.ts';
import type { Walker } from '../animal/walker.ts';
import type { Veiled } from '../heat/types.ts';
import type { Other } from '../net/types.ts';
import type { PlainSkin, Skin, SkinOptions } from '../skin/types.ts';
import type { Storm } from '../storm/types.ts';
import type { Circle, Place, Point, Point3 } from '../world/types.ts';
import type { Herd, Mind } from './herd.ts';

export interface Temper {
  wave: number;
  many: number;
  young: number;
  calm: number;
  slow: number;
  fast: number;
  mood: string;
  curious?: boolean;
  bold?: boolean;
  lazy?: boolean;
  file?: boolean;
}

export type MindClass = new (a: Creature, herd: Herd, seed: number, place: number, young: boolean) => Mind;

export interface Kind extends Temper {
  form: Form;
  seed: number;
  plan: Plan;
  name: string;
  index: number;
  coat?: number;
  height?: number;
  wish?: Wish;
  veiled?: boolean;
  mind?: MindClass;
}

export interface Valley {
  number: number;
  species: Kind[];
  kinds: Kind[];
}

export interface You extends Point3 {
  vx: number;
  vz: number;
  speed: number;
  crouch: number;
  hidden: boolean;
  yaw?: number;
  heat?: boolean;
  who?: Other;
}

export type Threat = { x: number; z: number; stay?: undefined } | { stay: true };

export type Call = 'talk' | 'alarm' | 'warn';

export type Doing =
  'feed' | 'look' | 'step' | 'move' | 'come' | 'flee' | 'warn' | 'charge' | 'storm' | 'stay' | Stalking;
export type Stalking = 'drift' | 'slip' | 'circle' | 'visit' | 'freeze';

export interface Round extends Circle {
  i?: number;
}

export interface HerdPlace extends Point {
  round?: Round;
}

export interface Move extends Point {
  run?: boolean;
  crouch?: boolean;
  jump?: boolean;
  scan?: boolean;
}

export interface Keys extends Move {
  turnX: number;
  turnY: number;
  hits: string[];
  brake?: boolean;
  zoom?: number;
}

export interface Make {
  skin(options: Omit<SkinOptions, 'light' | 'renderer'>): Skin | PlainSkin;
  grow(seed: number, wish: Wish): Promise<Grown>;
}

export interface Raised extends Grown {
  base: Skin | PlainSkin;
  trial?: Creature;
}

export interface Job extends Promise<Raised> {
  ready?: Raised;
}

export interface Passer {
  a: Resident;
  w: Walker;
  id: number;
  kind: Kind;
  do: 'pass';
  fear: number;
  heading: number;
  young?: undefined;
  herd?: undefined;
  departing?: undefined;
  anger?: undefined;
  speak?: undefined;
  lent?: boolean;
}

export interface Resident extends Creature {
  id?: number;
  met?: boolean;
  said?: number;
  veiled?: Veiled | null;
}

export type Animal = Mind | Passer;

export interface Birth {
  young?: boolean;
  herd?: Herd | null;
  id?: number;
}

export type GameStorm = Pick<
  Storm,
  'phase' | 'eta' | 'wind' | 'shelter' | 'start' | 'update' | 'at' | 'clear' | 'dispose'
> &
  Partial<Omit<Storm, 'sound'>> & { sound(ctx: BaseAudioContext, out: AudioNode): unknown };

export interface Home extends Place {
  y?: number;
}
