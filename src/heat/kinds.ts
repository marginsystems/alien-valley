import { grow } from '../animal/genome.ts';
import type { Form, Wish } from '../animal/types.ts';
import type { Kind } from '../game/types.ts';
import { Stalker } from './stalker.ts';

interface Breed {
  form: Form;
  seed: number;
  height: number;
  many: number;
  mood: string;
}

const KINDS: Breed[] = [
  {
    form: 'skink',
    seed: 16,
    height: 0.52,
    many: 2,
    mood: 'Hardly there. Follows you, and stands still when you turn round.',
  },
  {
    form: 'strider',
    seed: 21,
    height: 2.1,
    many: 1,
    mood: 'A bend in the light, taller than you. Comes near when you stand still and look for its warmth.',
  },
];
export const wishOf = (k: Pick<Breed, 'form' | 'height'>): Wish => ({ form: k.form, height: k.height });
export const VEILED = KINDS.map((k, i) => {
  const plan = grow(k.seed, wishOf(k));
  return {
    wave: 0,
    young: 0,
    calm: 5,
    slow: 9,
    fast: 24,
    index: 8 + i,
    ...k,
    wish: wishOf(k),
    plan,
    name: plan.name,
    veiled: true,
    mind: Stalker,
  } satisfies Kind;
});
