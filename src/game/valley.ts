import { seeded } from '../animal/random.ts';
import { grow, coats } from '../animal/genome.ts';
import { VEILED } from '../heat/kinds.ts';
import type { Form } from '../animal/types.ts';
import type { Kind, Temper, Valley } from './types.ts';

export type Species = Exclude<Form, 'skink'>;

export const TEMPERS: Record<Species, Temper> = {
  grazer: {
    wave: 0,
    many: 4,
    young: 1,
    calm: 3,
    slow: 7,
    fast: 17,
    mood: 'Goes on feeding while you walk slowly. The calf stays on the far side of its mother.',
  },
  strider: {
    wave: 0,
    many: 3,
    young: 0,
    calm: 0,
    slow: 0,
    fast: 12,
    curious: true,
    mood: 'Curious. Stand still and it comes to look at you.',
  },
  crab: {
    wave: 0,
    many: 3,
    young: 0,
    calm: 1.6,
    slow: 3.2,
    fast: 8,
    mood: 'Minds nobody until you are next to it, then walks off sideways.',
  },
  runner: {
    wave: 1,
    many: 4,
    young: 1,
    calm: 4,
    slow: 17,
    fast: 30,
    mood: 'Shy. Go down low before you are near, and stay down.',
  },
  hexer: {
    wave: 1,
    many: 3,
    young: 0,
    calm: 5,
    slow: 9,
    fast: 14,
    bold: true,
    mood: 'Holds its ground. Lowers its head before it charges, and stops if you back off.',
  },
  crawler: {
    wave: 1,
    many: 3,
    young: 0,
    calm: 2,
    slow: 6,
    fast: 15,
    lazy: true,
    mood: 'Lies in the sun. Quick once it moves.',
  },
  giant: { wave: 2, many: 1, young: 0, calm: 0, slow: 0, fast: 0, mood: 'Does not notice you. Mind its feet.' },
  strand: {
    wave: 2,
    many: 3,
    young: 1,
    calm: 5,
    slow: 10,
    fast: 20,
    file: true,
    mood: 'Never stops for long. They walk in file along the same way.',
  },
};
const FIRST: Record<Species, number> = {
  grazer: 24,
  strider: 12,
  crab: 24,
  runner: 5,
  hexer: 2,
  crawler: 3,
  giant: 1,
  strand: 8,
};

export function valley(number = 1): Valley {
  const r = seeded(number * 7919 + 17),
    species: Kind[] = [],
    worn = Array.from({ length: coats }, (_, i) => i),
    dress = seeded(number * 131 + 7);
  for (let i = worn.length - 1; i > 0; i--) {
    const j = dress.int(0, i);
    [worn[i], worn[j]] = [worn[j], worn[i]];
  }
  for (const [form, temper] of Object.entries(TEMPERS) as [Species, Temper][]) {
    const seed = number === 1 ? FIRST[form] : r.int(1, 1e6),
      coat = worn[species.length],
      plan = grow(seed, { form, coat });
    species.push({ form, seed, coat, plan, name: plan.name, index: species.length, ...temper });
  }
  return { number, species, kinds: [...species, ...VEILED] };
}
export const words = (n: number): string =>
  ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'][n] ?? String(n);
export const weight = (kg: number): string =>
  kg > 1500
    ? (kg / 1000).toFixed(kg > 9950 ? 0 : 1) + ' t'
    : Math.round(kg / (kg > 200 ? 10 : 1)) * (kg > 200 ? 10 : 1) + ' kg';
export const metres = (h: number): string => h.toFixed(h < 1 ? 2 : 1) + ' m';
export const mph = (speed: number): string => Math.round((Math.abs(speed) * 3600) / 1609.344) + ' mph';
