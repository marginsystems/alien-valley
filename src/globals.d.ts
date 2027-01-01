import type * as Three from 'three';
import type { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
import type { Creature } from './animal/creature.ts';
import type { Drones } from './drone/index.ts';
import type { Film, Live } from './film/types.ts';
import type { Bot } from './game/bot.ts';
import type { Explorer } from './game/explorer.ts';
import type { Game } from './game/game.ts';
import type { Input } from './game/input.ts';
import type { plate } from './game/plate.ts';
import type { Profile } from './game/profile.ts';
import type { Keys } from './game/types.ts';
import type { Hud } from './game/ui.ts';
import type { valley } from './game/valley.ts';
import type { Voices } from './game/voice.ts';
import type { Heat } from './heat/types.ts';
import type { Room } from './net/room.ts';
import type { Together } from './net/together.ts';
import type { Ticket } from './net/types.ts';
import type { Conductor } from './opening/index.ts';
import type { People } from './people/types.ts';
import type { Pod } from './pod/types.ts';
import type { Rides } from './ride/types.ts';
import type { Sound } from './sound.ts';
import type { Storm } from './storm/types.ts';
import type { Tool } from './tool/types.ts';
import type { World } from './world/types.ts';

export interface Parts {
  T: typeof Three;
  Bot: typeof Bot;
  plate: typeof plate;
  Voices: typeof Voices;
  Sound: typeof Sound;
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  world: World;
  storm: Storm;
  pod: Pod;
  tool: Tool;
  hud: Hud;
  input: Input;
  valley: typeof valley;
  listen(on?: boolean, start?: boolean): void;
  rides: Rides | undefined;
  heat: Heat | undefined;
  people: People | undefined;
  drones: Drones | undefined;
  net: Together;
  room: Room;
  profile: Profile;
  self: Explorer;
  opening: Conductor;
}

export interface Arcade {
  realtime?: {
    session?(): Promise<Ticket | null | undefined>;
  };
}

declare global {
  var marks: string[];
  var parts: Parts;
  var game: () => Game;
  var step: (dt: number, want: Keys | null) => void;
  var ready: boolean | string | undefined;
  var bot: Bot | null;
  var film: Film;
  var live: Live;
  var OWA: Arcade | undefined;
  var one: Creature | undefined;
}
