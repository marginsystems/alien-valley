// Drives many animals over rough ground and measures what makes motion look wrong.
// node tools/measure.mjs [first seed] [how many] [only this form]
import {Vector3} from 'three'
import {grow, formNames} from '../src/animal/genome.js'
import {Walker} from '../src/animal/walker.js'
import {rough} from '../test/animal/rough.js'
import {readFileSync} from 'node:fs'
import {openGround} from '../src/world/ground.js'
import {clear} from '../src/animal/pilot.js'
// GROUND=valley walks on the real ground, round its boulders, in place of the made one.
const [first = 1, count = 4, only] = process.argv.slice(2), real = process.env.GROUND === 'valley'
const file = real && readFileSync('public/world/top.bin'), valley = real && openGround({top: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), info: JSON.parse(readFileSync('public/world/top.json', 'utf8'))})
const row = [], bad = []
for (const form of only ? [only] : formNames) for (let i = 0; i < +count; i++) {
  const seed = +first + i, plan = grow(seed, {form}), ground = valley || rough(Math.min(1, plan.height * .9 + .15)), w = new Walker(plan, ground, real ? valley.starts[seed % valley.starts.length] : {x: seed * 31, z: 7}), H = plan.height
  const m = {slide: 0, give: 0, sunk: 0, float: 0, knee: 0, snap: 0, belly: 9, cross: 0, back: 0, early: 0, steps: 0, bounce: 0}
  const dt = 1 / 60, was = w.legs.map(() => null), T = w.T, angle = new Vector3(), v1 = new Vector3(), v2 = new Vector3()
  // stand, walk, turn, trot, run, curve at speed, stop, turn on the spot
  const acts = [[1, 0, 0], [5, plan.walk, 0], [3, plan.walk, .9], [4, plan.trot, 0], [5, plan.top, 0], [3, plan.top * .8, -.8], [3, 0, 0], [3, 0, 1]]
  let lo = 1e9, hi = -1e9
  for (const [span, speed, turn] of acts) { w.want.speed = speed; w.want.turn = turn
    for (let t = 0; t < span * Math.sqrt(T / .32); t += dt) {
      if (real) w.want.turn = clear(w, ground, turn)
      w.update(dt); m.steps += w.events.length; w.events.length = 0
      w.legs.forEach((l, k) => {
        const under = ground.height(l.foot.x, l.foot.z), o = was[k]
        for (const p of [l.hip, l.knee, l.ankle, l.ball, l.tip]) if (!Number.isFinite(p.x + p.y + p.z)) throw Error(`${form} ${seed}: not a number`)
        m.sunk = Math.max(m.sunk, (under - l.foot.y) / H); if (l.stands) m.float = Math.max(m.float, (l.foot.y - under) / H)
        m.give = Math.max(m.give, Math.abs(l.give) / H)
        const bend = v1.subVectors(l.hip, l.knee).angleTo(v2.subVectors(l.ankle, l.knee))
        // Between two frames: a joint that turns faster than about 1.3 turns per natural second snaps.
        if (o) { if (o.stands && l.stands && o.since < l.since) m.slide = Math.max(m.slide, o.foot.distanceTo(l.foot) / H)
          const swing = v1.subVectors(l.knee, l.hip).normalize().angleTo(o.thigh), shin = v2.subVectors(l.ankle, l.knee).normalize().angleTo(o.shin), fall = v2.subVectors(l.ball, l.ankle).normalize().angleTo(o.meta)
          const rate = Math.max(swing, shin, fall) / dt * T; if (rate > m.snap) { m.snap = rate; m.at = `${speed.toFixed(1)}/${turn} ${l.pair}${l.side} u${l.u.toFixed(2)} ${[swing, shin, fall].map(a => (a / dt * T).toFixed(1))}` } }
        was[k] = {stands: l.stands, since: l.since, foot: l.foot.clone(), thigh: v1.subVectors(l.knee, l.hip).normalize().clone(), shin: v2.subVectors(l.ankle, l.knee).normalize().clone(), meta: angle.subVectors(l.ball, l.ankle).normalize().clone()}
        // Knees below the back.
        if (plan.stance === 'upright') m.knee = Math.max(m.knee, (l.knee.y - l.g.p.y - plan.depth * .15) / H)
      })
      for (let a = 0; a < w.legs.length; a++) for (let b = a + 2; b < w.legs.length; b++) if (w.legs[a].side === w.legs[b].side) m.cross = Math.max(m.cross, 1 - w.legs[a].foot.distanceTo(w.legs[b].foot) / (H * .12))
      for (const s of w.spine) { const free = (s.p.y - plan.depth * .6 - ground.height(s.p.x, s.p.z)) / H; if (free < m.belly) { m.belly = free; m.low = `${s.p.x.toFixed(1)},${s.p.z.toFixed(1)} stone ${real ? ground.stone(s.p.x, s.p.z).toFixed(2) : 0}` } }
      if (speed === plan.top && !turn) for (const g of w.girdles) { lo = Math.min(lo, g.y - g.base); hi = Math.max(hi, g.y - g.base) }
    }
  }
  m.bounce = (hi - lo) / H
  const f = (v, n = 1) => (v * 100).toFixed(n).padStart(5)
  row.push(`${form.padEnd(8)} ${String(seed).padStart(3)} H ${H.toFixed(2)} | slide ${f(m.slide, 2)} give ${f(m.give)} sunk ${f(m.sunk)} float ${f(m.float)} knee ${f(m.knee)} belly ${f(m.belly)} (${m.low}) cross ${f(m.cross, 0)} bounce ${f(m.bounce)} | snap ${m.snap.toFixed(1).padStart(5)} at ${m.at}`)
  for (const [k, max] of [['slide', .001], ['give', .12], ['sunk', .03], ['float', .02], ['snap', 9]]) if (m[k] > max) bad.push(`${form} ${seed} ${k} ${m[k].toFixed(3)}`)
}
console.log(row.join('\n')); console.log(bad.length ? 'OUT OF RANGE\n' + bad.join('\n') : 'all in range')
