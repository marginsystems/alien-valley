// Scanner sounds: a relay that clicks, ticks that grow quicker with the scan, a plain two-tone for done and warn.
import {hiss} from '../pod/sound.js'
export function createToolSound(ctx, out) {
  const white = hiss(ctx, 1), main = ctx.createGain(); main.gain.value = .5; main.connect(out); let n = 0
  function snap(hz, q, level, fall, late = 0) { const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + late; s.buffer = white; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = q; g.gain.setValueAtTime(level, t); g.gain.exponentialRampToValueAtTime(.0001, t + fall); s.connect(f); f.connect(g); g.connect(main); s.start(t, (++n * .173) % .8); s.stop(t + fall + .02) }
  function tone(hz, level, len, late = 0) { const o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain(), t = ctx.currentTime + late; o.type = 'square'; o.frequency.value = hz; f.type = 'bandpass'; f.frequency.value = hz * 1.6; f.Q.value = 1.4; g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(level, t + .004); g.gain.setValueAtTime(level, t + len - .015); g.gain.exponentialRampToValueAtTime(.0001, t + len); o.connect(f); f.connect(g); g.connect(main); o.start(t); o.stop(t + len + .02) }
  return {
    click() { snap(2600, 2, .5, .018); snap(1100, 3, .35, .03, .011) },
    tick(share = 0) { snap(3400 + 1800 * share, 5, .28 + .12 * share, .012) },
    done() { tone(880, .10, .09); tone(1174, .10, .16, .12); snap(1500, 3, .3, .03, .3) },
    warn() { for (let i = 0; i < 3; i++) tone(620, .13, .13, i * .22) },
    dispose() { main.disconnect() }
  }
}
