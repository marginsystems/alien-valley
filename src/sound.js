// Footfalls and wind, made from noise. What a step sounds like follows from the weight on it.
import {clamp, lerp} from './animal/random.js'

// The same hiss every time. The samples do not depend on the context, so they can be made before there is one.
class Grain {
  constructor(brown) { this.brown = brown; this.d = new Float32Array(0); this.n = 0; this.s = 20731; this.y = 0 }
  // Up to `n` samples; with `ms` it stops after that time and says whether it got there.
  fill(n, ms = Infinity) {
    if (this.d.length < n) { const d = new Float32Array(n); d.set(this.d.subarray(0, this.n)); this.d = d }
    const {d, brown} = this, end = performance.now() + ms; let {s, y} = this
    while (this.n < n) {
      const to = Math.min(n, this.n + 1024)
      for (let i = this.n; i < to; i++) { s = (Math.imul(s, 1103515245) + 12345) & 0x7fffffff; const x = s / 0x3fffffff - 1; if (brown) { y = (y + .02 * x) / 1.02; d[i] = y * 3.2 } else d[i] = x }
      this.n = to; if (performance.now() > end) break
    }
    this.s = s; this.y = y; return this.n >= n
  }
}
const GRAINS = [new Grain(false), new Grain(true)], SECS = [2, 8]
function noise(ctx, which) {
  const n = Math.floor(ctx.sampleRate * SECS[which]), b = ctx.createBuffer(1, n, ctx.sampleRate), g = GRAINS[which]; g.fill(n); b.getChannelData(0).set(g.d.subarray(0, n)); return b
}
// Makes the samples in small bites while the title is up, so that the first click does not wait for them.
export async function ahead(rate = 48000) { for (const [i, g] of GRAINS.entries()) while (!g.fill(rate * SECS[i], 3)) await new Promise(r => setTimeout(r, 12)) }

