// How a see-through animal is noticed by ear: next to nothing. A thin breath, a little to one side, and under it a tone one feels more than
// hears. Loudest when it stands close behind you, so that you turn round; silent as soon as it is in front of you.
import {clamp, smooth} from '../animal/random.js'

// 0..1 for an animal `d` metres away, `ahead` 1 in front of the ear and -1 behind it.
export const presence = (d, ahead) => smooth(22, 5, d) * (.12 + .88 * smooth(.35, -.55, ahead))

function breath(ctx) {
  const n = Math.floor(ctx.sampleRate * 5), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let s = 7013, a = 0, c = 0
  for (let i = 0; i < n; i++) { s = (s * 48271) % 2147483647; const w = s / 1073741823.5 - 1; a = .985 * a + w * .12; c = .8 * c + w * .3; d[i] = a * .7 + c * .22 }
  const m = Math.floor(n * .06); for (let i = 0; i < m; i++) { const k = i / m; d[i] = d[i] * Math.sqrt(k) + d[n - m + i] * Math.sqrt(1 - k) } // the end runs into the beginning
  return {b, end: (n - m) / ctx.sampleRate}
}

export function createPresence(ctx, out) {
  const master = ctx.createGain(), pan = ctx.createStereoPanner(), {b, end} = breath(ctx), sources = []; master.gain.value = 0; pan.connect(master); master.connect(out)
  const source = ctx.createBufferSource(), high = ctx.createBiquadFilter(), low = ctx.createBiquadFilter(), g = ctx.createGain(), h = ctx.createGain(); source.buffer = b; source.loop = true; source.loopEnd = end
  high.type = 'bandpass'; high.frequency.value = 1150; high.Q.value = 1.6; low.type = 'bandpass'; low.frequency.value = 310; low.Q.value = 2.2; g.gain.value = 0; h.gain.value = 0
  source.connect(high); high.connect(g); g.connect(pan); source.connect(low); low.connect(h); h.connect(pan); source.start(); sources.push(source)
  // Two low tones a hair apart: they swell against each other.
  const tone = ctx.createGain(); tone.gain.value = 0; tone.connect(pan); for (const hz of [58, 58.7, 87.3]) { const o = ctx.createOscillator(), k = ctx.createGain(); o.frequency.value = hz; k.gain.value = hz > 80 ? .18 : .5; o.connect(k); k.connect(tone); o.start(); sources.push(o) }
  let quiet = true, time = 0
  const to = (p, v, soon = .25) => p.setTargetAtTime(v, ctx.currentTime, soon)
  return {
    out: master, level: 0,
    update(dt, animals, camera) {
      time += dt; const e = camera.matrixWorld.elements; let much = 0, side = 0, who = null
      for (const a of animals) {
        if (!a.veiled) continue; const dx = a.focus.x - e[12], dy = a.focus.y - e[13], dz = a.focus.z - e[14], d = Math.hypot(dx, dy, dz) || 1, k = presence(d, -(dx * e[8] + dy * e[9] + dz * e[10]) / d)
        if (k > much) { much = k; side = (dx * e[0] + dy * e[1] + dz * e[2]) / d; who = a }
      }
      this.level = much; if (!much && quiet) return
      // It breathes with the animal, slowly.
      const air = who ? .5 + .5 * (who.walker.lungs ?? Math.sin(time * 1.7)) : 0; quiet = !much
      to(master.gain, much ? 1 : 0, .5); to(pan.pan, clamp(side * .75, -.75, .75), .15); to(g.gain, much * much * (.010 + .030 * air)); to(h.gain, much * (.012 + .022 * air)); to(high.frequency, 950 + 420 * air); to(tone.gain, much * much * .030, .6)
    },
    dispose() { for (const s of sources) try { s.stop() } catch { /* never started */ } master.disconnect() }
  }
}
