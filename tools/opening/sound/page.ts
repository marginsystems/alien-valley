import { createPodSound } from '../../../src/pod/sound.ts';
import { Sound } from '../../../src/sound.ts';
import { createSound, prepare } from '../../../src/opening/sound/index.ts';
import type { Listener, OpeningSound } from '../../../src/opening/sound/index.ts';
import { CUES, CUE_NAMES, LOOP_NAMES } from '../../../src/opening/sound/table.ts';
import type { CueName, LoopName } from '../../../src/opening/sound/table.ts';
import { listenerAt, playPreview, playTimeline, PREVIEW_SECS, previewListener, TIMELINE_SECS } from './timeline.ts';
import type { Sequence } from './timeline.ts';

export interface Take {
  wav: string;
  top: number;
  phases: [number, number][];
}

export interface FileFact {
  name: string;
  secs: number;
  rate: number;
  channels: number;
  rms: number;
}

export interface Files {
  missing: string[];
  decodedMegabytes: number;
  facts: FileFact[];
}

export type Stem = 'all' | 'raw' | 'voice' | 'rest' | 'preview';

interface RenderOptions {
  secs: number;
  frame: (time: number, before: number, sound: OpeningSound) => void;
  throughGame?: boolean;
  wind?: boolean;
  ear?: (time: number) => Listener;
  folder?: string;
}

const FOLDER = '/public/opening/sound/';
const VOICELESS = '/without-voice/';
const RATE = 48000;
const FRAMES_A_SECOND = 30;
const NO_CUE = { secs: 0, turn: () => {}, stop: () => {} };

function writeText(view: DataView, at: number, text: string): void {
  for (let i = 0; i < text.length; i++) view.setUint8(at + i, text.charCodeAt(i));
}

function toBase64(bytes: Uint8Array): string {
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}

function toTake(buffer: AudioBuffer, phases: [number, number][] = []): Take {
  const sides = [buffer.getChannelData(0), buffer.getChannelData(1)];
  const bytes = buffer.length * 4;
  const view = new DataView(new ArrayBuffer(44 + bytes));
  writeText(view, 0, 'RIFF');
  view.setUint32(4, 36 + bytes, true);
  writeText(view, 8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, RATE, true);
  view.setUint32(28, RATE * 4, true);
  view.setUint16(32, 4, true);
  view.setUint16(34, 16, true);
  writeText(view, 36, 'data');
  view.setUint32(40, bytes, true);
  let top = 0;
  for (let i = 0; i < buffer.length; i++) {
    for (const [side, samples] of sides.entries()) {
      top = Math.max(top, Math.abs(samples[i]));
      view.setInt16(44 + i * 4 + side * 2, Math.max(-1, Math.min(1, samples[i])) * 32767, true);
    }
  }
  return { wav: toBase64(new Uint8Array(view.buffer)), top, phases };
}

async function render(options: RenderOptions): Promise<Take> {
  const { secs, frame, throughGame = true, wind = false, ear = () => ({ x: 0, y: 1.7, z: 0, heading: 0 }) } = options;
  const ctx = new OfflineAudioContext(2, Math.ceil(secs * RATE), RATE);
  const folder = options.folder ?? FOLDER;
  const game = new Sound(ctx, ctx.destination);
  if (wind) game.wind(0, 0.05);
  const out: AudioNode = throughGame ? game.out : ctx.destination;
  const sound = createSound(ctx, out, { folder });
  await sound.load();
  const phases: [number, number][] = [];
  let before = -1;
  for (let i = 0; i < Math.floor(secs * FRAMES_A_SECOND); i++) {
    const time = i / FRAMES_A_SECOND;
    void ctx.suspend(time).then(() => {
      sound.update(1 / FRAMES_A_SECOND, ear(time));
      frame(time, before, sound);
      if (sound.phase >= 0) phases.push([ctx.currentTime, sound.phase]);
      before = time;
      return ctx.resume();
    });
  }
  return toTake(await ctx.startRendering(), phases);
}

function voiceOnly(sound: OpeningSound): Sequence {
  return {
    say: sound.say,
    set: (name, value, options) => {
      if (name === 'inside') sound.set(name, value, options);
    },
    cue: (name) => (name === 'ring' ? sound.cue(name, { level: 0.001 }) : NO_CUE),
    still: () => {},
    quiet: () => {},
  };
}

