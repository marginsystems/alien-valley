import { grow } from './genome.ts';
import { Walker } from './walker.ts';
import { assemble } from './assemble.ts';
import { layOut } from '../skin/fit.ts';
import { lighter, steps } from './lighter.ts';
import type { Grown, Seedling } from './types.ts';
const flat = { half: 1e4, height: () => 0 };
export function raise({ seed, wish, plain }: Seedling): Grown {
  const plan = grow(seed, wish),
    body = assemble(plan, new Walker(plan, flat));
  body.light = steps(plan).map((size) => lighter(body, size));
  return { plan, body, laid: plain ? null : layOut(plan, body) };
}
