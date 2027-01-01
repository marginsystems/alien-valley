import { S, type Drive } from './drive.ts';
import { seeded } from '../animal/random.ts';
import type { Point3 } from '../world/types.ts';

type Recording = Promise<AudioBuffer | null>;
interface Loop {
  s: AudioBufferSourceNode;
  g: GainNode;
}

const LOOPS = ['idle', 'drive', 'chain', 'rock', 'ram'],
  ONCE = ['brake', 'latch'],
  clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const read = new WeakMap<BaseAudioContext, Record<string, Recording>>();
const files = (ctx: BaseAudioContext, at: string) => {
  let f = read.get(ctx);
  if (!f)
    read.set(
      ctx,
      (f = Object.fromEntries(
        [...LOOPS, ...ONCE].map((n) => [
          n,
          fetch(`${at}${n}.wav`)
            .then((r) => {
              if (!r.ok) throw new Error(`${n}.wav ${r.status}`);
              return r.arrayBuffer();
            })
            .then((b) => ctx.decodeAudioData(b))
            .catch((e: unknown) => {
              console.warn('crawler sound', e);
              return null;
            }),
        ]),
      )),
    );
  return f;
};
const hiss = new WeakMap<BaseAudioContext, AudioBuffer>();
function noise(ctx: BaseAudioContext) {
  let b = hiss.get(ctx);
  if (!b) {
    b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = b.getChannelData(0),
      r = seeded(4177);
    let low = 0;
    for (let i = 0; i < d.length; i++) {
      low += (r.next() * 2 - 1 - low) * 0.35;
      d[i] = low;
    }
    for (let i = 0; i < 800; i++) {
      const t = i / 800;
      d[i] = d[i] * t + d[d.length - 800 + i] * (1 - t);
    }
    hiss.set(ctx, b);
  }
  return b;
}