function stem(kind: Stem): Promise<Take> {
  if (kind === 'preview') return render({ secs: PREVIEW_SECS, ear: previewListener, frame: playPreview, wind: true });
  return render({
    secs: TIMELINE_SECS,
    ear: listenerAt,
    throughGame: kind !== 'raw',
    folder: kind === 'rest' ? VOICELESS : FOLDER,
    frame: (time, before, sound) => {
      if (kind === 'voice') playTimeline(time, before, voiceOnly(sound));
      else playTimeline(time, before, sound);
    },
  });
}

function soloCue(name: CueName): Promise<Take> {
  return render({
    secs: name === 'music' ? 41 : 7,
    ear: CUES[name].from ? () => listenerAt(0) : undefined,
    frame: (_, before, sound) => {
      if (before >= 0) return;
      if (CUES[name].home !== 'room') sound.set('inside', 0);
      sound.cue(name);
    },
  });
}

function soloLoop(name: LoopName | 'drip'): Promise<Take> {
  return render({
    secs: 24,
    frame: (time, before, sound) => {
      if (before < 0 && name === 'fire') sound.set('inside', 0);
      sound.set(name, name === 'drip' || time < 12 ? 1 : 0.4, { at: [2, 1, 2] });
    },
  });
}

function soloLine(radio: boolean): Promise<Take> {
  return render({
    secs: 5,
    frame: (_, before, sound) => {
      if (before >= 0) return;
      sound.set('inside', radio ? 0 : 1);
      void sound.say(radio ? 'soft' : 'wake');
    },
  });
}

async function gameNow(which: 'wind' | 'steps' | 'door'): Promise<Take> {
  const ctx = new OfflineAudioContext(2, 5 * RATE, RATE);
  const game = new Sound(ctx, ctx.destination);
  if (which === 'wind') game.wind(0, 0.05);
  if (which === 'steps') for (let i = 0; i < 7; i++) game.step({ mass: 45, force: 0.5, far: 1.7 }, 0.3 + i * 0.6);
  if (which === 'door') createPodSound(ctx, game.out).event('open', 1);
  return toTake(await ctx.startRendering());
}

function fact(name: string, buffer: AudioBuffer): FileFact {
  const samples = buffer.getChannelData(0);
  let energy = 0;
  for (const sample of samples) energy += sample * sample;
  const rms = 10 * Math.log10(energy / samples.length + 1e-12);
  return { name, secs: buffer.duration, rate: buffer.sampleRate, channels: buffer.numberOfChannels, rms };
}

async function files(): Promise<Files> {
  const library = prepare(FOLDER);
  const { missing } = await library.ready;
  const all: [string, AudioBuffer][] = [...library.sounds];
  for (const [name, { buffer }] of library.loops) all.push([name, buffer]);
  const bytes = all.reduce((sum, [, buffer]) => sum + buffer.length * buffer.numberOfChannels * 4, 0);
  return { missing, decodedMegabytes: bytes / 1e6, facts: all.map(([name, buffer]) => fact(name, buffer)) };
}

function loudest(buffer: AudioBuffer, from: number, to: number): number {
  const samples = buffer.getChannelData(0).subarray(from * RATE, to * RATE);
  return samples.reduce((most, sample) => Math.max(most, Math.abs(sample)), 0);
}

async function withoutFiles(problems: string[]): Promise<void> {
  const ctx = new OfflineAudioContext(2, 4 * RATE, RATE);
  const sound = createSound(ctx, ctx.destination, { folder: '/nowhere/' });
  const { missing } = await sound.load();
  if (missing.length < 40) problems.push(`only ${missing.length} files reported missing`);
  let said = false;
  sound.set('engine', 1);
  sound.cue('impact');
  void sound.say('bang').then((whole) => {
    said = whole;
  });
  for (let time = 0.1; time < 4; time += 0.1) {
    void ctx.suspend(time).then(() => {
      sound.update(0.1);
      return ctx.resume();
    });
  }
  const silent = await ctx.startRendering();
  if (!said) problems.push('a line without its file never ends');
  if (loudest(silent, 0, 4) > 0.001) problems.push('missing files are heard');
  sound.dispose();
}

