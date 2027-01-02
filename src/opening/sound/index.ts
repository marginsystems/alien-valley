import { clamp, seeded } from '../../animal/random.ts';
import type { Vec3 } from '../plan.ts';
import { DEFAULT_FOLDER, forget, prepare, releaseFlight, trimPrepared } from './files.ts';
import type { Library, Loaded, SoundName } from './files.ts';
import { LINES } from './lines.ts';
import type { LineId } from './lines.ts';
import type { Listener } from './place.ts';
import { createQueue } from './queue.ts';
import type { SayOptions, Voice } from './queue.ts';
import { createStage } from './stage.ts';
import type { CueOptions, CuePlay, Stage } from './stage.ts';
import { CUES, FIRE_AT, HULL_AT, LOOP_NAMES } from './table.ts';
import type { CueName, LevelName, LoopName } from './table.ts';
import { ALARM_ROUND } from './tones.ts';

export { LINES, prepare };
export type { CueName, CueOptions, CuePlay, LevelName, LineId, Listener, SayOptions, SoundName, Voice };

export interface SetOptions {
  over?: number;
  at?: Vec3;
}

export interface OpeningSound {
  readonly now: number;
  readonly phase: number;
  readonly voice: Voice<LineId>;
  readonly levels: Readonly<Record<LevelName, number>>;
  load: (trimmed?: boolean) => Promise<Loaded>;
  cue: (name: CueName, options?: CueOptions) => CuePlay;
  set: (name: LevelName, value: number, options?: SetOptions) => void;
  say: (id: LineId, options?: SayOptions) => Promise<boolean>;
  still: (secs?: number) => void;
  quiet: (secs?: number) => void;
  trim: () => void;
  update: (dt: number, listener?: Listener) => void;
  dispose: () => void;
}

export interface SoundOptions {
  folder?: string;
}

const RADIO_BELOW = 0.5;
const FASTEST_SHAKE = 0.04;
const STALLED_AFTER = 0.5;
const HULL_NOISES: { name: CueName; below: number; pause: [number, number] }[] = [
  { name: 'tick', below: 0.46, pause: [0.5, 2.4] },
  { name: 'drop', below: 0.86, pause: [0.5, 2.4] },
  { name: 'creak', below: 1, pause: [2.6, 5] },
];

const SILENT: CuePlay = { secs: 0, turn: () => {}, stop: () => {} };

