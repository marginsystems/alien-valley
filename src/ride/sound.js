// What one hears of the crawler: recordings from Caldera Run (our own), played as loops that follow load and speed, and a deep hum
// made here. Everything goes through one place in the world, muffled for the one who sits inside.
import {S} from './drive.js'
import {seeded} from '../animal/random.js'

const LOOPS = ['idle', 'drive', 'chain', 'rock', 'ram'], ONCE = ['brake', 'latch'], clamp = (v, lo, hi) => v < lo ? lo : v > hi ? hi : v
const read = new WeakMap()                                      // recordings, once for every context
const files = (ctx, at) => { let f = read.get(ctx); if (!f) read.set(ctx, f = Object.fromEntries([...LOOPS, ...ONCE].map(n => [n, fetch(`${at}${n}.wav`).then(r => { if (!r.ok) throw new Error(`${n}.wav ${r.status}`); return r.arrayBuffer() }).then(b => ctx.decodeAudioData(b)).catch(e => { console.warn('crawler sound', e); return null })]))); return f }
// Air under pressure and loose sand: noise from a seed, so that it is the same everywhere.
const hiss = new WeakMap()
function noise(ctx) { let b = hiss.get(ctx); if (!b) { b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate); const d = b.getChannelData(0), r = seeded(4177); let low = 0; for (let i = 0; i < d.length; i++) { low += (r.next() * 2 - 1 - low) * .35; d[i] = low } for (let i = 0; i < 800; i++) { const t = i / 800; d[i] = d[i] * t + d[d.length - 800 + i] * (1 - t) } hiss.set(ctx, b) } return b }

export function createRideSound(ctx, out, {at = './ride/', ride}) {
  const all = ctx.createGain(), far = ctx.createBiquadFilter(), place = ctx.createPanner(), loops = {}, buffers = files(ctx, at); let over = false, hit = 0, brake = 0, near = 1, quiet = 9
  far.type = 'lowpass'; far.frequency.value = 9000; Object.assign(place, {panningModel: 'equalpower', distanceModel: 'inverse', refDistance: 7, rolloffFactor: 1.15, maxDistance: 400}); all.gain.value = 0; all.connect(far); far.connect(place); place.connect(out)
  // A way past the place in the world, for whoever sits inside: there it comes from everywhere.
  const inside = ctx.createGain(), wall = ctx.createBiquadFilter(); wall.type = 'lowpass'; wall.frequency.value = 900; inside.gain.value = 0; all.connect(wall); wall.connect(inside); inside.connect(out); const outside = ctx.createGain(); far.disconnect(); far.connect(outside); outside.connect(place)
  const soft = (p, v, t = .06) => { if (Number.isFinite(v)) p.setTargetAtTime(v, ctx.currentTime, t) }, luck = seeded(91)
  for (const n of LOOPS) buffers[n].then(b => { if (!b || over) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g).connect(all); s.start(0, luck.range(0, b.duration)); loops[n] = {s, g} })
  const hum = ctx.createGain(), low = ctx.createBiquadFilter(), a = ctx.createOscillator(), b = ctx.createOscillator(); a.type = 'sawtooth'; b.type = 'triangle'; a.frequency.value = 42; b.frequency.value = 42.5; low.type = 'lowpass'; low.frequency.value = 185; hum.gain.value = 0; a.connect(low); b.connect(low); low.connect(hum).connect(all); a.start(); b.start()
  const sand = ctx.createBufferSource(), grit = ctx.createBiquadFilter(), gritty = ctx.createGain(); sand.buffer = noise(ctx); sand.loop = true; grit.type = 'bandpass'; grit.frequency.value = 900; grit.Q.value = .5; gritty.gain.value = 0; sand.connect(grit).connect(gritty).connect(all); sand.start()
  const once = (n, loud, rate = 1) => buffers[n].then(b => { if (!b || over) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = loud; s.connect(g).connect(all); s.start() })
  const set = (n, loud, rate) => { const l = loops[n]; if (!l) return; soft(l.g.gain, loud); soft(l.s.playbackRate, rate) }
  return {
    update(dt, d, pos) {
      const f = d.feel, v = Math.abs(d.seen[S.v]), pace = Math.min(1, Math.sqrt(v / 16)), load = f.load, on = d.on.reduce((n, v) => n + v, 0) / 8, sits = ride.inside != null, inn = sits ? 1 : 0; near += (inn - near) * Math.min(1, dt * 5)
      // Parked for a while the motors go quiet: only a tick over is left, then nothing.
      quiet = v > .05 || load > .05 || sits ? 0 : quiet + dt; const run = clamp(1 - (quiet - 4) / 3, 0, 1); soft(all.gain, .75 * run, .2)
      set('idle', .73 - .43 * pace, .87 + .22 * load + .18 * pace); set('drive', .74 * load + .23 * pace, .66 + .38 * pace + .24 * load); set('chain', pace * on * .62, .48 + 1.15 * pace); set('rock', clamp(f.gravel, 0, 1) * (.35 + .5 * pace), .69 + .68 * pace); set('ram', clamp((f.pump - .10) * .9, 0, .55), .75 + .34 * clamp(f.pump, 0, 1))
      soft(hum.gain, .10 + .22 * load + .08 * pace); soft(a.frequency, 38 + 26 * pace + 8 * load, .12); soft(b.frequency, 38.4 + 26.4 * pace + 8 * load, .12); soft(low.frequency, 150 + 170 * pace + 130 * load); soft(gritty.gain, (.05 * pace + .16 * f.slip) * on); soft(grit.frequency, 600 + 900 * pace)
      hit -= dt; if (f.hit > .75 && hit <= 0) { hit = .28; once('latch', clamp(f.hit * .20, .06, .65), luck.range(.55, .8)) } if (f.brake && v > 2.5 && !brake) once('brake', .30, luck.range(.92, 1.05)); brake = f.brake
      const p = place.positionX; if (p) { soft(place.positionX, pos.x, .03); soft(place.positionY, pos.y + 1.6, .03); soft(place.positionZ, pos.z, .03) } else place.setPosition(pos.x, pos.y + 1.6, pos.z)
      soft(outside.gain, 1 - near); soft(inside.gain, near * .6); soft(wall.frequency, 700 + 500 * load)
    },
    // Climbing in or out.
    door() { quiet = 0; once('latch', .5, .9) },
    dispose() { if (over) return; over = true; for (const l of Object.values(loops)) l.s.stop(); a.stop(); b.stop(); sand.stop(); for (const n of [all, far, outside, place, wall, inside]) n.disconnect() }
  }
}
