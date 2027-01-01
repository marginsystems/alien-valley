import type { Vec3 } from '../plan.ts';
import type { Loop } from './files.ts';
import { chain, createKit, glide, stereo } from './nodes.ts';
import type { Kit } from './nodes.ts';
import { placed } from './place.ts';
import type { Listener, Reach } from './place.ts';
import { BLAZE, DUCKED, EVERYWHERE, LOOPS, VOICE_LEVEL, walls } from './table.ts';
import type { Cue, Home, LoopName, LoopShape } from './table.ts';
import { cabinEcho } from './tones.ts';

export interface CueOptions {
  level?: number;
  pan?: number;
  at?: Vec3;
  late?: number;
  rate?: number;
}

export interface CuePlay {
  secs: number;
  turn: (level: number, secs?: number) => void;
  stop: (secs?: number) => void;
}

export interface LoopCall {
  name: LoopName;
  value: number;
  tau: number;
  from: number;
  fireAt: Vec3;
  ear: Listener;
}

export interface Line {
  speech: AudioBuffer | undefined;
  click: AudioBuffer | undefined;
  secs: number;
  radio: boolean;
}

export interface Stage {
  walk: (inside: number, tau: number) => void;
  duck: (on: boolean) => void;
  deafen: (late: number) => void;
  hasLoop: (name: LoopName) => boolean;
  loopSince: (name: LoopName) => number | null;
  follow: (loop: Loop, call: LoopCall) => void;
  cue: (buffer: AudioBuffer, cue: Cue, options: CueOptions, ear: Listener) => CuePlay;
  speak: (line: Line) => number;
  hush: () => void;
  aim: (ear: Listener, fireAt: Vec3) => void;
  fade: (secs: number) => void;
}

interface Spot {
  side: StereoPannerNode;
  far: GainNode;
  air: BiquadFilterNode;
}

interface PlacedCue {
  spot: Spot;
  at: Vec3;
  reach: Reach;
}

interface Running {
  main: AudioBufferSourceNode;
  all: AudioScheduledSourceNode[];
  tone: BiquadFilterNode;
  volume: GainNode;
  since: number;
  spot?: Spot;
  sub?: OscillatorNode;
}

interface Speech {
  input: GainNode;
  veil: BiquadFilterNode;
  speaker: GainNode;
  radio: GainNode;
}

interface Buses extends Record<Home, GainNode> {
  main: GainNode;
  rest: GainNode;
  dull: BiquadFilterNode;
  wall: BiquadFilterNode;
  skin: BiquadFilterNode;
  echo: GainNode;
}

const OPEN_HZ = 19000;
const AIM_TAU = 0.04;
const RADIO_LEAD = 0.1;
const ECHO_LEVEL = 0.35;
const RADIO_LEVEL = 0.66;
const START_DELAY = 0.02;
const SECOND_FIRE_RATE = 0.81;
const LOOP_END_TAUS = 7;

function buildBuses(ctx: BaseAudioContext, kit: Kit, out: AudioNode): Buses {
  const open = (): BiquadFilterNode => stereo(kit.filter('lowpass', OPEN_HZ, 0.4));
  const bus = (value = 1): GainNode => stereo(kit.gain(value));
  const buses: Buses = {
    main: bus(),
    rest: bus(),
    dull: open(),
    room: bus(),
    wall: open(),
    world: bus(),
    skin: open(),
    near: bus(),
    ears: bus(),
    echo: bus(ECHO_LEVEL),
  };
  chain(buses.room, buses.wall, buses.rest);
  chain(buses.world, buses.skin, buses.rest);
  chain(buses.near, buses.rest, buses.dull, buses.main, out);
  chain(buses.ears, buses.main);
  const samples = cabinEcho(ctx.sampleRate);
  const answer = new AudioBuffer({ length: samples.length, numberOfChannels: 1, sampleRate: ctx.sampleRate });
  answer.copyToChannel(samples, 0);
  const cabin = ctx.createConvolver();
  cabin.normalize = false;
  cabin.buffer = answer;
  chain(buses.echo, cabin, buses.wall);
  return buses;
}

