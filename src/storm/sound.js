// What a dust storm sounds like, made from noise: a far rumble one feels more than hears, wind that rises with the
// gusts, and sand: a dry hiss with single hits in it, on the visor outside, on metal inside the pod.

function make(ctx, seconds, fill) { // the same every time
  const n = Math.floor(ctx.sampleRate * seconds), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  let s = 90001;
  fill(d, n, () => (s = (s * 48271) % 2147483647) / 1073741823.5 - 1, ctx.sampleRate);
  // The end runs into the beginning, so the loop has no seam.
  const m = Math.floor(ctx.sampleRate * .25);
  for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * Math.sqrt(k) + d[n - m + i] * Math.sqrt(1 - k); }
  return { buffer: b, end: (n - m) / ctx.sampleRate };
}
const brown = (d, n, random) => { let y = 0; for (let i = 0; i < n; i++) { y = (y + .02 * random()) / 1.02; d[i] = y * 3.4; } };
const pink = (d, n, random) => { let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const w = random(); a = .99765 * a + w * .0990460; b = .96300 * b + w * .2965164; c = .57000 * c + w * 1.0526913; d[i] = (a + b + c + w * .1848) * .16; } };
// Single grains: short decaying clicks of every strength, many small ones and few large ones.
const hits = (rate, ring) => (d, n, random, sr) => {
  const each = Math.floor(sr * ring);
  for (let k = Math.floor(n / sr * rate); k > 0; k--) {
    const at = Math.floor((random() * .5 + .5) * (n - each)), loud = (random() * .5 + .5) ** 5 * .9 + .02, f = 2200 + 4200 * (random() * .5 + .5), turn = random() * 3;
    for (let i = 0; i < each; i++) d[at + i] += loud * Math.exp(-i / each * 7) * Math.sin(turn + i / sr * f * 6.2832);
  }
};

export function createSound(ctx, out) {
  const master = ctx.createGain(), wall = ctx.createBiquadFilter(), inner = ctx.createGain();
  master.gain.value = 0; wall.type = 'lowpass'; wall.frequency.value = Math.min(18000, ctx.sampleRate * .49); wall.Q.value = .4;
  wall.connect(master); inner.connect(master); master.connect(out);
  const sources = [];
  const voice = ({ buffer, end }, to, type, hz, q, rate = 1) => {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = buffer; s.loop = true; s.loopEnd = end; s.playbackRate.value = rate; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0;
    s.connect(f); f.connect(g); g.connect(to); s.start(0, sources.length * .37 % end); sources.push(s);
    return { gain: g.gain, hz: f.frequency };
  };
  const deep = make(ctx, 11, brown), air = make(ctx, 7, pink), sand = make(ctx, 5, hits(340, .006)), metal = make(ctx, 6, hits(90, .05));
  const rumble = voice(deep, wall, 'lowpass', 74, .8, .7), roll = voice(deep, wall, 'lowpass', 210, .5, .93);
  const body = voice(air, wall, 'bandpass', 320, .7), howl = voice(air, wall, 'bandpass', 640, 6, .9), hiss = voice(air, wall, 'highpass', 2600, .5, 1.2);
  const visor = voice(sand, wall, 'highpass', 1800, .6), hull = voice(metal, inner, 'bandpass', 2300, .9, .8), drum = voice(sand, inner, 'bandpass', 1250, 1.4, .55), shake = voice(deep, inner, 'lowpass', 120, 1.2, .8);
  const to = (param, value, soon = .12) => param.setTargetAtTime(value, ctx.currentTime, soon);
  const claps = new Set(); let quiet = 0;

  return {
    out: master,
    update(storm, wind, thick) {
      const on = storm.phase !== 'calm';
      if (on) quiet = 0; else if (++quiet > 3) return;   // calm air: everything has been told to fade already
      const shut = storm.shelter, speed = Math.hypot(wind.x, wind.z), w = Math.min(1, speed / 32);
      // The rumble is heard from the first second, long before the wind.
      const near = on ? Math.max(thick, Math.exp(-Math.min(storm.eta, 90) / 26)) : 0, much = Math.min(1, thick * w * 1.5);
      to(master.gain, on ? .52 : 0, on ? .4 : 1.2);          // the loudest gust with thunder stays below 1
      to(wall.frequency, Math.min(18000, ctx.sampleRate * .49) * Math.pow(.022, shut), .1);
      to(rumble.gain, near * 1.15, .5); to(roll.gain, near * near * .75, .4);
      to(body.gain, w ** 1.4 * 1.05); to(body.hz, 190 + 480 * w);
      to(howl.gain, w ** 2.4 * .55); to(howl.hz, 330 + 640 * w, .2);
      to(hiss.gain, much * .30 + w ** 3 * .05);
      to(visor.gain, much * .55);
      to(hull.gain, much * shut * .42); to(drum.gain, much * shut * .5); to(shake.gain, much * shut * .6);
    },
    // Thunder: late by its distance, a crack when it is near, a long roll when it is far. It rolls in several waves.
    thunder(strength, metres, n = 1) {
      const from = ctx.currentTime + metres / 340, near = Math.exp(-metres / 130), long = 2.6 + Math.min(4, metres / 260);
      const dice = k => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
      const s = ctx.createBufferSource(), low = ctx.createBiquadFilter(), g = ctx.createGain(), loud = Math.min(1.5, .45 + strength * .35) / (1 + metres / 420);
      s.buffer = deep.buffer; s.loop = true; s.loopEnd = deep.end; s.playbackRate.value = .85 + .5 * near + .2 * dice(1);
      low.type = 'lowpass'; low.Q.value = .5;
      low.frequency.setValueAtTime(120 + 1500 * near, from); low.frequency.exponentialRampToValueAtTime(70, from + long);
      g.gain.setValueAtTime(0, ctx.currentTime); g.gain.setValueAtTime(0, from);
      let t = from + .02 + .16 * (1 - near); g.gain.linearRampToValueAtTime(loud * 2.4, t);
      for (let k = 0, left = 1; k < 4; k++) {
        left *= .62; t += .16 + .3 * dice(k + 2); g.gain.linearRampToValueAtTime(loud * left * 1.1, t);
        t += .10 + .22 * dice(k + 9); g.gain.linearRampToValueAtTime(loud * left * (1.5 + dice(k + 20)), t);
      }
      g.gain.exponentialRampToValueAtTime(.0008, t + long); g.gain.linearRampToValueAtTime(0, t + long + .1);
      s.connect(low); low.connect(g); g.connect(wall); s.start(from, dice(5) * 8); s.stop(t + long + .2);
      claps.add(s); s.onended = () => { claps.delete(s); g.disconnect(); };
    },
    dispose() { for (const s of [...sources, ...claps]) { s.stop(); s.disconnect(); } master.disconnect(); },
  };
}