export function createSound(
  ctx: BaseAudioContext | null,
  out: AudioNode | null,
  { folder = DEFAULT_FOLDER }: SoundOptions = {},
): OpeningSound {
  const levels: Record<LevelName, number> = {
    hum: 0,
    engine: 0,
    wind: 0,
    shake: 0,
    alarm: 0,
    fire: 0,
    drip: 0,
    music: 0,
    inside: 1,
  };
  const luck = seeded(6173);
  let library: Library | null = null;
  let stage: Stage | null = null;
  let pad: CuePlay = SILENT;
  let ear: Listener = { x: 0, y: 0, z: 0, heading: 0 };
  let fireAt = FIRE_AT;
  let untilHullNoise = 1.5;
  let shift = 0;
  let lastTime = -1;
  let standing = 0;
  let crashUntil = 0;
  let over = false;

  const now = (): number => (ctx?.currentTime ?? 0) + shift;
  const stalled = (): boolean => standing > STALLED_AFTER;

  function onStage(): Stage | null {
    if (over || !ctx || !out) return null;
    stage ??= createStage(ctx, out, levels.inside);
    return stage;
  }

  const queue = createQueue<LineId>({
    now,
    start(id) {
      const speech = library?.sounds.get(`voice/${id}`);
      const secs = speech?.duration ?? LINES[id].secs;
      const line = { speech, click: library?.sounds.get('click'), secs, radio: levels.inside < RADIO_BELOW };
      if (stalled()) return secs;
      return onStage()?.speak(line) ?? secs;
    },
    stop: () => stage?.hush(),
  });

  async function load(trimmed = false): Promise<Loaded> {
    if (!ctx || over) return { missing: [] };
    library = prepare(folder, trimmed);
    return library.ready;
  }

  function cue(name: CueName, options: CueOptions = {}): CuePlay {
    const buffer = library?.sounds.get(name);
    const place = onStage();
    if (!buffer || !place || stalled()) return SILENT;
    if (name === 'ring') return ring(place, buffer, options);
    const play = place.cue(buffer, CUES[name], options, ear);
    if (name === 'impact') crashUntil = now() + play.secs;
    return play;
  }

  function ring(place: Stage, buffer: AudioBuffer, options: CueOptions): CuePlay {
    const late = Math.max(options.late ?? 0, crashUntil - now());
    place.deafen(late);
    return place.cue(buffer, CUES.ring, { ...options, late }, ear);
  }

  function setMusic(value: number, before: number): void {
    if (value > 0 && (before <= 0 || pad === SILENT)) {
      pad.stop(1);
      pad = cue('music', { level: value });
    } else if (value <= 0 && before > 0) pad.stop(4);
    else if (value !== before) pad.turn(value);
  }

  function setLoop(name: LoopName, value: number, before: number, secs: number): void {
    const playing = stage?.hasLoop(name) ?? false;
    if (value === before && (playing || value <= 0)) return;
    if (value <= 0 && !playing) return;
    const loop = library?.loops.get(name);
    if (!loop) return;
    const tau = name === 'shake' ? Math.min(secs, FASTEST_SHAKE) : secs / 2;
    const from = name === 'alarm' ? 0 : luck.next();
    onStage()?.follow(loop, { name, value, tau, from, fireAt, ear });
  }

  function set(name: LevelName, wanted: number, { over: secs = 0.12, at }: SetOptions = {}): void {
    if (over || !Number.isFinite(wanted)) return;
    const value: number = clamp(wanted, 0, 1);
    const before = levels[name];
    levels[name] = value;
    if (at && name === 'fire') fireAt = at;
    if (name === 'music') setMusic(value, before);
    else if (name === 'inside') {
      if (value !== before) stage?.walk(value, secs / 2);
    } else if (name !== 'drip') setLoop(name, value, before, secs);
  }

  function say(id: LineId, options?: SayOptions): Promise<boolean> {
    if (over) return Promise.resolve(false);
    const said = queue.say(id, options);
    stage?.duck(queue.voice.id !== null);
    return said;
  }

  function still(secs = 0.06): void {
    for (const name of LOOP_NAMES) set(name, 0, { over: secs });
    set('drip', 0);
  }

  function quiet(secs = 0.5): void {
    queue.clear();
    for (const name of LOOP_NAMES) levels[name] = 0;
    levels.drip = 0;
    levels.music = 0;
    crashUntil = 0;
    pad = SILENT;
    stage?.fade(secs);
    stage = null;
  }

  function creakAndDrip(dt: number): void {
    const level = levels.drip;
    if (level <= 0) return;
    untilHullNoise -= dt * (0.35 + 0.65 * level);
    if (untilHullNoise > 0) return;
    const draw = luck.next();
    const noise = HULL_NOISES.find(({ below }) => draw < below) ?? HULL_NOISES[0];
    untilHullNoise = luck.range(...noise.pause);
    const at: Vec3 = [
      HULL_AT[0] + luck.range(-1.4, 1.4),
      HULL_AT[1] + luck.range(-1, 1),
      HULL_AT[2] + luck.range(-2, 2),
    ];
    cue(noise.name, { level: level * luck.range(0.45, 1), rate: luck.range(0.84, 1.16), at });
  }

  function keepTime(dt: number): void {
    const time = ctx?.currentTime ?? 0;
    const stands = !ctx || (ctx.state !== 'running' && time === lastTime);
    const before = stalled();
    standing = stands ? standing + dt : 0;
    if (stands) shift += dt;
    if (ctx && !before && stalled()) stage?.hush();
    lastTime = time;
  }

  function update(dt: number, listener?: Listener): void {
    if (over) return;
    keepTime(dt);
    if (listener) ear = listener;
    queue.step();
    stage?.duck(queue.voice.id !== null);
    creakAndDrip(dt);
    stage?.aim(ear, fireAt);
  }

  function phase(): number {
    if (levels.alarm <= 0 || over) return -1;
    const since = stage?.loopSince('alarm');
    if (ctx && since !== undefined && since !== null) {
      return (Math.max(0, ctx.currentTime - since) / ALARM_ROUND) % 1;
    }
    return (now() / ALARM_ROUND) % 1;
  }

  function trim(): void {
    if (over) return;
    if (library) {
      releaseFlight(library);
      forget(folder);
    } else {
      trimPrepared(folder);
    }
  }

  function dispose(): void {
    if (over) return;
    quiet(0.05);
    over = true;
    library = null;
    forget(folder);
  }

  return {
    get now() {
      return now();
    },
    get phase() {
      return phase();
    },
    voice: queue.voice,
    levels,
    load,
    cue,
    set,
    say,
    still,
    quiet,
    trim,
    update,
    dispose,
  };
}