export interface RideSoundOptions {
  at?: string;
  ride: { inside: number | null };
}
export interface RideSound {
  update(dt: number, d: Pick<Drive, 'feel' | 'seen' | 'on'>, pos: Point3): void;
  door(): void;
  dispose(): void;
}
export function createRideSound(
  ctx: BaseAudioContext,
  out: AudioNode,
  { at = './ride/', ride }: RideSoundOptions,
): RideSound {
  const all = ctx.createGain(),
    far = ctx.createBiquadFilter(),
    place = ctx.createPanner(),
    loops: Record<string, Loop> = {},
    buffers = files(ctx, at);
  let over = false,
    hit = 0,
    brake = 0,
    near = 1,
    quiet = 9;
  far.type = 'lowpass';
  far.frequency.value = 9000;
  Object.assign(place, {
    panningModel: 'equalpower',
    distanceModel: 'inverse',
    refDistance: 7,
    rolloffFactor: 1.15,
    maxDistance: 400,
  });
  all.gain.value = 0;
  all.connect(far);
  far.connect(place);
  place.connect(out);
  const inside = ctx.createGain(),
    wall = ctx.createBiquadFilter();
  wall.type = 'lowpass';
  wall.frequency.value = 900;
  inside.gain.value = 0;
  all.connect(wall);
  wall.connect(inside);
  inside.connect(out);
  const outside = ctx.createGain();
  far.disconnect();
  far.connect(outside);
  outside.connect(place);
  const soft = (p: AudioParam, v: number, t = 0.06) => {
      if (Number.isFinite(v)) p.setTargetAtTime(v, ctx.currentTime, t);
    },
    luck = seeded(91);
  for (const n of LOOPS)
    void buffers[n].then((b) => {
      if (!b || over) return;
      const s = ctx.createBufferSource(),
        g = ctx.createGain();
      s.buffer = b;
      s.loop = true;
      g.gain.value = 0;
      s.connect(g).connect(all);
      s.start(0, luck.range(0, b.duration));
      loops[n] = { s, g };
    });
  const hum = ctx.createGain(),
    low = ctx.createBiquadFilter(),
    a = ctx.createOscillator(),
    b = ctx.createOscillator();
  a.type = 'sawtooth';
  b.type = 'triangle';
  a.frequency.value = 42;
  b.frequency.value = 42.5;
  low.type = 'lowpass';
  low.frequency.value = 185;
  hum.gain.value = 0;
  a.connect(low);
  b.connect(low);
  low.connect(hum).connect(all);
  a.start();
  b.start();
  const sand = ctx.createBufferSource(),
    grit = ctx.createBiquadFilter(),
    gritty = ctx.createGain();
  sand.buffer = noise(ctx);
  sand.loop = true;
  grit.type = 'bandpass';
  grit.frequency.value = 900;
  grit.Q.value = 0.5;
  gritty.gain.value = 0;
  sand.connect(grit).connect(gritty).connect(all);
  sand.start();
  const once = (n: string, loud: number, rate = 1) =>
    buffers[n].then((b) => {
      if (!b || over) return;
      const s = ctx.createBufferSource(),
        g = ctx.createGain();
      s.buffer = b;
      s.playbackRate.value = rate;
      g.gain.value = loud;
      s.connect(g).connect(all);
      s.start();
    });
  const set = (n: string, loud: number, rate: number) => {
    const l = loops[n];
    if (!l) return;
    soft(l.g.gain, loud);
    soft(l.s.playbackRate, rate);
  };
  return {
    update(dt: number, d: Pick<Drive, 'feel' | 'seen' | 'on'>, pos: Point3) {
      const f = d.feel,
        v = Math.abs(d.seen[S.v]),
        pace = Math.min(1, Math.sqrt(v / 16)),
        load = f.load,
        on = d.on.reduce((n, v) => n + v, 0) / 8,
        sits = ride.inside != null,
        inn = sits ? 1 : 0;
      near += (inn - near) * Math.min(1, dt * 5);
      quiet = v > 0.05 || load > 0.05 || sits ? 0 : quiet + dt;
      const run = clamp(1 - (quiet - 4) / 3, 0, 1);
      soft(all.gain, 0.75 * run, 0.2);
      set('idle', 0.73 - 0.43 * pace, 0.87 + 0.22 * load + 0.18 * pace);
      set('drive', 0.74 * load + 0.23 * pace, 0.66 + 0.38 * pace + 0.24 * load);
      set('chain', pace * on * 0.62, 0.48 + 1.15 * pace);
      set('rock', clamp(f.gravel, 0, 1) * (0.35 + 0.5 * pace), 0.69 + 0.68 * pace);
      set('ram', clamp((f.pump - 0.1) * 0.9, 0, 0.55), 0.75 + 0.34 * clamp(f.pump, 0, 1));
      soft(hum.gain, 0.1 + 0.22 * load + 0.08 * pace);
      soft(a.frequency, 38 + 26 * pace + 8 * load, 0.12);
      soft(b.frequency, 38.4 + 26.4 * pace + 8 * load, 0.12);
      soft(low.frequency, 150 + 170 * pace + 130 * load);
      soft(gritty.gain, (0.05 * pace + 0.16 * f.slip) * on);
      soft(grit.frequency, 600 + 900 * pace);
      hit -= dt;
      if (f.hit > 0.75 && hit <= 0) {
        hit = 0.28;
        void once('latch', clamp(f.hit * 0.2, 0.06, 0.65), luck.range(0.55, 0.8));
      }
      if (f.brake && v > 2.5 && !brake) void once('brake', 0.3, luck.range(0.92, 1.05));
      brake = f.brake;
      const p = place.positionX;
      if (p) {
        soft(place.positionX, pos.x, 0.03);
        soft(place.positionY, pos.y + 1.6, 0.03);
        soft(place.positionZ, pos.z, 0.03);
      } else place.setPosition(pos.x, pos.y + 1.6, pos.z);
      soft(outside.gain, 1 - near);
      soft(inside.gain, near * 0.6);
      soft(wall.frequency, 700 + 500 * load);
    },
    door() {
      quiet = 0;
      void once('latch', 0.5, 0.9);
    },
    dispose() {
      if (over) return;
      over = true;
      for (const l of Object.values(loops)) l.s.stop();
      a.stop();
      b.stop();
      sand.stop();
      for (const n of [all, far, outside, place, wall, inside]) n.disconnect();
    },
  };
}
