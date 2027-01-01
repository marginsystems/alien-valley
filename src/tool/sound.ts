import { hiss } from '../pod/sound.ts';
export interface ToolSound {
  click(): void;
  tick(share?: number): void;
  done(): void;
  warn(): void;
  dispose(): void;
}

export function createToolSound(ctx: BaseAudioContext, out: AudioNode): ToolSound {
  const white = hiss(ctx, 1),
    main = ctx.createGain();
  main.gain.value = 0.5;
  main.connect(out);
  let n = 0;
  function snap(hz: number, q: number, level: number, fall: number, late = 0) {
    const s = ctx.createBufferSource(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain(),
      t = ctx.currentTime + late;
    s.buffer = white;
    f.type = 'bandpass';
    f.frequency.value = hz;
    f.Q.value = q;
    g.gain.setValueAtTime(level, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + fall);
    s.connect(f);
    f.connect(g);
    g.connect(main);
    s.start(t, (++n * 0.173) % 0.8);
    s.stop(t + fall + 0.02);
  }
  function tone(hz: number, level: number, len: number, late = 0) {
    const o = ctx.createOscillator(),
      f = ctx.createBiquadFilter(),
      g = ctx.createGain(),
      t = ctx.currentTime + late;
    o.type = 'square';
    o.frequency.value = hz;
    f.type = 'bandpass';
    f.frequency.value = hz * 1.6;
    f.Q.value = 1.4;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(level, t + 0.004);
    g.gain.setValueAtTime(level, t + len - 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(f);
    f.connect(g);
    g.connect(main);
    o.start(t);
    o.stop(t + len + 0.02);
  }
  return {
    click() {
      snap(2600, 2, 0.5, 0.018);
      snap(1100, 3, 0.35, 0.03, 0.011);
    },
    tick(share = 0) {
      snap(3400 + 1800 * share, 5, 0.28 + 0.12 * share, 0.012);
    },
    done() {
      tone(880, 0.1, 0.09);
      tone(1174, 0.1, 0.16, 0.12);
      snap(1500, 3, 0.3, 0.03, 0.3);
    },
    warn() {
      for (let i = 0; i < 3; i++) tone(620, 0.13, 0.13, i * 0.22);
    },
    dispose() {
      main.disconnect();
    },
  };
}
