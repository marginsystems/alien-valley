import { seeded, smooth } from '../../animal/random.ts';

export const ALARM_ROUND = 0.9;

export type ToneName = 'chime' | 'beacon' | 'chirp' | 'unlock' | 'done' | 'ring' | 'alarm' | 'click' | 'cloud';

type Partial = [ratio: number, level: number, diesFaster: number];

interface Note {
  at: number;
  hz: number;
  level: number;
  attack: number;
  fall: number;
  partials?: Partial[];
}

interface Hiss {
  at: number;
  secs: number;
  level: number;
  seed: number;
  low?: number;
  high?: number;
  attack?: number;
  fall: number;
}

const TAU = Math.PI * 2;
const D3 = 146.83;
const A3 = 220;
const D4 = 293.66;
const FS4 = 369.99;
const A4 = 440;
const D5 = 587.33;
const E5 = 659.26;
const FS5 = 739.99;

const PURE: Partial[] = [[1, 1, 1]];
const FELT: Partial[] = [
  [1, 1, 1],
  [2, 0.22, 1.7],
  [3.01, 0.07, 2.6],
  [5.4, 0.02, 6],
];
const WOODEN_BAR: Partial[] = [
  [1, 1, 1],
  [3.93, 0.24, 4],
  [9.2, 0.06, 10],
];
const GRILLE = [
  [1, 1],
  [2, 0.1],
  [3, 0.33],
  [5, 0.2],
  [7, 0.12],
];
const GLOW: Partial[] = [
  [1, 1, 1],
  [1.003, 0.5, 1],
  [2, 0.25, 1.3],
  [3, 0.08, 1.8],
];

function silence(secs: number, rate: number): Float32Array<ArrayBuffer> {
  return new Float32Array(Math.floor(secs * rate));
}

function closeEnd(samples: Float32Array, rate: number): void {
  const length = Math.floor(0.02 * rate);
  for (let i = 0; i < length; i++) samples[samples.length - 1 - i] *= i / length;
}

function addPartial(samples: Float32Array, rate: number, note: Note, [ratio, level, diesFaster]: Partial): void {
  const first = Math.floor(note.at * rate);
  const rise = Math.ceil(note.attack * rate);
  const fall = note.fall / diesFaster;
  const count = Math.min(samples.length - first, Math.ceil((note.attack + fall * 7) * rate));
  const angle = (note.hz * ratio * TAU) / rate;
  const shrink = Math.exp(-1 / (fall * rate));
  const cos = Math.cos(angle) * shrink;
  const sin = Math.sin(angle) * shrink;
  let x = note.level * level;
  let y = 0;
  for (let i = 0; i < count; i++) {
    samples[first + i] += i < rise ? y * smooth(0, rise, i) : y;
    const turned = x * cos - y * sin;
    y = x * sin + y * cos;
    x = turned;
  }
}

function addNote(samples: Float32Array, rate: number, note: Note): void {
  for (const partial of note.partials ?? PURE) addPartial(samples, rate, note, partial);
}

function addHiss(samples: Float32Array, rate: number, hiss: Hiss): void {
  const { at, secs, level, seed, low = 0, high = 1, attack = 0.002, fall } = hiss;
  const luck = seeded(seed);
  const first = Math.floor(at * rate);
  const count = Math.min(samples.length - first, Math.floor(secs * rate));
  let bright = 0;
  let dark = 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    bright += (luck.next() * 2 - 1 - bright) * high;
    dark += (bright - dark) * low;
    samples[first + i] += level * (bright - dark) * smooth(0, attack, t) * Math.exp(-t / fall);
  }
}

