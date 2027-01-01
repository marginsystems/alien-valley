import { clamp, lerp } from '../animal/random.ts';
import { seeded } from '../animal/random.ts';
import type { Plan, Random } from '../animal/types.ts';
import type { Call } from './types.ts';

export interface Cry {
  plan: Pick<Plan, 'seed' | 'mass' | 'stance'>;
  what?: Call;
  far?: number;
  pan?: number;
  young?: boolean;
}
interface Throat {
  what: Call;
  big: number;
  lizard: boolean;
  r: Random;
}

function hiss(ctx: BaseAudioContext) {
  const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate),
    d = b.getChannelData(0),
    r = seeded(77);
  for (let i = 0; i < d.length; i++) d[i] = r.next() * 2 - 1;
  return b;
}

export class Voices {
  declare ctx: BaseAudioContext;
  declare out: GainNode;
  declare hiss: AudioBuffer;
  declare count: number;
  constructor(ctx: BaseAudioContext, out: AudioNode) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    this.out.connect(out);
    this.hiss = hiss(ctx);
    this.count = 0;
  }
  call({ plan, what = 'talk', far = 10, pan = 0, young = false }: Cry, when = this.ctx.currentTime): void {
    if (far > 110) return;
    const { ctx } = this,
      r = seeded(plan.seed * 31 + ++this.count),
      mass = Math.max(20, plan.mass),
      big = clamp(Math.log10(mass / 100) / 3, 0, 1);
    const base = 520 * Math.pow(mass / 100, -0.36) * (young ? 1.5 : 1) * r.range(0.94, 1.06),
      insect = plan.stance === 'arch',
      lizard = plan.stance === 'sprawl';
    const loud = clamp((lerp(0.16, 0.5, big) * 9) / (6 + far), 0, 0.6) * (what === 'talk' ? 0.5 : 1),
      out = ctx.createGain(),
      air = ctx.createBiquadFilter(),
      side = ctx.createStereoPanner();
    air.type = 'lowpass';
    air.frequency.value = clamp(9000 / (1 + far * 0.06), 700, 9000);
    side.pan.value = clamp(pan, -0.85, 0.85);
    out.gain.value = loud;
    out.connect(air);
    air.connect(side);
    side.connect(this.out);
    let t = when + 0.01 + far / 340;
    if (insect) {
      const n = what === 'talk' ? r.int(3, 6) : r.int(9, 14),
        gap = what === 'talk' ? 0.085 : 0.045;
      for (let i = 0; i < n; i++)
        this.click(
          out,
          t + i * gap * r.range(0.85, 1.15),
          lerp(2300, 900, big) * r.range(0.9, 1.1),
          0.5 + 0.5 * Math.sin((i / n) * Math.PI),
        );
      return;
    }
    const long = (what === 'warn' ? 1.15 : what === 'alarm' ? 0.55 : 0.42) * lerp(0.75, 2.3, big),
      times = what === 'alarm' ? r.int(2, 3) : 1;
    for (let i = 0; i < times; i++) {
      this.throat(out, t, long, base * (i ? 0.94 : 1), { what, big, lizard, r });
      t += long * (1.05 + r.range(0, 0.25));
    }
  }
  click(out: AudioNode, t: number, hz: number, level: number): void {
    const { ctx } = this,
      s = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain();
    s.buffer = this.hiss;
    f.type = 'bandpass';
    f.frequency.value = hz;
    f.Q.value = 9;
    g.gain.setValueAtTime(level * 2.6, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.028);
    s.connect(f);
    f.connect(g);
    g.connect(out);
    s.start(t, (hz * 0.001) % 1);
    s.stop(t + 0.04);
  }
  throat(out: AudioNode, t: number, long: number, hz: number, { what, big, lizard, r }: Throat): void {
    const { ctx } = this,
      end = t + long,
      mix = ctx.createGain(),
      g = mix.gain;
    g.setValueAtTime(0.0001, t);
    g.linearRampToValueAtTime(1, t + long * 0.16);
    g.linearRampToValueAtTime(0.75, t + long * 0.6);
    g.exponentialRampToValueAtTime(0.0008, end);
    mix.connect(out);
    const bend = what === 'alarm' ? [0.82, 1.5, 1.05] : what === 'warn' ? [1.05, 0.86, 0.62] : [0.95, 1.18, 0.88];
    const throat = [
      [1.9, 7, 1],
      [4.4, 9, 0.55],
      [8.2, 10, 0.22],
    ].map(([k, q, level]) => {
      const f = ctx.createBiquadFilter(),
        v = ctx.createGain();
      f.type = 'bandpass';
      f.Q.value = q * 0.55;
      f.frequency.setValueAtTime(clamp(hz * k * 1.2, 90, 7000), t);
      f.frequency.linearRampToValueAtTime(clamp(hz * k * 1.75, 120, 8000), t + long * 0.4);
      f.frequency.linearRampToValueAtTime(clamp(hz * k, 80, 7000), end);
      v.gain.value = level * 1.7;
      f.connect(v);
      v.connect(mix);
      return f;
    });
    const rattle = ctx.createOscillator(),
      depth = ctx.createGain(),
      am = ctx.createGain();
    rattle.type = 'triangle';
    rattle.frequency.setValueAtTime(lerp(34, 13, big) * r.range(0.9, 1.1), t);
    depth.gain.value = what === 'warn' ? 0.55 : lizard ? 0.5 : 0.28;
    am.gain.value = 0.6;
    rattle.connect(depth);
    depth.connect(am.gain);
    rattle.start(t);
    rattle.stop(end);
    for (const off of [-7, 9]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = off;
      o.frequency.setValueAtTime(hz * bend[0], t);
      o.frequency.linearRampToValueAtTime(hz * bend[1], t + long * 0.38);
      o.frequency.exponentialRampToValueAtTime(hz * bend[2], end);
      const v = ctx.createGain();
      v.gain.value = lizard ? 0.12 : 0.3;
      o.connect(v);
      v.connect(am);
      o.start(t);
      o.stop(end);
    }
    for (const f of throat) am.connect(f);
    const s = ctx.createBufferSource(),
      b = ctx.createBiquadFilter(),
      v = ctx.createGain();
    s.buffer = this.hiss;
    s.loop = true;
    b.type = 'bandpass';
    b.frequency.value = clamp(hz * (lizard ? 14 : 6), 500, 5200);
    b.Q.value = 0.8;
    v.gain.setValueAtTime(0.0001, t);
    v.gain.linearRampToValueAtTime(lizard ? 0.8 : 0.24, t + long * 0.25);
    v.gain.exponentialRampToValueAtTime(0.0008, end);
    s.connect(b);
    b.connect(v);
    v.connect(mix);
    s.start(t, r.range(0, 1));
    s.stop(end + 0.02);
  }
}
