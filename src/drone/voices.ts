import { clamp } from './math.ts';
import type { Point } from './types.ts';
import type { Warden } from './warden.ts';

const LOOPS = ['hum', 'scan'] as const;
const CALLS = ['alert', 'notice', 'lost', 'seize', 'cloakOn', 'cloakOff'] as const;
const AUDIBLE_WITHIN = 95;
const SEAM_SECONDS = 0.7;
const SILENCE = 0.002;

type Loop = (typeof LOOPS)[number];
export type Call = (typeof CALLS)[number];
type Recordings = Map<Loop | Call, Promise<AudioBuffer | null>>;

interface PlayingLoop {
  source: AudioBufferSourceNode;
  gain: GainNode;
}

interface Voice {
  panner: PannerNode;
  loops: Partial<Record<Loop, PlayingLoop>>;
}

export interface CallOptions {
  from?: Warden;
  loudness?: number;
  rate?: number;
}

const recordingsOf = new WeakMap<BaseAudioContext, Recordings>();

function withoutSeam(context: BaseAudioContext, recording: AudioBuffer): AudioBuffer {
  const samples = recording.getChannelData(0);
  let first = 0;
  let last = samples.length;
  while (first < last && Math.abs(samples[first]!) < SILENCE) first++;
  while (last > first && Math.abs(samples[last - 1]!) < SILENCE) last--;
  const overlap = Math.floor(recording.sampleRate * SEAM_SECONDS);
  const length = last - first - overlap;
  if (length < overlap) return recording;
  const loop = context.createBuffer(1, length, recording.sampleRate);
  const out = loop.getChannelData(0);
  for (let i = 0; i < length; i++) {
    const angle = (Math.min(1, i / overlap) * Math.PI) / 2;
    const tail = i < overlap ? samples[first + length + i]! * Math.cos(angle) : 0;
    out[i] = samples[first + i]! * Math.sin(angle) + tail;
  }
  return loop;
}

function loadRecordings(context: BaseAudioContext, folder: string): Recordings {
  const known = recordingsOf.get(context);
  if (known) return known;
  const load = async (name: Loop | Call): Promise<AudioBuffer | null> => {
    try {
      const response = await fetch(`${folder}${name}.mp3`);
      if (!response.ok) throw new Error(`${name}.mp3 answered ${response.status}`);
      const recording = await context.decodeAudioData(await response.arrayBuffer());
      return LOOPS.some((loop) => loop === name) ? withoutSeam(context, recording) : recording;
    } catch (error) {
      console.warn('A warden sound is missing', error);
      return null;
    }
  };
  const recordings: Recordings = new Map([...LOOPS, ...CALLS].map((name) => [name, load(name)]));
  recordingsOf.set(context, recordings);
  return recordings;
}

export class WardenVoices {
  declare private readonly context: AudioContext;
  declare private readonly recordings: Recordings;
  declare private readonly output: GainNode;
  declare private readonly wall: BiquadFilterNode;
  private readonly voices = new Map<Warden, Voice>();
  private disposed = false;

  constructor(context: AudioContext, destination: AudioNode, folder: string) {
    this.context = context;
    this.recordings = loadRecordings(context, folder);
    this.output = context.createGain();
    this.wall = context.createBiquadFilter();
    this.wall.type = 'lowpass';
    this.wall.frequency.value = 16000;
    this.output.connect(this.wall).connect(destination);
  }

  update(wardens: readonly Warden[], ear: Point, behindWall: number): void {
    this.glide(this.wall.frequency, 16000 * 0.045 ** clamp(behindWall, 0, 1), 0.12);
    this.glide(this.output.gain, 1 - 0.35 * behindWall, 0.12);
    for (const warden of this.voices.keys()) if (!wardens.includes(warden)) this.silence(warden);
    for (const warden of wardens) {
      const { x, y, z } = warden.position;
      if (Math.hypot(x - ear.x, y - ear.y, z - ear.z) > AUDIBLE_WITHIN) this.silence(warden);
      else this.sing(warden, this.voices.get(warden) ?? this.awaken(warden));
    }
  }

  call(name: Call, { from, loudness = 1, rate = 1 }: CallOptions = {}): void {
    void this.recordings.get(name)?.then((recording) => {
      if (!recording || this.disposed) return;
      const source = this.context.createBufferSource();
      const gain = this.context.createGain();
      source.buffer = recording;
      source.playbackRate.value = rate;
      gain.gain.value = loudness;
      source.connect(gain).connect((from && this.voices.get(from)?.panner) ?? this.output);
      source.start();
    });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const warden of [...this.voices.keys()]) this.silence(warden);
    this.output.disconnect();
    this.wall.disconnect();
  }

  private glide(parameter: AudioParam, value: number, seconds = 0.08): void {
    if (Number.isFinite(value)) parameter.setTargetAtTime(value, this.context.currentTime, seconds);
  }

  private awaken(warden: Warden): Voice {
    const { x, y, z } = warden.position;
    const panner = new PannerNode(this.context, {
      panningModel: 'equalpower',
      distanceModel: 'inverse',
      refDistance: 5.5,
      rolloffFactor: 1.35,
      maxDistance: 300,
      positionX: x,
      positionY: y,
      positionZ: z,
    });
    panner.connect(this.output);
    const voice: Voice = { panner, loops: {} };
    this.voices.set(warden, voice);
    for (const name of LOOPS) void this.startLoop(name, warden, voice);
    return voice;
  }

  private async startLoop(name: Loop, warden: Warden, voice: Voice): Promise<void> {
    const recording = await this.recordings.get(name);
    if (!recording || this.disposed || this.voices.get(warden) !== voice) return;
    const source = this.context.createBufferSource();
    const gain = this.context.createGain();
    source.buffer = recording;
    source.loop = true;
    gain.gain.value = 0;
    source.connect(gain).connect(voice.panner);
    source.start(0, (warden.id * 2.17) % recording.duration);
    voice.loops[name] = { source, gain };
  }

  private sing(warden: Warden, { panner, loops }: Voice): void {
    const { position, velocity, alarm, beam, flicker, dust, id, sheet } = warden;
    this.glide(panner.positionX, position.x, 0.05);
    this.glide(panner.positionY, position.y, 0.05);
    this.glide(panner.positionZ, position.z, 0.05);
    const pace = Math.min(1, Math.hypot(velocity.x, velocity.z) / 3);
    if (loops.hum) {
      const pitch = (0.9 + 0.035 * (id % 3)) * (1 + 0.055 * pace + 0.1 * alarm + 0.02 * velocity.y) * (1 - 0.05 * dust);
      this.glide(loops.hum.gain.gain, 0.5 + 0.1 * pace + 0.1 * alarm);
      this.glide(loops.hum.source.playbackRate, pitch, 0.15);
    }
    if (loops.scan) {
      this.glide(loops.scan.gain.gain, 0.46 * beam * flicker * (0.75 + 0.5 * alarm));
      this.glide(loops.scan.source.playbackRate, 0.92 + 0.3 * alarm + 0.06 * Math.sin(sheet * Math.PI), 0.1);
    }
  }

  private silence(warden: Warden): void {
    const voice = this.voices.get(warden);
    if (!voice) return;
    this.voices.delete(warden);
    for (const loop of Object.values(voice.loops)) loop.source.stop();
    voice.panner.disconnect();
  }
}
