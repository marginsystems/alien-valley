import { CUES, CUE_NAMES, LOOP_NAMES } from './table.ts';
import type { CueName, LoopName } from './table.ts';
import { LINE_IDS } from './lines.ts';
import type { LineId } from './lines.ts';
import { TONES, TONE_NAMES } from './tones.ts';
import type { ToneName } from './tones.ts';

export type SoundName = CueName | LoopName | ToneName | `voice/${LineId}`;

export interface Loop {
  buffer: AudioBuffer;
  secs: number;
}

export interface Loaded {
  missing: SoundName[];
}

export interface Library {
  sounds: Map<SoundName, AudioBuffer>;
  loops: Map<LoopName, Loop>;
  ready: Promise<Loaded>;
}

export const FILE_LOOPS = LOOP_NAMES.filter((name) => name !== 'alarm');
export const FILE_CUES = CUE_NAMES.filter((name) => !CUES[name].tone);
export const DEFAULT_FOLDER = './opening/sound/';

const KEEP_SOUNDS = new Set<SoundName>(['pen', 'panel', 'creak', 'tick', 'drop']);
const KEEP_LOOPS = new Set<LoopName>(['fire', 'hum']);

const FULL_RATE = 44100;
const SOFT_RATE = 24000;
const CODER_SILENCE = 0.06;
const SEAM = 0.4;

const decoders = new Map<number, OfflineAudioContext>();
const libraries = new Map<string, Library>();

function decoder(rate: number): OfflineAudioContext {
  const known = decoders.get(rate);
  if (known) return known;
  let made: OfflineAudioContext;
  try {
    made = new OfflineAudioContext(1, 1, rate);
  } catch {
    made = new OfflineAudioContext(1, 1, FULL_RATE);
  }
  decoders.set(rate, made);
  return made;
}

function toBuffer(samples: Float32Array<ArrayBuffer>, sampleRate: number): AudioBuffer {
  const buffer = new AudioBuffer({ length: samples.length, numberOfChannels: 1, sampleRate });
  buffer.copyToChannel(samples, 0);
  return buffer;
}

export function seam(samples: Float32Array, overlap: number): Float32Array<ArrayBuffer> {
  const loop = samples.length - overlap;
  const joined = new Float32Array(samples);
  for (let i = 0; i < overlap; i++) {
    const share = i / overlap;
    joined[i] = samples[i] * Math.sqrt(share) + samples[loop + i] * Math.sqrt(1 - share);
  }
  return joined;
}

function toLoop(buffer: AudioBuffer): Loop {
  const rate = buffer.sampleRate;
  const cut = Math.floor(rate * CODER_SILENCE);
  const overlap = Math.floor(rate * SEAM);
  const samples = seam(buffer.getChannelData(0).subarray(cut, buffer.length - cut), overlap);
  return { buffer: toBuffer(samples, rate), secs: (samples.length - overlap) / rate };
}

async function read(folder: string, name: SoundName, rate: number): Promise<AudioBuffer> {
  const reply = await fetch(`${folder}${name}.mp3`);
  if (!reply.ok) throw new Error(String(reply.status));
  return decoder(rate).decodeAudioData(await reply.arrayBuffer());
}

function nextTask(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

function open(folder: string, trimmed = false): Library {
  const sounds = new Map<SoundName, AudioBuffer>();
  const loops = new Map<LoopName, Loop>();
  const missing: SoundName[] = [];

  async function keep(name: SoundName, rate: number, store: (buffer: AudioBuffer) => void): Promise<void> {
    try {
      store(await read(folder, name, rate));
    } catch (error) {
      missing.push(name);
      console.warn(`opening sound ${name}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  async function makeTones(): Promise<void> {
    for (const name of TONE_NAMES) {
      const buffer = toBuffer(TONES[name](FULL_RATE), FULL_RATE);
      if (name === 'alarm') loops.set(name, { buffer, secs: buffer.duration });
      else sounds.set(name, buffer);
      await nextTask();
    }
  }

  const keptLoops = trimmed ? FILE_LOOPS.filter((name) => KEEP_LOOPS.has(name)) : FILE_LOOPS;
  const keptCues = trimmed ? FILE_CUES.filter((name) => KEEP_SOUNDS.has(name)) : FILE_CUES;
  const tasks: Promise<void>[] = [
    ...keptLoops.map((name) => keep(name, FULL_RATE, (buffer) => loops.set(name, toLoop(buffer)))),
    ...keptCues.map((name) =>
      keep(name, name === 'music' ? SOFT_RATE : FULL_RATE, (buffer) => sounds.set(name, buffer)),
    ),
  ];
  if (!trimmed) {
    tasks.unshift(makeTones());
    tasks.push(...LINE_IDS.map((id) => keep(`voice/${id}`, SOFT_RATE, (buffer) => sounds.set(`voice/${id}`, buffer))));
  }
  const ready = Promise.all(tasks).then(() => ({ missing }));

  return { sounds, loops, ready };
}

export function prepare(folder: string = DEFAULT_FOLDER, trimmed = false): Library {
  const known = libraries.get(folder);
  if (known) {
    if (trimmed) releaseFlight(known);
    return known;
  }
  const library = open(folder, trimmed);
  if (!trimmed) libraries.set(folder, library);
  return library;
}

export function releaseFlight(library: Library): void {
  const prune = (): void => {
    for (const name of library.sounds.keys()) if (!KEEP_SOUNDS.has(name)) library.sounds.delete(name);
    for (const name of library.loops.keys()) if (!KEEP_LOOPS.has(name)) library.loops.delete(name);
  };
  prune();
  void library.ready.then(prune);
}

export function trimPrepared(folder: string = DEFAULT_FOLDER): void {
  const known = libraries.get(folder);
  if (known) releaseFlight(known);
}

export function forget(folder: string): void {
  libraries.delete(folder);
}