function chime(rate: number): Float32Array<ArrayBuffer> {
  const samples = silence(3.4, rate);
  addNote(samples, rate, { at: 0, hz: A4, level: 0.42, attack: 0.014, fall: 0.75, partials: FELT });
  addNote(samples, rate, { at: 0.52, hz: D5, level: 0.4, attack: 0.014, fall: 0.95, partials: FELT });
  addHiss(samples, rate, { at: 0, secs: 0.06, level: 0.05, seed: 11, high: 0.25, fall: 0.012 });
  addHiss(samples, rate, { at: 0.52, secs: 0.06, level: 0.05, seed: 12, high: 0.25, fall: 0.012 });
  closeEnd(samples, rate);
  return samples;
}

function addEcho(samples: Float32Array, rate: number, secs: number, level: number, dullness: number): void {
  const offset = Math.floor(secs * rate);
  let dull = 0;
  for (let i = samples.length - 1; i >= offset; i--) {
    dull += (samples[i - offset] - dull) * dullness;
    samples[i] += level * dull;
  }
}

function beacon(rate: number): Float32Array<ArrayBuffer> {
  const samples = silence(2.3, rate);
  const notes = [
    { at: 0, hz: A4, level: 0.5, seed: 21 },
    { at: 0.27, hz: FS5, level: 0.45, seed: 22 },
  ];
  for (const { at, hz, level, seed } of notes) {
    addNote(samples, rate, { at, hz, level, attack: 0.004, fall: 0.24, partials: WOODEN_BAR });
    addNote(samples, rate, { at, hz: hz / 2, level: level * 0.18, attack: 0.008, fall: 0.2 });
    addHiss(samples, rate, { at, secs: 0.05, level: 0.26, seed, low: 0.12, high: 0.55, fall: 0.009 });
  }
  addEcho(samples, rate, 0.43, 0.11, 0.3);
  closeEnd(samples, rate);
  return samples;
}

function addHornBreath(samples: Float32Array, rate: number, at: number, hz: number, secs: number): void {
  const first = Math.floor(at * rate);
  const count = Math.floor((secs + 0.12) * rate);
  let turn = 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    const breath = smooth(0, 0.028, t) * (1 - smooth(secs, secs + 0.11, t));
    const scoop = 1 - 0.1 * Math.exp(-t / 0.022) + 0.012 * smooth(secs - 0.05, secs + 0.1, t);
    turn += (hz * scoop) / rate;
    let value = 0;
    for (let k = 1; k <= 9; k++) {
      const throat = Math.exp(-((k - 2.6) ** 2) / (5 + 14 * breath));
      value += (Math.sin(turn * TAU * k + k * 0.4) / k) * throat;
    }
    samples[first + i] += 0.3 * breath * breath * value;
  }
}

function chirp(rate: number): Float32Array<ArrayBuffer> {
  const samples = silence(0.95, rate);
  addHornBreath(samples, rate, 0, D4, 0.15);
  addHornBreath(samples, rate, 0.24, FS4, 0.24);
  const breath = { level: 0.035, low: 0.1, high: 0.4, attack: 0.02, fall: 0.08 };
  addHiss(samples, rate, { ...breath, at: 0, secs: 0.15, seed: 31 });
  addHiss(samples, rate, { ...breath, at: 0.24, secs: 0.24, seed: 32 });
  closeEnd(samples, rate);
  return samples;
}

function unlock(rate: number): Float32Array<ArrayBuffer> {
  const samples = silence(2.4, rate);
  for (const [i, hz] of [D4, A4, D5, FS5].entries()) {
    const level = 0.23 - i * 0.025;
    addNote(samples, rate, { at: i * 0.13, hz, level, attack: 0.05, fall: 0.5 + i * 0.07, partials: GLOW });
  }
  addHiss(samples, rate, { at: 0, secs: 0.05, level: 0.1, seed: 41, low: 0.2, high: 0.7, fall: 0.006 });
  closeEnd(samples, rate);
  return samples;
}

function done(rate: number): Float32Array<ArrayBuffer> {
  const samples = silence(4.6, rate);
  for (const [i, hz] of [D3, A3, FS4, A4, E5].entries()) {
    const level = 0.2 - i * 0.018;
    addNote(samples, rate, { at: i * 0.055, hz, level, attack: 0.035, fall: 1.35 - i * 0.1, partials: GLOW });
  }
  closeEnd(samples, rate);
  return samples;
}

