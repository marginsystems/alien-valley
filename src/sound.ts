import { clamp, lerp } from './animal/random.ts';
import type { Camera } from 'three';
import type { Creature } from './animal/creature.ts';
import type { StepEvent } from './animal/types.ts';
import type { Point3 } from './world/types.ts';

export interface StepSound {
  mass: number;
  force?: number;
  far?: number;
  pan?: number;
  tip?: boolean;
  quiet?: number;
  wet?: number;
}
export type Timed<S> = S & { t: number };

class Grain {
  declare brown: boolean;
  declare d: Float32Array<ArrayBuffer>;
  declare n: number;
  declare s: number;
  declare y: number;
  constructor(brown: boolean) {
    this.brown = brown;
    this.d = new Float32Array(0);
    this.n = 0;
    this.s = 20731;
    this.y = 0;
  }
  fill(n: number, ms = Infinity): boolean {
    if (this.d.length < n) {
      const d = new Float32Array(n);
      d.set(this.d.subarray(0, this.n));
      this.d = d;
    }
    const { d, brown } = this,
      end = performance.now() + ms;
    let { s, y } = this;
    while (this.n < n) {
      const to = Math.min(n, this.n + 1024);
      for (let i = this.n; i < to; i++) {
        s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
        const x = s / 0x3fffffff - 1;
        if (brown) {
          y = (y + 0.02 * x) / 1.02;
          d[i] = y * 3.2;
        } else d[i] = x;
      }
      this.n = to;
      if (performance.now() > end) break;
    }
    this.s = s;
    this.y = y;
    return this.n >= n;
  }
}
const GRAINS = [new Grain(false), new Grain(true)],
  SECS = [2, 8];
function noise(ctx: BaseAudioContext, which: number) {
  const n = Math.floor(ctx.sampleRate * SECS[which]),
    b = ctx.createBuffer(1, n, ctx.sampleRate),
    g = GRAINS[which];
  g.fill(n);
  b.getChannelData(0).set(g.d.subarray(0, n));
  return b;
}
export async function ahead(rate = 48000): Promise<void> {
  for (const [i, g] of GRAINS.entries()) while (!g.fill(rate * SECS[i], 3)) await new Promise((r) => setTimeout(r, 12));
}

