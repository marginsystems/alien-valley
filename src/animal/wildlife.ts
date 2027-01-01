import type { Camera, Scene, WebGLRenderer } from 'three';
import { clamp } from './random.ts';
import type { WildAnimal, WildGroup, WildOptions, WildWorld } from './types.ts';

export interface Relay {
  live?: boolean;
  clock?: number | null;
  turn?: number;
}
export type Clock = (dt: number, room?: Relay | null) => number;
export interface Wildlife {
  animals: WildAnimal[];
  ready: Promise<void[]>;
  update(dt: number, room?: Relay | null): void;
  dispose(): void;
}
export type Factory = (options: WildOptions) => WildGroup | Promise<WildGroup>;
export interface Wilds {
  valley: { number: number };
  world: WildWorld;
  renderer?: WebGLRenderer | null;
  scene: Scene;
  camera: Camera;
}

export function valleyClock(): Clock {
  let seconds = 0,
    stamp: number | null = null,
    turn: number | undefined;
  return (dt, room) => {
    seconds += dt;
    const at = room?.clock as number;
    if (!room?.live) {
      stamp = null;
      return seconds;
    }
    if (!Number.isFinite(at)) return seconds;
    if (stamp === null || room.turn !== turn) {
      turn = room.turn;
      seconds = stamp = at;
    } else if (at > stamp) {
      const error = at - seconds,
        limit = Math.min(0.11 * (at - stamp), dt * 0.9);
      seconds = error > 0.65 ? at : seconds + clamp(error * 0.28, -limit, limit);
      stamp = at;
    }
    return seconds;
  };
}

const flock: Factory = (options) => import('./flight.ts').then((m) => m.createFlock(options));
const burrow: Factory = (options) => import('./worm.ts').then((m) => m.createWorms(options));

export function startWildlife(
  { valley, world, renderer, scene, camera }: Wilds,
  factories: Factory[] = [flock, burrow],
): Wildlife {
  const clock = valleyClock(),
    animals: WildAnimal[] = [],
    live: WildGroup[] = [],
    controller = new AbortController();
  const options = {
    seed: valley.number,
    world,
    renderer: renderer as WebGLRenderer | undefined,
    scene,
    camera,
    signal: controller.signal,
  };
  let seconds = 0;
  const ready = Promise.all(
    factories.map(async (make, i) => {
      let group: WildGroup | undefined;
      try {
        group = await make(options);
        if (options.signal.aborted) {
          group.dispose();
          return;
        }
        group.at(seconds);
        live[i] = group;
        animals.length = 0;
        for (const g of live) if (g) animals.push(...g.animals);
      } catch (e) {
        group?.dispose();
        if (!options.signal.aborted) console.warn('Could not grow valley wildlife', e);
      }
    }),
  );
  return {
    animals,
    ready,
    update(dt, room) {
      seconds = clock(dt, room);
      for (const group of live) group?.at(seconds);
    },
    dispose() {
      controller.abort();
      for (const group of live) group?.dispose();
      live.length = animals.length = 0;
    },
  };
}