function buildSpeech(kit: Kit, buses: Buses): Speech {
  const input = kit.gain(VOICE_LEVEL);
  const veil = stereo(kit.filter('lowpass', OPEN_HZ, 0.4));
  const speaker = kit.gain();
  const radio = kit.gain(0);
  chain(
    input,
    kit.filter('highpass', 210),
    kit.filter('peaking', 1250, 0.8, 3),
    kit.filter('peaking', 3100, 1, 2.5),
    kit.filter('lowpass', 6200),
    kit.bend(1.1),
    speaker,
    veil,
    buses.main,
  );
  chain(speaker, kit.gain(0.6), buses.echo);
  chain(
    input,
    kit.filter('highpass', 360),
    kit.filter('highpass', 300),
    kit.filter('peaking', 1900, 0.9, 5),
    kit.filter('lowpass', 3600, 0.8),
    kit.filter('lowpass', 3900),
    kit.bend(1.9),
    radio,
    veil,
  );
  return { input, veil, speaker, radio };
}

export function createStage(ctx: BaseAudioContext, out: AudioNode, inside: number): Stage {
  const kit = createKit(ctx);
  const buses = buildBuses(ctx, kit, out);
  const speech = buildSpeech(kit, buses);
  const running = new Map<LoopName, Running>();
  const live = new Set<AudioScheduledSourceNode>();
  const placedCues = new Set<PlacedCue>();
  let line: AudioBufferSourceNode | null = null;
  let ducked = false;

  const to = (param: AudioParam, value: number, tau: number): void => glide(ctx, param, value, tau);

  function createSpot(target: AudioNode): Spot {
    const spot = { side: ctx.createStereoPanner(), far: kit.gain(), air: kit.filter('lowpass', OPEN_HZ, 0.4) };
    chain(spot.air, spot.far, spot.side, target);
    return spot;
  }

  function aimSpot(spot: Spot, at: Vec3, reach: Reach, ear: Listener, tau: number): number {
    const place = placed(at, ear, reach);
    const wanted: [AudioParam, number][] = [
      [spot.side.pan, place.pan],
      [spot.far.gain, place.gain],
      [spot.air.frequency, kit.hertz(place.hz)],
    ];
    for (const [param, value] of wanted) {
      if (tau > 0) to(param, value, tau);
      else param.value = value;
    }
    return place.late;
  }

  function walk(value: number, tau: number): void {
    const { roomGain, roomHz, worldGain, worldHz } = walls(value);
    to(buses.room.gain, roomGain, tau);
    to(buses.wall.frequency, kit.hertz(roomHz), tau);
    to(buses.world.gain, worldGain, tau);
    to(buses.skin.frequency, kit.hertz(worldHz), tau);
    to(speech.speaker.gain, Math.sqrt(value), tau);
    to(speech.radio.gain, RADIO_LEVEL * Math.sqrt(1 - value), tau);
  }

  function duck(on: boolean): void {
    if (on === ducked) return;
    ducked = on;
    to(buses.rest.gain, on ? DUCKED : 1, on ? 0.07 : 0.3);
  }

  function openSlowly(param: AudioParam, hz: number, from: number, secs: number): void {
    param.cancelScheduledValues(from);
    param.setValueAtTime(hz, from);
    param.setValueAtTime(hz, from + secs * 0.3);
    param.exponentialRampToValueAtTime(kit.hertz(OPEN_HZ), from + secs);
  }

  function deafen(late: number): void {
    const from = ctx.currentTime + late;
    openSlowly(buses.dull.frequency, 420, from, 4.6);
    openSlowly(speech.veil.frequency, 1900, from, 3.4);
  }

  function waver(target: AudioParam, hz: number, depth: number): OscillatorNode {
    const slow = ctx.createOscillator();
    slow.frequency.value = hz;
    slow.connect(kit.gain(depth)).connect(target);
    slow.start();
    return slow;
  }

  function begin(loop: Loop, { name, from, fireAt, ear }: LoopCall, shape: LoopShape): Running {
    const tone = kit.filter('lowpass', shape.hz, 0.5);
    const level = kit.gain(0);
    const steady = kit.gain();
    chain(tone, steady, level);
    const since = ctx.currentTime + START_DELAY;
    const main = kit.play(loop.buffer, tone, {
      when: since,
      rate: shape.rate,
      from: from * loop.secs,
      loopEnd: loop.secs,
    });
    const made: Running = { main, all: [main], tone, volume: level, since };
    if (name === 'fire') {
      made.spot = createSpot(buses.world);
      level.connect(made.spot.air);
      aimSpot(made.spot, fireAt, BLAZE, ear, 0);
      const second = kit.play(loop.buffer, tone, { rate: SECOND_FIRE_RATE, loopEnd: loop.secs });
      made.all.push(second);
      return made;
    }
    level.connect(buses.room);
    if (name !== 'engine') level.connect(buses.echo);
    if (name === 'hum') made.all.push(waver(steady.gain, 0.13, 0.07), waver(steady.gain, 0.31, 0.04));
    if (name === 'engine') {
      const sub = ctx.createOscillator();
      sub.type = 'triangle';
      sub.connect(kit.gain(0.34)).connect(level);
      sub.start();
      made.sub = sub;
      made.all.push(sub);
    }
    return made;
  }

  function end(name: LoopName, one: Running, tau: number): void {
    const at = ctx.currentTime + tau * LOOP_END_TAUS + 0.05;
    one.main.onended = () => one.volume.disconnect();
    for (const source of one.all) source.stop(at);
    running.delete(name);
  }

  function follow(loop: Loop, call: LoopCall): void {
    const { name, value, tau } = call;
    const shape = LOOPS[name](value);
    let one = running.get(name);
    if (!one) {
      if (value <= 0) return;
      one = begin(loop, call, shape);
      running.set(name, one);
    }
    to(one.volume.gain, shape.gain, tau);
    to(one.tone.frequency, kit.hertz(shape.hz), tau);
    to(one.main.playbackRate, shape.rate, Math.max(tau, 0.08));
    if (one.sub) to(one.sub.frequency, 34 + 15 * value, 0.2);
    if (value <= 0) end(name, one, tau);
  }

  function cue(buffer: AudioBuffer, table: Cue, options: CueOptions, ear: Listener): CuePlay {
    const { level = 1, rate = 1, pan = 0 } = options;
    const at = options.at ?? (options.pan === undefined ? table.from : undefined);
    const volume = kit.gain(table.level * level);
    const spot = createSpot(buses[table.home]);
    let late = options.late ?? 0;
    let mark: PlacedCue | null = null;
    if (buffer.numberOfChannels > 1) volume.connect(buses[table.home]);
    else volume.connect(spot.air);
    if (table.home === 'room' && !table.dry) spot.far.connect(buses.echo);
    if (at) {
      const reach = table.reach ?? EVERYWHERE;
      late += aimSpot(spot, at, reach, ear, 0);
      mark = { spot, at, reach };
      placedCues.add(mark);
    } else spot.side.pan.value = pan;
    const source = kit.play(buffer, volume, { when: ctx.currentTime + late, rate });
    live.add(source);
    source.onended = () => {
      live.delete(source);
      if (mark) placedCues.delete(mark);
      volume.disconnect();
      spot.side.disconnect();
    };
    return {
      secs: buffer.duration / rate + late,
      turn(wanted, secs = 0.3) {
        to(volume.gain, table.level * wanted, secs / 2);
      },
      stop(secs = 0.05) {
        to(volume.gain, 0, secs / 4);
        source.stop(ctx.currentTime + secs * 1.5);
      },
    };
  }

  function playClick(buffer: AudioBuffer, when: number, level: number): void {
    const volume = kit.gain(level * VOICE_LEVEL);
    volume.connect(speech.radio);
    const source = kit.play(buffer, volume, { when });
    source.onended = () => volume.disconnect();
  }

  function speak({ speech: words, click, secs, radio }: Line): number {
    const now = ctx.currentTime;
    const lead = radio ? RADIO_LEAD : 0;
    if (words) line = kit.play(words, speech.input, { when: now + lead });
    if (radio && click) {
      playClick(click, now + 0.01, 0.5);
      playClick(click, now + lead + secs + 0.03, 0.36);
    }
    return secs + 2 * lead;
  }

  function hush(): void {
    line?.stop();
    line = null;
  }

  function aim(ear: Listener, fireAt: Vec3): void {
    for (const { spot, at, reach } of placedCues) aimSpot(spot, at, reach, ear, AIM_TAU);
    const fire = running.get('fire');
    if (fire?.spot) aimSpot(fire.spot, fireAt, BLAZE, ear, AIM_TAU);
  }

  function fade(secs: number): void {
    const now = ctx.currentTime;
    const until = now + Math.max(0.02, secs);
    const { gain } = buses.main;
    gain.cancelScheduledValues(now);
    gain.setValueAtTime(1, now);
    gain.linearRampToValueAtTime(0, until);
    for (const one of running.values()) for (const source of one.all) source.stop(until + 0.02);
    for (const source of live) source.stop(until + 0.02);
    const last = ctx.createConstantSource();
    last.offset.value = 0;
    last.connect(buses.main);
    last.start();
    last.stop(until + 0.05);
    last.onended = () => buses.main.disconnect();
  }

  walk(inside, 0.001);
  return {
    walk,
    duck,
    deafen,
    hasLoop: (name) => running.has(name),
    loopSince: (name) => running.get(name)?.since ?? null,
    follow,
    cue,
    speak,
    hush,
    aim,
    fade,
  };
}
