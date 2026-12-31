// Drives the crawler over the real ground, over made ones, badly and for long.
import test from 'node:test'
import assert from 'node:assert/strict'
import {Drive, S, STEP} from '../../src/ride/drive.js'
import {K, REST, TYRE, UNITS, WHEEL} from '../../src/ride/plan.js'
import {dice, flat, slope, valley} from '../pod/ground.js'

const deg = r => r * 57.2958, go = (d, s, want, dt = 1 / 60, each) => { for (let t = 0; t < s; t += dt) { d.update(dt, typeof want === 'function' ? want(t) : want); each?.(d, t) } return d }
const sane = d => { const s = d.now; for (const v of s) assert.ok(Number.isFinite(v)); assert.ok(Math.abs(s[S.pitch]) <= .641 && Math.abs(s[S.roll]) <= .641, `leans ${deg(s[S.pitch]).toFixed(1)} ${deg(s[S.roll]).toFixed(1)}`); for (const u of UNITS) { d.world(u.x * K, 0, u.z * K); const l = (s[S.hub + u.i] - d.wy) / K; assert.ok(l < u.top + .65 && l > u.low - .5, `foot ${u.i} at ${l.toFixed(2)}`) } }
// (.65 over its stop: landing from a jump squeezes a foot that far for a moment. Of 60 bad drives of 100 s, 6 go past .5 on the land of
// the first release and 8 on the one with the places, all below .59.)
// The lowest a tyre is under the ground it stands on (its own squash aside), in metres.
const sunk = d => { let w = 0; for (const u of UNITS) if (u.wheel) w = Math.max(w, d.under[u.i] - d.now[S.hub + u.i]); return w }

