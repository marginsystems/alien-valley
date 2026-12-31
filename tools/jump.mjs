// The frames round the fastest joint of one animal in the valley: node tools/jump.mjs 2 hexer
import {readFileSync} from 'node:fs'
import {Vector3} from 'three'
import {grow} from '../src/animal/genome.js'
import {Walker} from '../src/animal/walker.js'
import {clear} from '../src/animal/pilot.js'
import {openGround} from '../src/world/ground.js'
const [seed, form] = process.argv.slice(2), file = readFileSync('public/world/top.bin'), valley = openGround({top: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength), info: JSON.parse(readFileSync('public/world/top.json', 'utf8'))})
const plan = grow(+seed, {form}), w = new Walker(plan, valley, valley.starts[seed % valley.starts.length]), T = w.T, dt = 1 / 60, H = plan.height, log = [], was = w.legs.map(() => null); let worst = 0, at = 0, n = 0
const acts = [[1, 0, 0], [5, plan.walk, 0], [3, plan.walk, .9], [4, plan.trot, 0], [5, plan.top, 0], [3, plan.top * .8, -.8], [3, 0, 0], [3, 0, 1]], a = new Vector3()
for (const [span, speed, turn] of acts) { w.want.speed = speed; for (let t = 0; t < span * Math.sqrt(T / .32); t += dt) { w.want.turn = clear(w, valley, turn); w.update(dt); w.events.length = 0
  const row = w.legs.map((l, k) => { const th = a.subVectors(l.knee, l.hip).normalize().clone(), r = was[k] ? th.angleTo(was[k]) / dt * T : 0; was[k] = th; if (r > worst) { worst = r; at = n; log.leg = k } return {r, u: l.u, stands: l.stands, foot: l.foot.clone(), hip: l.hip.clone(), ground: valley.height(l.foot.x, l.foot.z), give: l.give, reach: l.reach, to: l.to.clone()} })
  log.push({t, speed, turn, y: w.girdles.map(g => g.y), more: w.girdles.map(g => [g.y, g.base, g.roll, g.sway, g.turn, g.hl, g.hr, g.vy].map(v => +v.toFixed(2)).join(' ')), v: w.v, row}); n++ } }
console.log('worst', worst.toFixed(1), 'frame', at, 'leg', log.leg, 'H', H.toFixed(2)); const k = log.leg, f = v => v.toFixed(3)
for (let i = Math.max(0, at - 12); i < Math.min(n, at + 4); i++) { const {row, v} = log[i], l = row[k]; console.log(i, 'rate', l.r.toFixed(1), 'u', l.u.toFixed(2), l.stands ? 'stands' : 'flies', 'foot', f(l.foot.x), f(l.foot.y), f(l.foot.z), 'ground', f(l.ground), 'to', f(l.to.x), f(l.to.y), f(l.to.z), 'hip', f(l.hip.x), f(l.hip.y), f(l.hip.z), 'give', f(l.give), 'far', f(l.foot.distanceTo(l.hip) / l.reach), '|', log[i].more[k >> 1]) }