export class Sound {
  constructor(ctx, out = ctx.destination) {
    this.ctx = ctx; this.out = ctx.createGain(); const c = ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 4; c.attack.value = .004; c.release.value = .22; this.out.connect(c)
    // The last word: nothing gets louder than the loudspeaker allows.
    const top = ctx.createDynamicsCompressor(), after = ctx.createGain(); top.threshold.value = -4; top.knee.value = 0; top.ratio.value = 20; top.attack.value = .001; top.release.value = .12; after.gain.value = .72; c.connect(top); top.connect(after); after.connect(out); this.many = 0; this.last = 0
    this.hiss = noise(ctx, 0); this.brown = noise(ctx, 1); this.n = 0
  }
  wind(when = 0, level = .1) {
    const {ctx} = this, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = this.brown; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; g.gain.value = level
    for (const [hz, deep, to] of [[.071, level * .45, g.gain], [.113, 170, f.frequency], [.19, level * .2, g.gain]]) { const o = ctx.createOscillator(), k = ctx.createGain(); o.frequency.value = hz; k.gain.value = deep; o.connect(k); k.connect(to); o.start(when) }
    s.connect(f); f.connect(g); g.connect(this.out); s.start(when)
    // A thin whistle over the ridge.
    const t = ctx.createBufferSource(), b = ctx.createBiquadFilter(), h = ctx.createGain(), o = ctx.createOscillator(), k = ctx.createGain(); t.buffer = this.hiss; t.loop = true; b.type = 'bandpass'; b.frequency.value = 620; b.Q.value = 5; h.gain.value = level * .05; o.frequency.value = .053; k.gain.value = level * .05
    o.connect(k); k.connect(h.gain); t.connect(b); b.connect(h); h.connect(this.out); t.start(when); o.start(when)
  }
  // mass on the foot in kg, force 0..1, far = metres to the ear, size = how big the scene is, pan -1..1
  step({mass, force = .5, far = 5, pan = 0, tip = false, quiet = 1}, when = this.ctx.currentTime) {
    // A herd that runs: many feet melt together, each one quieter, and far ones are not heard one by one.
    this.many = this.many * Math.exp(-Math.max(0, when - this.last) / .3) + 1; this.last = Math.max(this.last, when); if (this.many > 9) { if (this.many > 16 && far > 9 + (this.n % 3) * 9) { this.n++; this.many -= 1; return } quiet *= Math.pow(9 / this.many, .6) }
    const {ctx} = this, big = clamp(Math.log10(Math.max(1, mass)) / 4.2, 0, 1), loud = lerp(.05, 1, Math.pow(big, 1.5)) * (.45 + .55 * force) * clamp(5 / (3 + far), 0, 1.1) * lerp(1, 1.9, big) * quiet; if (loud < .004) return
    const v = 1 + .16 * Math.sin(++this.n * 12.9898), out = ctx.createStereoPanner(), air = ctx.createBiquadFilter(); out.pan.value = clamp(pan, -.8, .8); air.type = 'lowpass'; air.frequency.value = clamp(16000 / (1 + far * .06), 1800, 16000); air.connect(out); out.connect(this.out)
    const hit = (buffer, type, hz, q, level, attack, fall, late = 0) => {
      const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = when + late; s.buffer = buffer; f.type = type; f.frequency.value = hz; f.Q.value = q
      g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(Math.max(.0002, level), t + attack); g.gain.exponentialRampToValueAtTime(.0001, t + attack + fall)
      s.connect(f); f.connect(g); g.connect(air); s.start(t, (this.n * .37 + late * 7) % 1.2); s.stop(t + attack + fall + .02)
    }
    if (tip) { hit(this.hiss, 'bandpass', 2600 * v, 3, loud * .5, .001, .035); hit(this.hiss, 'bandpass', 900 * v, 2, loud * .5, .002, .05) } else {
      const o = ctx.createOscillator(), g = ctx.createGain(), hz = lerp(150, 38, Math.pow(big, .8)) * v, fall = lerp(.07, .5, big * big)
      o.frequency.setValueAtTime(hz * 1.7, when); o.frequency.exponentialRampToValueAtTime(hz, when + fall * .35); g.gain.setValueAtTime(.0001, when); g.gain.linearRampToValueAtTime(loud * .9, when + lerp(.004, .02, big)); g.gain.exponentialRampToValueAtTime(.0001, when + fall)
      o.connect(g); g.connect(air); o.start(when); o.stop(when + fall + .02)
      hit(this.hiss, 'lowpass', lerp(900, 260, big), .6, loud * .8, lerp(.003, .014, big), lerp(.05, .28, big))
    }
    // Grit under the sole, then what rolls away.
    hit(this.hiss, 'bandpass', lerp(3400, 1500, big) * v, .8, loud * .2, .004, lerp(.05, .2, big), lerp(.004, .02, big))
    for (let i = 0; i < 3; i++) hit(this.hiss, 'bandpass', lerp(4200, 2300, big) * (1 + .3 * Math.sin(this.n * 3.7 + i)), 2.5, loud * .07, .002, .035, lerp(.03, .11, big) * (i + 1) * v)
    if (big > .75) hit(this.brown, 'lowpass', 85, .7, loud * 2.2, .05, 1.1) // the ground answers
  }
}
// What a step tells the ear, from the animal and the camera.
export function heard(a, e, camera, eye) {
  const p = a.plan, far = Math.hypot(e.x - eye.x, e.y - eye.y, e.z - eye.z), m = camera.matrixWorldInverse.elements, sx = m[0] * e.x + m[4] * e.y + m[8] * e.z + m[12]
  return {mass: p.mass / p.pairs, force: e.force, far, pan: sx / Math.max(2, far) * 1.2, tip: p.stance === 'arch'}
}
// Many small feet at once melt into one rustle: the more there are, the quieter each.
const crowd = (events, t) => { let n = 0; for (const e of events) if (Math.abs(e.t - t) < .15 && e.mass <= 2000) n++; return 1 / Math.max(1, Math.pow(n / 3, .75)) }
// A film's sound, mixed in one go: hear(events, seconds) -> interleaved 16-bit samples
export async function mix(events, secs, wind = false, rate = 48000) {
  const ctx = new OfflineAudioContext(2, Math.ceil(secs * rate), rate), s = new Sound(ctx); if (wind) s.wind(0); for (const e of events) if (e.t >= 0 && e.t < secs) s.step({...e, quiet: e.mass > 2000 ? 1 : crowd(events, e.t)}, e.t)
  const b = await ctx.startRendering(), l = b.getChannelData(0), r = b.getChannelData(1), out = new Int16Array(l.length * 2); for (let i = 0; i < l.length; i++) { out[i * 2] = clamp(l[i], -1, 1) * 32767; out[i * 2 + 1] = clamp(r[i], -1, 1) * 32767 }
  return out
}
