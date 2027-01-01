import type { You } from '../game/types.ts';
import type { Explorer, Look } from '../people/types.ts';
import type { Track } from './track.ts';

export interface SeatAt {
  ride: number;
  place: number;
}

export interface Motion {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  crouch: number;
}

export interface BodyState extends Motion {
  awake?: boolean;
  out?: boolean;
  air?: boolean;
  scan?: boolean;
  heat?: boolean;
  shut?: boolean;
  down?: boolean;
  drives?: boolean;
  keeps?: boolean;
  seat?: SeatAt | null;
}

export interface Tracked extends BodyState {
  speed: number;
}

export interface AnimalState {
  id: number;
  kind: number;
  young?: boolean;
  passer?: boolean;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  what: number;
}

export type Goal = Pick<AnimalState, 'x' | 'z' | 'yaw' | 'speed' | 'what'>;

export interface Course {
  wave: number;
  trouble: boolean;
  called: boolean;
  storms: number;
  from: number;
  since: number;
  next: number;
  day: number;
  open: boolean;
}

export interface Sky extends Course {
  count: number;
  beat: number;
}

export interface RideState {
  ride: number;
  pack: number[];
}

export interface Keep {
  sky: Sky;
  parked: RideState[];
  animals: AnimalState[];
}

export interface Packet {
  body: BodyState;
  drive: RideState | null;
  keep: Keep | null;
}

export interface Ticket {
  server: string;
  ticket: string;
}

export interface PublicProfile {
  look?: Look | null;
}

export interface PlayerInfo {
  id: string;
  name?: string;
  profile?: PublicProfile;
  state?: number[];
}

export interface GameEvent {
  c?: number[];
  h?: string;
  y?: number;
  i?: number;
  d?: boolean;
  p?: number[];
  r?: number[];
}

export type RelayMessage =
  | { t: 'welcome'; id: string; room?: string; tickMs?: number; players?: PlayerInfo[] }
  | { t: 'join'; player: PlayerInfo }
  | { t: 'leave'; id: string }
  | { t: 'profile'; id: string; profile?: PublicProfile }
  | { t: 'event'; from: string; e?: GameEvent | null }
  | { t: 'snap'; tick?: number; time: number; players: [string, ...number[]][] }
  | { t: 'error'; code: string };

export type PageMessage =
  | { t: 'hello'; v: number; ticket: string; world: string; profile: PublicProfile }
  | { t: 'state'; s: number[] }
  | { t: 'event'; e: GameEvent }
  | { t: 'profile'; profile: PublicProfile };

export interface Other {
  id: string;
  order: number;
  name: string;
  profile: PublicProfile;
  track: Track;
  heard: number;
  look: Look | null;
  body?: BodyState;
  drive?: RideState | null;
  keep?: Keep | null;
  kept?: number;
  at?: Tracked | null;
  one?: Explorer | null;
  you?: You | null;
  gone?: boolean;
}

export interface RoomEvents {
  welcome?(): void;
  join?(o: Other): void;
  leave?(o: Other): void;
  profile?(o: Other): void;
  state?(o: Other, s: number[], at: number | null): void;
  event?(o: Other, e: GameEvent): void;
}

export type RoomState = 'off' | 'asking' | 'opening' | 'in' | 'waiting' | 'elsewhere';

export type Socket = Pick<
  WebSocket,
  'readyState' | 'bufferedAmount' | 'send' | 'close' | 'onopen' | 'onmessage' | 'onclose' | 'onerror'
>;

export interface Mark {
  o: Other | null;
  x: number;
  y: number;
  z: number;
  left: number;
}
