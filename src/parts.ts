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
export const [
  createWorld,
  createSkin,
  createStorm,
  createPod,
  createTool,
  createRides,
  createHeat,
  createPeople,
  createDrones,
] = await Promise.all([
  from<typeof MakeWorld>('world', 'createWorld', plain.createWorld),
  from<typeof MakeSkin>('skin', 'createSkin', plain.createSkin),
  from<typeof MakeStorm>('storm', 'createStorm', bare.createStorm),
  from<typeof MakePod>('pod', 'createPod', bare.createPod),
  from<typeof MakeTool>('tool', 'createTool', bare.createTool),
  from<typeof MakeRides | null>('ride', 'createRides', null),
  from<typeof MakeHeat | null>('heat', 'createHeat', null),
  from<typeof MakePeople | null>('people', 'createPeople', null),
  from<typeof MakeDrones | null>('drone', 'createDrones', null),
]);
