import * as plain from './animal/standin.ts';
import * as bare from './game/standin.ts';
import type { createDrones as MakeDrones } from './drone/index.ts';
import type { createHeat as MakeHeat } from './heat/index.ts';
import type { createPeople as MakePeople } from './people/index.ts';
import type { createPod as MakePod } from './pod/index.ts';
import type { createRides as MakeRides } from './ride/index.ts';
import type { createSkin as MakeSkin } from './skin/index.ts';
import type { createStorm as MakeStorm } from './storm/index.ts';
import type { createTool as MakeTool } from './tool/index.ts';
import type { createWorld as MakeWorld } from './world/index.ts';

const all = import.meta.glob<Record<string, unknown>>([
    './world/index.ts',
    './skin/index.ts',
    './storm/index.ts',
    './pod/index.ts',
    './tool/index.ts',
    './ride/index.ts',
    './heat/index.ts',
    './people/index.ts',
    './drone/index.ts',
  ]),
  ask = new URLSearchParams(globalThis.location?.search);
const from = async <F>(folder: string, name: string, other: unknown): Promise<F> =>
  all[`./${folder}/index.ts`] && !ask.get('bare')?.includes(folder)
    ? ((await all[`./${folder}/index.ts`]())[name] as F)
    : (other as F);
export const createWorld = await from<typeof MakeWorld>('world', 'createWorld', plain.createWorld);
export const createSkin = await from<typeof MakeSkin>('skin', 'createSkin', plain.createSkin);
export const createStorm = await from<typeof MakeStorm>('storm', 'createStorm', bare.createStorm);
export const createPod = await from<typeof MakePod>('pod', 'createPod', bare.createPod);
export const createTool = await from<typeof MakeTool>('tool', 'createTool', bare.createTool);
export const createRides = await from<typeof MakeRides | null>('ride', 'createRides', null);
export const createHeat = await from<typeof MakeHeat | null>('heat', 'createHeat', null);
export const createPeople = await from<typeof MakePeople | null>('people', 'createPeople', null);
export const createDrones = await from<typeof MakeDrones | null>('drone', 'createDrones', null);
