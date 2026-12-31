// What the pod sounds like: motor, seal, latches, metal that works in the storm, steps on plates, a low hum. All of it
// is made here from noise and a few oscillators. Nothing plays until `createPodSound` is given a context.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export function hiss(ctx, secs, brown) {
  const b = ctx.createBuffer(1, ctx.sampleRate * secs, ctx.sampleRate), d = b.getChannelData(0); let s = 48611, y = 0
  for (let i = 0; i < d.length; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; const x = s / 0x3fffffff - 1; if (brown) { y = (y + .02 * x) / 1.02; d[i] = y * 3.2 } else d[i] = x }
  return b
}
export function createPodSound(ctx, out) {
  const white = hiss(ctx, 2), brown = hiss(ctx, 5, true), main = ctx.createGain(); main.connect(out)
  const outside = ctx.createBiquadFilter(); outside.type = 'lowpass'; outside.frequency.value = 9000; outside.connect(main)
  const loop = (buffer, type, hz, q, to) => { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buffer; s.loop = true; f.type = type; f.frequency.value = hz; f.Q.value = q; g.gain.value = 0; s.connect(f); f.connect(g); g.connect(to); s.start(); return {s, f, g} }
  // Motor: a worm gear's whine over a pump's rumble.
  const whine = ctx.createOscillator(), whine2 = ctx.createOscillator(), shape = ctx.createBiquadFilter(), motor = ctx.createGain(); whine.type = 'sawtooth'; whine2.type = 'triangle'; shape.type = 'lowpass'; shape.frequency.value = 900; shape.Q.value = 2; motor.gain.value = 0
  whine.connect(shape); whine2.connect(shape); shape.connect(motor); motor.connect(outside); whine.start(); whine2.start()
  const pump = loop(brown, 'lowpass', 260, .8, outside), oil = loop(white, 'bandpass', 1900, 1.2, outside)
  const hum = ctx.createOscillator(), hum2 = ctx.createOscillator(), humming = ctx.createGain(); hum.frequency.value = 58; hum2.frequency.value = 116.6; humming.gain.value = 0; const h2 = ctx.createGain(); h2.gain.value = .35; hum.connect(humming); hum2.connect(h2); h2.connect(humming); humming.connect(main); hum.start(); hum2.start()
  const fan = loop(brown, 'bandpass', 340, .6, main), rattle = loop(white, 'bandpass', 2300, 9, outside)
  let n = 0
  function hit(buffer, type, hz, q, level, attack, fall, late = 0, to = outside, glide = 1) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + late; n++
    s.buffer = buffer; f.type = type; f.frequency.setValueAtTime(hz, t); if (glide !== 1) f.frequency.exponentialRampToValueAtTime(hz * glide, t + attack + fall); f.Q.value = q
    g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(Math.max(.0002, level), t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + attack + fall)
    s.connect(f); f.connect(g); g.connect(to); s.start(t, (n * .37) % 1.3); s.stop(t + attack + fall + .03)
  }
  // Struck metal: a few partials that do not fit together, each dying at its own speed.
  function ring(base, level, fall, late = 0, parts = [1, 2.32, 3.87, 5.21], to = outside) {
    const t = ctx.currentTime + late
    parts.forEach((p, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), f = fall / (1 + i * .8); o.frequency.value = base * p * (1 + .004 * Math.sin(++n * 7.1)); g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(level / (1 + i * 1.1), t + .002); g.gain.exponentialRampToValueAtTime(.0001, t + f); o.connect(g); g.connect(to); o.start(t); o.stop(t + f + .02) })
  }
  return {
    // Every frame: how fast the door moves, how near the ear is, how far inside it is, how hard the storm shakes.
    set({speed, open, far, inside, storm}) {
      const t = ctx.currentTime, near = clamp(3.2 / (2 + far), 0, 1), v = Math.abs(speed), to = (p, x, s = .05) => p.setTargetAtTime(x, t, s)
      to(outside.frequency, 1400 + 9000 * near); to(motor.gain, v * .10 * near); to(whine.frequency, 62 + 150 * v + 14 * Math.sin(open * 9)); to(whine2.frequency, 187 + 460 * v); to(shape.frequency, 500 + 900 * v)
      to(pump.g.gain, clamp(v * 1.6, 0, 1) * .5 * near); to(oil.g.gain, v * .03 * near)
      to(humming.gain, .022 * (inside * .85 + .15 * near), .3); to(fan.g.gain, .10 * inside, .3); to(rattle.g.gain, storm * storm * .02 * (.4 + inside) * near, .15)
    },
    event(name, near) {
      if (name === 'open') { hit(white, 'bandpass', 1500, 1.4, .30 * near, .002, .07); ring(168, .10 * near, .5); hit(white, 'highpass', 2600, .5, .16 * near, .03, .5, .06) }        // latch, then air
      if (name === 'free') { hit(white, 'bandpass', 700, .8, .12 * near, .02, .22); hit(brown, 'lowpass', 160, .8, .5 * near, .01, .3) }
      if (name === 'close') { hit(white, 'bandpass', 1900, 2, .16 * near, .002, .05); ring(240, .05 * near, .25) }
      if (name === 'up') { hit(brown, 'lowpass', 130, 1, .8 * near, .006, .35); ring(74, .12 * near, .9, 0, [1, 2.7, 4.1]) }
      if (name === 'seal') hit(white, 'bandpass', 900, .7, .2 * near, .08, .3, 0, outside, .5)
      if (name === 'shut') { hit(brown, 'lowpass', 110, 1, 1.4 * near, .005, .5); ring(61, .26 * near, 1.4, 0, [1, 1.93, 3.3, 4.9]); hit(white, 'bandpass', 1200, 1.2, .28 * near, .002, .08, .02); for (let i = 0; i < 3; i++) hit(white, 'bandpass', 1700 + i * 260, 3, .16 * near, .002, .05, .16 + i * .09) }
    },
    // Metal under load: a scrape that sticks and slips, sinking in pitch.
    creak(level, luck) {
      const hz = 130 + 330 * luck, len = .5 + 1.1 * (1 - luck), t = ctx.currentTime, o = ctx.createOscillator(), a = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), k = ctx.createGain()
      o.type = 'sawtooth'; o.frequency.setValueAtTime(hz * 1.15, t); o.frequency.exponentialRampToValueAtTime(hz * .8, t + len); a.type = 'square'; a.frequency.setValueAtTime(27 + 25 * luck, t); a.frequency.linearRampToValueAtTime(9, t + len); k.gain.value = .5
      f.type = 'bandpass'; f.frequency.value = hz * 3.1; f.Q.value = 6; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(level * .22, t + len * .25); g.gain.exponentialRampToValueAtTime(.0001, t + len)
      const m = ctx.createGain(); m.gain.value = .5; a.connect(k); k.connect(m.gain); o.connect(f); f.connect(m); m.connect(g); g.connect(main); o.start(t); a.start(t); o.stop(t + len + .05); a.stop(t + len + .05)
      hit(brown, 'lowpass', 190, 1, level * .5, .05, len * .7, 0, main)
    },
    // A buckle or the tag at the window against its own hook.
    clink(level, of) { const v = 1 + .06 * Math.sin(++n * 5.3); ring((of === 1 ? 2650 : 1480) * v, .012 * level, .10, 0, [1, 1.62, 2.71], main); hit(white, 'bandpass', 4200 * v, 4, .010 * level, .001, .03, 0, main) },
    step({ramp, force = .5, near = 1}) {
      const v = 1 + .13 * Math.sin(++n * 12.99), l = (.3 + .7 * force) * near
      if (ramp) { ring(96 * v, .20 * l, .34, 0, [1, 2.41, 3.9, 6.3]); hit(brown, 'lowpass', 210 * v, .9, .7 * l, .004, .14); hit(white, 'bandpass', 2700 * v, 1.2, .10 * l, .003, .06, .008) }
      else { hit(brown, 'lowpass', 150 * v, 1, .7 * l, .005, .12); ring(128 * v, .05 * l, .16, 0, [1, 2.2]); hit(white, 'bandpass', 1500 * v, 1, .05 * l, .004, .05) }
    },
    dispose() { for (const s of [whine, whine2, hum, hum2, pump.s, oil.s, fan.s, rattle.s]) s.stop(); main.disconnect() }
  }
}