function ring(rate: number): Float32Array<ArrayBuffer> {
  const samples = silence(5, rate);
  const luck = seeded(51);
  let rush = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const envelope = smooth(0, 0.12, t) * (1 - t / 5) ** 1.8;
    rush += (luck.next() * 2 - 1 - rush) * 0.018;
    const whistle =
      0.1 * Math.sin(TAU * 3480 * t) + 0.07 * Math.sin(TAU * 3491.5 * t) + 0.025 * Math.sin(TAU * 5130 * t);
    samples[i] = envelope * (whistle + 1.1 * rush * (1 - t / 5));
  }
  closeEnd(samples, rate);
  return samples;
}

function alarm(rate: number): Float32Array<ArrayBuffer> {
  const samples = new Float32Array(Math.round(ALARM_ROUND * rate));
  const secs = 0.17;
  for (const [at, hz] of [
    [0, FS5],
    [ALARM_ROUND / 2, D5],
  ]) {
    const first = Math.floor(at * rate);
    const count = Math.floor((secs + 0.06) * rate);
    for (let i = 0; i < count; i++) {
      const t = i / rate;
      const envelope = smooth(0, 0.01, t) * (1 - smooth(secs, secs + 0.05, t));
      let value = 0;
      for (const [harmonic, level] of GRILLE) value += level * Math.sin(harmonic * hz * TAU * t);
      samples[first + i] += 0.5 * envelope * value;
    }
  }
  return samples;
}

function click(rate: number): Float32Array<ArrayBuffer> {
  const samples = silence(0.05, rate);
  addHiss(samples, rate, {
    at: 0,
    secs: 0.04,
    level: 0.5,
    seed: 61,
    low: 0.15,
    high: 0.45,
    attack: 0.0006,
    fall: 0.004,
  });
  addHiss(samples, rate, {
    at: 0.013,
    secs: 0.03,
    level: 0.28,
    seed: 62,
    low: 0.1,
    high: 0.3,
    attack: 0.0008,
    fall: 0.005,
  });
  closeEnd(samples, rate);
  return samples;
}

function cloud(rate: number): Float32Array<ArrayBuffer> {
  const samples = silence(3, rate);
  const luck = seeded(71);
  let bright = 0;
  let soft = 0;
  let slow = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const envelope = smooth(0, 0.55, t) * (1 - smooth(0.7, 3, t));
    const open = 0.02 + 0.1 * smooth(0, 0.5, t) * (1 - smooth(0.6, 2.2, t));
    bright += (luck.next() * 2 - 1 - bright) * open;
    soft += (bright - soft) * open;
    slow += (soft - slow) * 0.004;
    samples[i] = 2.6 * envelope * (soft - slow);
  }
  closeEnd(samples, rate);
  return samples;
}

export const TONES: Record<ToneName, (rate: number) => Float32Array<ArrayBuffer>> = {
  chime,
  beacon,
  chirp,
  unlock,
  done,
  ring,
  alarm,
  click,
  cloud,
};

export const TONE_NAMES = Object.keys(TONES) as ToneName[];

const PANEL_ECHOES = [
  [3.1, 0.34],
  [5.3, -0.27],
  [7.9, 0.21],
  [11.7, -0.16],
  [16.9, 0.11],
];

export function cabinEcho(rate: number): Float32Array<ArrayBuffer> {
  const samples = silence(0.38, rate);
  const luck = seeded(81);
  let value = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / rate;
    const open = 0.75 * Math.exp(-t / 0.12) + 0.1;
    value += ((luck.next() * 2 - 1) * Math.exp(-t / 0.062) - value) * open;
    samples[i] = t < 0.0025 ? 0 : value * 0.16;
  }
  for (const [ms, level] of PANEL_ECHOES) samples[Math.floor((ms / 1000) * rate)] += level;
  return samples;
}