async function quietAndBack(problems: string[]): Promise<void> {
  const ctx = new OfflineAudioContext(2, 6 * RATE, RATE);
  const sound = createSound(ctx, ctx.destination, { folder: FOLDER });
  await sound.load();
  const acts: [number, () => void][] = [
    [0.1, () => sound.set('engine', 1)],
    [0.1, () => sound.set('music', 1)],
    [0.2, () => sound.cue('impact')],
    [0.3, () => void sound.say('wake')],
    [1, () => sound.quiet(0.5)],
    [3, () => sound.cue('chime')],
    [3, () => void sound.say('near')],
    [4, () => sound.dispose()],
    [4.5, () => sound.cue('impact')],
  ];
  for (const time of new Set(acts.map(([at]) => at))) {
    void ctx.suspend(time).then(() => {
      sound.update(0.1);
      for (const [at, act] of acts) if (at === time) act();
      return ctx.resume();
    });
  }
  const heard = await ctx.startRendering();
  if (loudest(heard, 0.3, 1) < 0.2) problems.push('nothing is heard before quiet');
  if (loudest(heard, 1.6, 2.9) > 0.001) problems.push('quiet leaves something behind');
  if (loudest(heard, 3, 4) < 0.05) problems.push('nothing is heard after quiet');
  if (loudest(heard, 4.2, 6) > 0.001) problems.push('dispose leaves something behind');
}

async function crashThenRing(problems: string[]): Promise<void> {
  const ctx = new OfflineAudioContext(2, 5 * RATE, RATE);
  const sound = createSound(ctx, ctx.destination, { folder: FOLDER });
  await sound.load();
  void ctx.suspend(0.1).then(() => {
    sound.cue('impact');
    return ctx.resume();
  });
  void ctx.suspend(0.35).then(() => {
    sound.cue('ring');
    return ctx.resume();
  });
  const heard = await ctx.startRendering();
  if (loudest(heard, 1.9, 2.4) < 0.3) problems.push('the ringing swallows the crash');
  if (loudest(heard, 2.7, 3.2) < 0.001) problems.push('no ringing after the crash');
  if (loudest(heard, 2.7, 3.2) > 0.05) problems.push('the crash does not end');
}

async function stalledPlayer(problems: string[]): Promise<void> {
  const ctx = new OfflineAudioContext(2, 8 * RATE, RATE);
  const sound = createSound(ctx, ctx.destination, { folder: FOLDER });
  await sound.load();
  let lines = 0;
  void ctx.suspend(0.5).then(() => {
    void sound.say('wake').then(() => lines++);
    void sound.say('view').then(() => lines++);
    void sound.say('heat').then(() => lines++);
    for (let i = 0; i < 600; i++) {
      sound.update(1 / 60);
      if (i === 300) sound.cue('impact');
    }
    return ctx.resume();
  });
  const heard = await ctx.startRendering();
  if (lines < 2) problems.push('the lines wait for a player that stands still');
  if (loudest(heard, 1, 8) > 0.001) problems.push('a player that stood still plays everything at once');
}

async function latePad(problems: string[]): Promise<void> {
  const ctx = new OfflineAudioContext(2, 12 * RATE, RATE);
  const sound = createSound(ctx, ctx.destination, { folder: FOLDER });
  sound.set('music', 0.8);
  void ctx.suspend(1).then(async () => {
    await sound.load();
    sound.set('music', 0.8);
    return ctx.resume();
  });
  const heard = await ctx.startRendering();
  if (loudest(heard, 8, 12) < 0.005) problems.push('the pad is lost when its file comes late');
}

async function hardCases(): Promise<string[]> {
  const problems: string[] = [];
  await withoutFiles(problems);
  await quietAndBack(problems);
  await crashThenRing(problems);
  await stalledPlayer(problems);
  await latePad(problems);
  return problems;
}

const solos: Record<string, () => Promise<Take>> = {
  wake: () => soloLine(false),
  radio: () => soloLine(true),
  drip: () => soloLoop('drip'),
  'game-wind': () => gameNow('wind'),
  'game-steps': () => gameNow('steps'),
  'game-door': () => gameNow('door'),
};
for (const name of CUE_NAMES) solos[name] = () => soloCue(name);
for (const name of LOOP_NAMES) solos[name] = () => soloLoop(name);

export interface CheckPage {
  files: () => Promise<Files>;
  soloNames: string[];
  solo: (name: string) => Promise<Take>;
  stem: (kind: Stem) => Promise<Take>;
  hardCases: () => Promise<string[]>;
}

declare global {
  interface Window {
    check: CheckPage;
  }
}

window.check = { files, soloNames: Object.keys(solos), solo: (name) => solos[name](), stem, hardCases };
