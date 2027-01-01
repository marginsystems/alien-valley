export const GROUPS = ['main', 'accent', 'screens', 'front', 'rear', 'floor', 'window', 'hatch', 'sun'] as const;
export type Group = (typeof GROUPS)[number];

export const LAMPS = [
  'main',
  'accent',
  'screens',
  'alarm front',
  'alarm rear',
  'floor',
  'led amber',
  'led green',
  'led red',
  'door lamp',
  'bench',
] as const;
export type Lamp = (typeof LAMPS)[number];

export const KINDS = [
  'paint',
  'metal',
  'rubber',
  'cloth',
  'leather',
  'web',
  'plastic',
  'prop',
  'lamp',
  'screen',
  'pitted',
  'tread',
  'glass',
  'decal',
] as const;
export type Kind = (typeof KINDS)[number];

export const kindIndex = (kind: Kind): number => KINDS.indexOf(kind);
