import type { Find } from '../../src/game/finds.ts';
import type { Game } from '../../src/game/game.ts';
import type { Keys } from '../../src/game/types.ts';

declare global {
  var idle: () => Keys;
  var at: (o: Find, far: number, side: number) => void;
  var back: () => void;
  var keys: () => Map<string, string>;
  var fresh: () => string[];
  var was: Game;
  var said: string[];
  var clock: number;
  var seen: string[];
  var slow: string[];
  var times: number[];
  var once: boolean | undefined;
}
