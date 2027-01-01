import type { DoorEvent } from './door.ts';

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
export function hiss(ctx: BaseAudioContext, secs: number, brown?: boolean): AudioBuffer {
  const b = ctx.createBuffer(1, ctx.sampleRate * secs, ctx.sampleRate),
    d = b.getChannelData(0);
  let s = 48611,
    y = 0;
  for (let i = 0; i < d.length; i++) {
    s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff;
    const x = s / 0x3fffffff - 1;
    if (brown) {
      y = (y + 0.02 * x) / 1.02;
      d[i] = y * 3.2;
    } else d[i] = x;
  }
  return b;
}
export interface PodNoise {
  speed: number;
  open: number;
  far: number;
  inside: number;
  storm: number;
}

export interface Tread {
  ramp: boolean;
  force?: number;
  near?: number;
}

export interface PodSound {
  set(now: PodNoise): void;
  event(name: DoorEvent, near: number): void;
  creak(level: number, luck: number): void;
  clink(level: number, of: number): void;
  step(tread: Tread): void;
  dispose(): void;
}

export function createPodSound(ctx: BaseAudioContext, out: AudioNode): PodSound {
  const white = hiss(ctx, 2),
    brown = hiss(ctx, 5, true),
    main = ctx.createGain();
  main.connect(out);
  const outside = ctx.createBiquadFilter();
  outside.type = 'lowpass';
  outside.frequency.value = 9000;
  outside.connect(main);
  const loop = (buffer: AudioBuffer, type: BiquadFilterType, hz: number, q: number, to: AudioNode) => {
    const s = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain();
    s.buffer = buffer;
    s.loop = true;
    f.type = type;
    f.frequency.value = hz;
    f.Q.value = q;
    g.gain.value = 0;
    s.connect(f);
    f.connect(g);
    g.connect(to);
    s.start();
    return { s, f, g };
  };
  const whine = ctx.createOscillator(),
    whine2 = ctx.createOscillator(),
    shape = ctx.createBiquadFilter(),
    motor = ctx.createGain();
  whine.type = 'sawtooth';
  whine2.type = 'triangle';
  shape.type = 'lowpass';
  shape.frequency.value = 900;
  shape.Q.value = 2;
  motor.gain.value = 0;
  whine.connect(shape);
  whine2.connect(shape);
  shape.connect(motor);
  motor.connect(outside);
  whine.start();
  whine2.start();
  const pump = loop(brown, 'lowpass', 260, 0.8, outside),
    oil = loop(white, 'bandpass', 1900, 1.2, outside);
  const hum = ctx.createOscillator(),
    hum2 = ctx.createOscillator(),
    humming = ctx.createGain();
  hum.frequency.value = 58;
  hum2.frequency.value = 116.6;
  humming.gain.value = 0;
  const h2 = ctx.createGain();
  h2.gain.value = 0.35;
  hum.connect(humming);
  hum2.connect(h2);
  h2.connect(humming);
  humming.connect(main);
  hum.start();
  hum2.start();
  const fan = loop(brown, 'bandpass', 340, 0.6, main),
    rattle = loop(white, 'bandpass', 2300, 9, outside);
  let n = 0;
  function hit(
    buffer: AudioBuffer,
    type: BiquadFilterType,
    hz: number,
    q: number,
    level: number,
    attack: number,
    fall: number,
    late = 0,
    to: AudioNode = outside,
    glide = 1,
  ) {
    const s = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain(),
      t = ctx.currentTime + late;
    n++;
    s.buffer = buffer;
    f.type = type;
    f.frequency.setValueAtTime(hz, t);
    if (glide !== 1) f.frequency.exponentialRampToValueAtTime(hz * glide, t + attack + fall);
    f.Q.value = q;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(Math.max(0.0002, level), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + fall);
    s.connect(f);
    f.connect(g);
    g.connect(to);
    s.start(t, (n * 0.37) % 1.3);
    s.stop(t + attack + fall + 0.03);
  }
  function ring(
    base: number,
    level: number,
    fall: number,
    late = 0,
    parts = [1, 2.32, 3.87, 5.21],
    to: AudioNode = outside,
  ) {
    const t = ctx.currentTime + late;
    parts.forEach((p, i) => {
      const o = ctx.createOscillator(),
        g = ctx.createGain(),
        f = fall / (1 + i * 0.8);
      o.frequency.value = base * p * (1 + 0.004 * Math.sin(++n * 7.1));
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(level / (1 + i * 1.1), t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + f);
      o.connect(g);
      g.connect(to);
      o.start(t);
      o.stop(t + f + 0.02);
    });
  }
  return {
    set({ speed, open, far, inside, storm }) {
      const t = ctx.currentTime,
        near = clamp(3.2 / (2 + far), 0, 1),
        v = Math.abs(speed),
        to = (p: AudioParam, x: number, s = 0.05) => p.setTargetAtTime(x, t, s);
      to(outside.frequency, 1400 + 9000 * near);
      to(motor.gain, v * 0.1 * near);
      to(whine.frequency, 62 + 150 * v + 14 * Math.sin(open * 9));
      to(whine2.frequency, 187 + 460 * v);
      to(shape.frequency, 500 + 900 * v);
      to(pump.g.gain, clamp(v * 1.6, 0, 1) * 0.5 * near);
      to(oil.g.gain, v * 0.03 * near);
      to(humming.gain, 0.022 * (inside * 0.85 + 0.15 * near), 0.3);
      to(fan.g.gain, 0.1 * inside, 0.3);
      to(rattle.g.gain, storm * storm * 0.02 * (0.4 + inside) * near, 0.15);
    },
    event(name, near) {
      if (name === 'open') {
        hit(white, 'bandpass', 1500, 1.4, 0.3 * near, 0.002, 0.07);
        ring(168, 0.1 * near, 0.5);
        hit(white, 'highpass', 2600, 0.5, 0.16 * near, 0.03, 0.5, 0.06);
      }
      if (name === 'free') {
        hit(white, 'bandpass', 700, 0.8, 0.12 * near, 0.02, 0.22);
        hit(brown, 'lowpass', 160, 0.8, 0.5 * near, 0.01, 0.3);
      }
      if (name === 'close') {
        hit(white, 'bandpass', 1900, 2, 0.16 * near, 0.002, 0.05);
        ring(240, 0.05 * near, 0.25);
      }
      if (name === 'up') {
        hit(brown, 'lowpass', 130, 1, 0.8 * near, 0.006, 0.35);
        ring(74, 0.12 * near, 0.9, 0, [1, 2.7, 4.1]);
      }
      if (name === 'seal') hit(white, 'bandpass', 900, 0.7, 0.2 * near, 0.08, 0.3, 0, outside, 0.5);
      if (name === 'shut') {
        hit(brown, 'lowpass', 110, 1, 1.4 * near, 0.005, 0.5);
        ring(61, 0.26 * near, 1.4, 0, [1, 1.93, 3.3, 4.9]);
        hit(white, 'bandpass', 1200, 1.2, 0.28 * near, 0.002, 0.08, 0.02);
        for (let i = 0; i < 3; i++)
          hit(white, 'bandpass', 1700 + i * 260, 3, 0.16 * near, 0.002, 0.05, 0.16 + i * 0.09);
      }
    },
    creak(level, luck) {
      const hz = 130 + 330 * luck,
        len = 0.5 + 1.1 * (1 - luck),
        t = ctx.currentTime,
        o = ctx.createOscillator(),
        a = ctx.createOscillator(),
        f = ctx.createBiquadFilter(),
        g = ctx.createGain(),
        k = ctx.createGain();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(hz * 1.15, t);
      o.frequency.exponentialRampToValueAtTime(hz * 0.8, t + len);
      a.type = 'square';
      a.frequency.setValueAtTime(27 + 25 * luck, t);
      a.frequency.linearRampToValueAtTime(9, t + len);
      k.gain.value = 0.5;
      f.type = 'bandpass';
      f.frequency.value = hz * 3.1;
      f.Q.value = 6;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(level * 0.22, t + len * 0.25);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      const m = ctx.createGain();
      m.gain.value = 0.5;
      a.connect(k);
      k.connect(m.gain);
      o.connect(f);
      f.connect(m);
      m.connect(g);
      g.connect(main);
      o.start(t);
      a.start(t);
      o.stop(t + len + 0.05);
      a.stop(t + len + 0.05);
      hit(brown, 'lowpass', 190, 1, level * 0.5, 0.05, len * 0.7, 0, main);
    },
    clink(level, of) {
      const v = 1 + 0.06 * Math.sin(++n * 5.3);
      ring((of === 1 ? 2650 : 1480) * v, 0.012 * level, 0.1, 0, [1, 1.62, 2.71], main);
      hit(white, 'bandpass', 4200 * v, 4, 0.01 * level, 0.001, 0.03, 0, main);
    },
    step({ ramp, force = 0.5, near = 1 }) {
      const v = 1 + 0.13 * Math.sin(++n * 12.99),
        l = (0.3 + 0.7 * force) * near;
      if (ramp) {
        ring(96 * v, 0.2 * l, 0.34, 0, [1, 2.41, 3.9, 6.3]);
        hit(brown, 'lowpass', 210 * v, 0.9, 0.7 * l, 0.004, 0.14);
        hit(white, 'bandpass', 2700 * v, 1.2, 0.1 * l, 0.003, 0.06, 0.008);
      } else {
        hit(brown, 'lowpass', 150 * v, 1, 0.7 * l, 0.005, 0.12);
        ring(128 * v, 0.05 * l, 0.16, 0, [1, 2.2]);
        hit(white, 'bandpass', 1500 * v, 1, 0.05 * l, 0.004, 0.05);
      }
    },
    dispose() {
      for (const s of [whine, whine2, hum, hum2, pump.s, oil.s, fan.s, rattle.s]) s.stop();
      main.disconnect();
    },
  };
}
