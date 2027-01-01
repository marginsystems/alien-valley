import type { Creature } from '../../src/animal/creature.ts';
import type { WildGroup } from '../../src/animal/types.ts';

declare global {
  var models: Creature[];
  var flock: WildGroup;
  var flockPhoto: (seconds: number, near: boolean) => void;
}
