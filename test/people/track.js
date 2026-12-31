// Plays an explorer through a list of wishes and measures what the person that others see does: where the boots are, how
// they slide, how far the body is from the player, how suddenly a joint turns, and what a frame costs.
import {existsSync, readFileSync} from 'node:fs'
import {Quaternion as Q, Vector3 as V} from 'three'
import {Player} from '../../src/game/player.js'
import {Motion} from '../../src/people/motion.js'
import {plain} from '../../src/people/plain.js'
import {J, JOINTS, REST} from '../../src/people/body.js'
import {SOLE} from '../../src/people/plan.js'
import {stand} from '../../src/people/stand.js'
import {PATHS} from '../../tools/people/paths.js'

export {plain, PATHS}
export async function engines() {
  const list = [plain], url = new URL('../../private/people/index.js', import.meta.url)
  if (existsSync(url)) { const m = await import(url), b = readFileSync(m.file()); list.push(await m.open(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), stand)) }
  return list
}
const toss = seed => () => { seed = seed + 0x6d2b79f5 >>> 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
// The player's own way, frame by frame, as the network layer hands it over.
export function record(ground, path, {x = 0, z = 0, heading = 0, fps = 60, jitter = 0, seed = 3} = {}) {
  const p = new Player(ground, {x, z, heading}), out = [], dice = toss(seed); let y = p.pos.y
  for (const [secs, want, {turn = 0, pitch, scan = false} = {}] of path) for (let t = 0; t < secs; t += 1 / fps) {
    const dt = 1 / fps * (jitter ? .4 + 1.2 * dice() : 1); p.yaw += turn * dt; if (pitch !== undefined) p.pitch += (pitch - p.pitch) * (1 - Math.exp(-dt * 6)); p.update(dt, {x: 0, z: 0, ...want}); y = p.air ? p.pos.y : y + (p.pos.y - y) * (1 - Math.exp(-dt * 22)); const r = () => jitter * (dice() - .5) * 2
    out.push({dt, x: p.pos.x + r(), y: y + r(), z: p.pos.z + r(), yaw: p.yaw, pitch: p.pitch, vx: p.vel.x + r() * 8, vz: p.vel.z + r() * 8, crouch: p.crouch, air: p.air, scan, seat: null})
  }
  return out
}
const v = new V(), REACH = [['l', 1], ['r', -1]].map(([s, k]) => ({foot: J['foot_' + s], ball: J['ball_' + s], sole: SOLE.map(([x, y, z, toe]) => ({a: new V(k * x, y - REST[J.foot_l].y, z), b: new V(k * x, y, z).add(REST[J['foot_' + s]]).setY(y).sub(REST[J['ball_' + s]]), toe}))}))
export const soles = (body, P) => REACH.map(f => f.sole.map(s => { const a = s.a.clone().applyQuaternion(body.q[f.foot]).add(P[f.foot]); return s.toe ? a.lerp(v.copy(s.b).applyQuaternion(body.q[f.ball]).add(P[f.ball]), s.toe) : a }))
export function play(engine, ground, frames, each) {
  const m = new Motion(engine, ground), last = {}, r = {slide: 0, slides: [], off: 0, offs: 0, sink: 0, float: 0, floats: [], turn: 0, jerk: 0, joint: '', ms: 0, steps: 0, eye: 0, frames: frames.length}, held = [null, null], t = {}
  let time = 0
  frames.forEach((f, n) => {
    const a = performance.now(), body = m.update(f.dt, f); r.ms += performance.now() - a; time += f.dt; r.steps += m.steps.filter(s => s.kind === 'step').length; const P = m.spots, S = soles(body, P)
    if (body.q.some(q => !Number.isFinite(q.x + q.y + q.z + q.w)) || !Number.isFinite(body.p.x + body.p.y + body.p.z)) throw Error(`${engine.name}: not a number at ${time.toFixed(2)} s`)
    // The spot of a boot that is on the ground must stay where it is.
    S.forEach((points, i) => {
      const gaps = points.map(p => p.y - (m.stride.flat ?? ground.height(p.x, p.z))), low = Math.min(...gaps), on = !f.air && low < .004; if (!f.air && n > 5) { r.sink = Math.max(r.sink, -low); if (Math.hypot(f.vx, f.vz) < .2 && time > .4) r.floats.push(Math.max(0, low)) }
      const h = held[i]; if (on && h) { let move = 1e9; points.forEach((p, k) => { if (gaps[k] < low + .012 && h.gaps[k] < h.low + .012) move = Math.min(move, Math.hypot(p.x - h.points[k].x, p.z - h.points[k].z)) }); if (move < 1e8) { h.sum += move; h.time += f.dt } }
      if (on) held[i] = {points: points.map(p => p.clone()), gaps, low, sum: h?.sum ?? 0, time: h?.time ?? 0}; else if (h) { if (h.time > .1) r.slides.push(h.sum); held[i] = null }
    })
    const mid = v.addVectors(P[J.upperarm_l], P[J.upperarm_r]).multiplyScalar(.25).addScaledVector(body.p, .5), off = Math.hypot(mid.x - f.x, mid.z - f.z); if (!f.seat) { r.off = Math.max(r.off, off); r.offs += off / frames.length }
    if (last.q && f.dt > .004) body.q.forEach((q, i) => { const w = 2 * Math.acos(Math.min(1, Math.abs(q.dot(last.q[i])))) / f.dt, d = Math.abs(w - (last.w?.[i] ?? w)) * f.dt * 60 / 60; if (n > 3 && w > r.turn) { r.turn = w; r.at = JOINTS[i] + ' ' + time.toFixed(2) } if (n > 4 && d > r.jerk) { r.jerk = d; r.joint = JOINTS[i] + ' ' + time.toFixed(2) } (t.w ??= [])[i] = w })
    last.w = t.w?.slice(); last.q = body.q.map(q => q.clone()); each?.(f, body, P, m, S, n)
  })
  for (const h of held) if (h && h.time > .1) r.slides.push(h.sum)
  r.slides.sort((a, b) => a - b); r.slide = r.slides.at(-1) ?? 0; r.middle = r.slides[r.slides.length >> 1] ?? 0; r.float = r.floats.length ? Math.max(...r.floats) : 0; r.ms /= frames.length; return r
}