export class Sound<C extends BaseAudioContext = BaseAudioContext> {
  declare ctx: C;
  declare out: GainNode;
  declare many: number;
  declare last: number;
  declare hiss: AudioBuffer;
  declare brown: AudioBuffer;
  declare n: number;
  constructor(ctx: C, out: AudioNode = ctx.destination) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    const c = ctx.createDynamicsCompressor();
    c.threshold.value = -14;
    c.ratio.value = 4;
    c.attack.value = 0.004;
    c.release.value = 0.22;
    this.out.connect(c);
    const top = ctx.createDynamicsCompressor(),
      after = ctx.createGain();
    top.threshold.value = -4;
    top.knee.value = 0;
    top.ratio.value = 20;
    top.attack.value = 0.001;
    top.release.value = 0.12;
    after.gain.value = 0.72;
    c.connect(top);
    top.connect(after);
    after.connect(out);
    this.many = 0;
    this.last = 0;
    this.hiss = noise(ctx, 0);
    this.brown = noise(ctx, 1);
    this.n = 0;
  }
  wind(when = 0, level = 0.1): void {
    const { ctx } = this,
      s = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain();
    s.buffer = this.brown;
    s.loop = true;
    f.type = 'lowpass';
    f.frequency.value = 420;
    g.gain.value = level;
    for (const [hz, deep, to] of [
      [0.071, level * 0.45, g.gain],
      [0.113, 170, f.frequency],
      [0.19, level * 0.2, g.gain],
    ] as const) {
      const o = ctx.createOscillator(),
        k = ctx.createGain();
      o.frequency.value = hz;
      k.gain.value = deep;
      o.connect(k);
      k.connect(to);
      o.start(when);
    }
    s.connect(f);
    f.connect(g);
    g.connect(this.out);
    s.start(when);
    const t = ctx.createBufferSource(),
      b = ctx.createBiquadFilter(),
      h = ctx.createGain(),
      o = ctx.createOscillator(),
      k = ctx.createGain();
    t.buffer = this.hiss;
    t.loop = true;
    b.type = 'bandpass';
    b.frequency.value = 620;
    b.Q.value = 5;
    h.gain.value = level * 0.05;
    o.frequency.value = 0.053;
    k.gain.value = level * 0.05;
    o.connect(k);
    k.connect(h.gain);
    t.connect(b);
    b.connect(h);
    h.connect(this.out);
    t.start(when);
    o.start(when);
  }
  tremor(level: number, pan: number, when = this.ctx.currentTime): void {
    if (level < 0.01) return;
    const { ctx } = this,
      stereo = ctx.createStereoPanner();
    stereo.pan.value = clamp(pan, -0.84, 0.84);
    stereo.connect(this.out);
    const band = (buffer: AudioBuffer, hz: number, amp: number, start: number, rise: number, fall: number) => {
      const t = when + start,
        end = t + rise + fall;
      const s = ctx.createBufferSource(),
        f = ctx.createBiquadFilter(),
        g = ctx.createGain();
      s.buffer = buffer;
      f.type = 'lowpass';
      f.frequency.setValueAtTime(hz, t);
      f.frequency.exponentialRampToValueAtTime(hz * 0.45, end);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(amp * level, t + rise);
      g.gain.exponentialRampToValueAtTime(0.0001, end);
      s.connect(f);
      f.connect(g);
      g.connect(stereo);
      s.start(t, start);
      s.stop(end + 0.01);
    };
    band(this.brown, 112, 1.18, 0, 0.28, 2.4);
    band(this.brown, 69, 0.83, 0.47, 0.17, 1.95);
    band(this.hiss, 630, 0.47, 0.15, 0.31, 1.38);
  }
  step(
    { mass, force = 0.5, far = 5, pan = 0, tip = false, quiet = 1, wet = 0 }: StepSound,
    when = this.ctx.currentTime,
  ): void {
    this.many = this.many * Math.exp(-Math.max(0, when - this.last) / 0.3) + 1;
    this.last = Math.max(this.last, when);
    if (this.many > 9) {
      if (this.many > 16 && far > 9 + (this.n % 3) * 9) {
        this.n++;
        this.many -= 1;
        return;
      }
      quiet *= Math.pow(9 / this.many, 0.6);
    }
    const { ctx } = this,
      big = clamp(Math.log10(Math.max(1, mass)) / 4.2, 0, 1),
      loud =
        lerp(0.05, 1, Math.pow(big, 1.5)) *
        (0.45 + 0.55 * force) *
        clamp(5 / (3 + far), 0, 1.1) *
        lerp(1, 1.9, big) *
        quiet;
    if (loud < 0.004) return;
    const v = 1 + 0.16 * Math.sin(++this.n * 12.9898),
      out = ctx.createStereoPanner(),
      air = ctx.createBiquadFilter();
    out.pan.value = clamp(pan, -0.8, 0.8);
    air.type = 'lowpass';
    air.frequency.value = clamp(16000 / (1 + far * 0.06), 1800, 16000);
    air.connect(out);
    out.connect(this.out);
    const hit = (
      buffer: AudioBuffer,
      type: BiquadFilterType,
      hz: number,
      q: number,
      level: number,
      attack: number,
      fall: number,
      late = 0,
    ) => {
      const s = ctx.createBufferSource(),
        f = ctx.createBiquadFilter(),
        g = ctx.createGain(),
        t = when + late;
      s.buffer = buffer;
      f.type = type;
      f.frequency.value = hz;
      f.Q.value = q;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(Math.max(0.0002, level), t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + attack + fall);
      s.connect(f);
      f.connect(g);
      g.connect(air);
      s.start(t, (this.n * 0.37 + late * 7) % 1.2);
      s.stop(t + attack + fall + 0.02);
    };
    if (wet > 0) {
      const deep = clamp(wet / 0.5, 0, 1);
      hit(
        this.hiss,
        'bandpass',
        lerp(1900, 700, big) * v,
        0.7,
        loud * lerp(0.55, 0.9, deep),
        0.006,
        lerp(0.1, 0.34, big),
      );
      hit(
        this.hiss,
        'lowpass',
        lerp(620, 240, big) * v,
        1.4,
        loud * deep,
        0.03,
        lerp(0.14, 0.42, big),
        lerp(0.03, 0.09, big),
      );
      for (let i = 0; i < 4; i++)
        hit(
          this.hiss,
          'bandpass',
          lerp(3300, 1700, big) * (1 + 0.35 * Math.sin(this.n * 5.1 + i * 2)),
          6,
          loud * 0.12,
          0.003,
          0.05,
          lerp(0.09, 0.24, big) + i * 0.055 * v,
        );
      if (big > 0.75) hit(this.brown, 'lowpass', 85, 0.7, loud * 1.1, 0.05, 0.9);
      return;
    }
    if (tip) {
      hit(this.hiss, 'bandpass', 2600 * v, 3, loud * 0.5, 0.001, 0.035);
      hit(this.hiss, 'bandpass', 900 * v, 2, loud * 0.5, 0.002, 0.05);
    } else {
      const o = ctx.createOscillator(),
        g = ctx.createGain(),
        hz = lerp(150, 38, Math.pow(big, 0.8)) * v,
        fall = lerp(0.07, 0.5, big * big);
      o.frequency.setValueAtTime(hz * 1.7, when);
      o.frequency.exponentialRampToValueAtTime(hz, when + fall * 0.35);
      g.gain.setValueAtTime(0.0001, when);
      g.gain.linearRampToValueAtTime(loud * 0.9, when + lerp(0.004, 0.02, big));
      g.gain.exponentialRampToValueAtTime(0.0001, when + fall);
      o.connect(g);
      g.connect(air);
      o.start(when);
      o.stop(when + fall + 0.02);
      hit(this.hiss, 'lowpass', lerp(900, 260, big), 0.6, loud * 0.8, lerp(0.003, 0.014, big), lerp(0.05, 0.28, big));
    }
    hit(
      this.hiss,
      'bandpass',
      lerp(3400, 1500, big) * v,
      0.8,
      loud * 0.2,
      0.004,
      lerp(0.05, 0.2, big),
      lerp(0.004, 0.02, big),
    );
    for (let i = 0; i < 3; i++)
      hit(
        this.hiss,
        'bandpass',
        lerp(4200, 2300, big) * (1 + 0.3 * Math.sin(this.n * 3.7 + i)),
        2.5,
        loud * 0.07,
        0.002,
        0.035,
        lerp(0.03, 0.11, big) * (i + 1) * v,
      );
    if (big > 0.75) hit(this.brown, 'lowpass', 85, 0.7, loud * 2.2, 0.05, 1.1);
  }
}
export function heard(
  a: Pick<Creature, 'plan'>,
  e: StepEvent,
  camera: Camera,
  eye: Point3,
): Required<Omit<StepSound, 'quiet' | 'wet'>> {
  const p = a.plan,
    far = Math.hypot(e.x - eye.x, e.y - eye.y, e.z - eye.z),
    m = camera.matrixWorldInverse.elements,
    sx = m[0] * e.x + m[4] * e.y + m[8] * e.z + m[12];
  return { mass: p.mass / p.pairs, force: e.force, far, pan: (sx / Math.max(2, far)) * 1.2, tip: p.stance === 'arch' };
}
const crowd = (events: Timed<StepSound>[], t: number) => {
  let n = 0;
  for (const e of events) if (Math.abs(e.t - t) < 0.15 && e.mass <= 2000) n++;
  return 1 / Math.max(1, Math.pow(n / 3, 0.75));
};
export async function mix(
  events: Timed<StepSound>[],
  secs: number,
  wind = false,
  rate = 48000,
): Promise<Int16Array<ArrayBuffer>> {
  const ctx = new OfflineAudioContext(2, Math.ceil(secs * rate), rate),
    s = new Sound(ctx);
  if (wind) s.wind(0);
  for (const e of events)
    if (e.t >= 0 && e.t < secs) s.step({ ...e, quiet: e.mass > 2000 ? 1 : crowd(events, e.t) }, e.t);
  const b = await ctx.startRendering(),
    l = b.getChannelData(0),
    r = b.getChannelData(1),
    out = new Int16Array(l.length * 2);
  for (let i = 0; i < l.length; i++) {
    out[i * 2] = clamp(l[i], -1, 1) * 32767;
    out[i * 2 + 1] = clamp(r[i], -1, 1) * 32767;
  }
  return out;
}