test('stands still on flat ground at its own height', () => {
  const d = new Drive(flat, {x: 3, z: -4, heading: 1}); go(d, 4, null); assert.ok(Math.abs(d.now[S.y] - REST) < .05, `${d.now[S.y]} against ${REST}`); assert.ok(Math.hypot(d.now[S.x] - 3, d.now[S.z] + 4) < 1e-6); assert.ok(d.on.every(Boolean)); assert.ok(sunk(d) < .1); sane(d)
})
test('gets away quickly, reaches 45 and 55 km/h, stops within two lengths', () => {
  const wide = {half: 2000, height: () => 0}, d = new Drive(wide), v = () => d.now[S.v]; let t = 0; while (v() < 8 && t < 20) { d.update(1 / 60, {drive: 1}); t += 1 / 60 } assert.ok(t > 2 && t < 3.6, `${t.toFixed(2)} s to 8 m/s`)
  go(d, 12, {drive: 1}); assert.ok(v() > 12.2 && v() < 13); go(d, 8, {drive: 1, boost: true}); assert.ok(v() > 14.8 && v() < 15.4); const z = d.now[S.z]; go(d, 5, {brake: true}); assert.equal(v(), 0); assert.ok(d.now[S.z] - z < 21, `${(d.now[S.z] - z).toFixed(1)} m`); go(d, 6, {drive: -1}); assert.ok(v() < -4.8 && v() > -5.4); sane(d)
})
test('steer left turns left, tightly when slow, gently when fast, and it leans outwards', () => {
  const wide = {half: 2000, height: () => 0}, d = new Drive(wide); go(d, 4, {drive: .3, steer: 1}); const slow = Math.abs(d.now[S.v] / d.turn); assert.ok(d.turn > 0 && d.now[S.yaw] > 0 && d.now[S.x] > 0); assert.ok(slow < 12, `radius ${slow.toFixed(1)}`)
  const f = new Drive(wide); go(f, 8, {drive: 1}); go(f, 3, {drive: 1, steer: 1}); assert.ok(f.turn * f.now[S.v] < 6.5); assert.ok(f.now[S.roll] > .02 && f.now[S.roll] < .12, `rolls ${deg(f.now[S.roll]).toFixed(1)}`); assert.ok(Math.abs(f.side) < 2.5); sane(f)
})
test('squats when it goes and dives when it stops', () => {
  const d = new Drive({half: 2000, height: () => 0}); let least = 0, most = 0; go(d, 2, {drive: 1}, 1 / 60, () => least = Math.min(least, d.now[S.pitch])); go(d, 3, {drive: 1}); go(d, 1.5, {brake: true}, 1 / 60, () => most = Math.max(most, d.now[S.pitch])); assert.ok(deg(least) < -.6 && deg(least) > -5, deg(least)); assert.ok(deg(most) > 1.2 && deg(most) < 8, deg(most))
})
test('holds on a slope, climbs one of 25 degrees more slowly, gives up on one of 45', () => {
  const hill = g => ({half: 3000, height: (x, z) => g * z}); const p = new Drive(hill(.45), {heading: 0}); go(p, 5, null); assert.ok(Math.abs(p.now[S.z]) < .01); assert.ok(Math.abs(deg(p.now[S.pitch]) + 24.2) < 6, deg(p.now[S.pitch])); sane(p)
  const c = new Drive(hill(.466)); go(c, 14, {drive: 1}); assert.ok(c.now[S.v] > 3 && c.now[S.v] < 10, `climbs at ${c.now[S.v].toFixed(1)}`); const s = new Drive(hill(1)); go(s, 8, {drive: 1}); assert.ok(s.now[S.v] < 1.5, `climbs a wall at ${s.now[S.v]}`); sane(s)
  const side = new Drive({half: 3000, height: x => .4 * x}); go(side, 6, {drive: 1}); assert.ok(Math.abs(side.now[S.x]) < 3); assert.ok(deg(side.now[S.roll]) > 12 && deg(side.now[S.roll]) < 30); sane(side)
})
const boulder = (x0, z0, r, h) => ({half: 2000, height: (x, z) => { const d = Math.hypot(x - x0, z - z0) / r; return d < 1 ? h * Math.sqrt(1 - d * d) : 0 }})
test('a stone of 40 cm under one wheel is climbed: that wheel goes up, the hull hardly', () => {
  const g = boulder(WHEEL.x * K, 14, .8, .4), d = new Drive(g); let high = 0, tilt = 0, far = 0; go(d, 7, {drive: .4}, 1 / 60, () => { high = Math.max(high, d.now[S.hub] - (TYRE * K)); tilt = Math.max(tilt, Math.abs(d.now[S.roll])); far = Math.max(far, d.now[S.y] - REST) }); assert.ok(high > .28, `hub rose ${high.toFixed(2)}`); assert.ok(tilt < .2 && far < .33, `${deg(tilt)} ${far}`); assert.ok(d.now[S.z] > 18); sane(d)
})
test('a rock of two metres stops it, and it gets away backwards', () => {
  const g = boulder(0, 16, 2.4, 2.2), d = new Drive(g); let most = 0; go(d, 8, {drive: 1, boost: true}, 1 / 60, () => { const s = d.now, a = s[S.x] + Math.sin(s[S.yaw]) * 4.6, b = s[S.z] + Math.cos(s[S.yaw]) * 4.6; most = Math.max(most, g.height(a, b)); sane(d) }); assert.ok(most < 1.2, `nose in the rock by ${most}`); const z = d.now[S.z]; go(d, 4, {drive: -1}); assert.ok(d.now[S.z] < z - 6 || Math.hypot(d.now[S.x], d.now[S.z] - z) > 6)
})
test('drops off an edge without flying apart', () => {
  const d = new Drive({half: 2000, height: (x, z) => z > 20 ? -2.2 : 0}); let low = 9; go(d, 9, {drive: 1, boost: true}, 1 / 60, () => { sane(d); low = Math.min(low, d.now[S.y] - d.ground.height(d.now[S.x], d.now[S.z])) }); assert.ok(d.now[S.z] > 40); assert.ok(low > REST - 2.6); go(d, 3, null); assert.ok(Math.abs(d.now[S.y] + 2.2 - REST) < .05)
})
test('any step size gives nearly the same drive', () => {
  const g = {half: 2000, height: (x, z) => .5 * Math.sin(x * .21) * Math.cos(z * .17)}, at = {x: 0, z: 0}, run = dt => { const d = new Drive(g, at); go(d, 6, t => ({drive: .7, steer: Math.sin(t) * .5}), dt); return d.now }; const a = run(1 / 144), b = run(1 / 30), c = run(.05); for (const o of [b, c]) assert.ok(Math.hypot(a[S.x] - o[S.x], a[S.z] - o[S.z]) < 1.2)
})
test('spikes, pauses and nonsense do no harm', () => {
  const g = valley(), d = new Drive(g, g.starts[1]), r = dice(5); for (let i = 0; i < 900; i++) { d.update([.004, .016, .05, .4, 30, 0, -1, NaN][Math.floor(r() * 8)], r() < .1 ? null : {drive: r() * 6 - 3, steer: r() < .05 ? NaN : r() * 4 - 2, brake: r() < .2, boost: r() < .5}); sane(d) }
})
// What somebody does who stands against a rock: back, back with the wheels turned, forward with them turned. One of it must help.
const free = d => { const x = d.now[S.x], z = d.now[S.z]; let tries = 0; for (const want of [{drive: -1}, {drive: -1, steer: 1}, {drive: 1, steer: 1}, {drive: -1, steer: -1}, {drive: 1, steer: -1}, {drive: 1}]) { tries++; go(d, 4, want); if (Math.hypot(d.now[S.x] - x, d.now[S.z] - z) > 3) return tries } assert.fail(`stuck for good at ${x.toFixed(2)} ${z.toFixed(2)} heading ${d.now[S.yaw].toFixed(2)}`) }
test('an hour of bad driving in the real valley: never through the ground, never over, never stuck for good', () => {
  const g = valley(), stats = {}
  for (let run = 0; run < 12; run++) {
    const r = dice(run + 1), d = new Drive(g, g.starts[run % g.starts.length]); let want = {drive: 1}, still = 0, stuck = 0, last = [0, 0], lean = 0, deep = 0, way = 0, fast = 0, high = 0, top = 0, jolt = 0, v1 = 0
    for (let i = 0; i < 60 * 100; i++) {
      if (i % 90 === 0) want = {drive: r() < .82 ? .5 + r() * .5 : -1, steer: r() * 2 - 1, boost: r() < .3, brake: r() < .05}
      const x = d.now[S.x], z = d.now[S.z]; d.update(1 / 60, want); sane(d); way += Math.hypot(d.now[S.x] - x, d.now[S.z] - z); fast = Math.max(fast, Math.abs(d.now[S.v])); lean = Math.max(lean, Math.abs(d.now[S.roll]), Math.abs(d.now[S.pitch])); deep = Math.max(deep, sunk(d))
      const h = d.now[S.y] - g.height(d.now[S.x], d.now[S.z]); high = Math.max(high, h); assert.ok(h > .4 && h < 7, `hull ${h.toFixed(2)} over the ground`); for (const u of UNITS) if (u.wheel && d.on[u.i]) top = Math.max(top, d.under[u.i] - TYRE * K - g.base(d.px[u.i], d.pz[u.i])); jolt = Math.max(jolt, Math.abs(d.now[S.v] - v1)); v1 = d.now[S.v]
      if (i % 600 === 599) { if (Math.hypot(d.now[S.x] - last[0], d.now[S.z] - last[1]) < 1) { stuck++; free(d) } last = [d.now[S.x], d.now[S.z]] }
    }
    assert.ok(deep < .1, `tyre ${deep.toFixed(2)} in the ground`); stats[run] = `${way.toFixed(0)} m, fastest ${fast.toFixed(1)}, leaned ${deg(lean).toFixed(0)}, stuck ${stuck}, hull up to ${high.toFixed(1)}, tyre ${top.toFixed(2)} up a rock, jolt ${jolt.toFixed(2)}`
  }
  console.log(stats); assert.ok(Object.values(stats).every(s => parseInt(s) > 160), 'hardly moves')
})
// Somebody who looks where they go: of seven ways ahead the one with the lowest steps in it, and not towards the end of the world.
test('a driver with open eyes is quick', () => {
  const g = valley(), out = []; for (const [i, at] of g.starts.entries()) {
    const d = new Drive(g, at); let steer = 0, way = 0, n = 0, back = 0, slow = 0, jolts = 0, v1 = 0; go(d, 60, () => ({drive: back > 0 ? -1 : 1, steer: back > 0 ? -steer : steer}), 1 / 60, (d, t) => {
      const v = d.now[S.v]; way += Math.abs(v) / 60; if (Math.abs(v - v1) > .5) jolts++; v1 = v; back -= 1 / 60; slow = Math.abs(v) < .7 ? slow + 1 / 60 : 0; if (slow > .8 && back < -1) { back = 2; slow = 0 } if (n++ % 12) return
      let best = 1e9; for (let k = -3; k <= 3; k++) { const st = k / 3, bend = st * .11; let cost = Math.abs(st) * .15 + Math.abs(st - steer) * .1, yaw = d.now[S.yaw], x = d.now[S.x], z = d.now[S.z], last = g.height(x, z); for (let q = 0; q < 26; q++) { yaw += bend * (q < 14 ? 1 : 0); x += Math.sin(yaw); z += Math.cos(yaw); const h = g.height(x, z); for (const side of [-2.4, 0, 2.4]) { const px = x + Math.cos(yaw) * side, pz = z - Math.sin(yaw) * side, stone = g.stone(px, pz); cost += Math.max(0, stone - .25) * 3 / (1 + q * .08) } cost += Math.max(0, Math.abs(h - last) - .3) * 2 / (1 + q * .08); last = h; const e = Math.max(Math.abs(x), Math.abs(z)) - (g.half - 6); if (e > 0) cost += e * .5 } if (cost < best) { best = cost; steer = st } }
    }); out.push(way / 60); console.log(`start ${i}: ${(way / 60).toFixed(1)} m/s, ${jolts} jolts`)
  } assert.ok(out.reduce((a, b) => a + b) / out.length > 5)
})
test('put down on flat ground it knows nothing of the slope before', () => { const g = valley(), d = new Drive(g, g.starts[0]); d.slopeLong = d.slopeSide = .4; d.place(0, 0, 0); assert.equal(d.slopeLong, 0); assert.equal(d.slopeSide, 0) })
test('sleeps when it is parked, and wakes', () => { const g = valley(), d = new Drive(g, g.starts[0]); go(d, 4, null); assert.ok(d.quiet > 1); const s = Float64Array.from(d.now), t = d.time; go(d, 5, null); assert.deepEqual(d.now, s); assert.ok(d.time > t + 4.9); go(d, 2, {drive: 1}); assert.ok(d.now[S.v] > 3) })
test('costs little', () => { const g = valley(), d = new Drive(g, g.starts[0]); go(d, 3, {drive: 1}); const a = performance.now(); go(d, 20, t => ({drive: 1, steer: Math.sin(t)})); const ms = (performance.now() - a) / 1200; console.log(`${ms.toFixed(3)} ms a frame at 60`); assert.ok(ms < 1) })
