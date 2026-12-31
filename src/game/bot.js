// Plays the game the way a careful visitor would. Tests and the film use it; it only presses what a person can press.
import {reachOf} from './scan.js'
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
export class Bot {
  constructor(game, {calm = 1} = {}) { this.g = game; this.calm = calm; this.want = {x: 0, z: 0, run: false, crouch: false, jump: false, scan: false, turnX: 0, turnY: 0, hits: []}; this.stuck = 0; this.side = 1; this.vx = this.vy = 0; this.at = {x: 0, z: 0}; this.log = [] }
  // Turns the head like a hand on a mouse: quick at first, then settling.
  face(yaw, pitch, dt, k = 7) { const p = this.g.player, ex = wrap(yaw - p.yaw), ey = pitch - p.pitch; this.vx += (k * k * ex - 2 * k * this.vx) * dt; this.vy += (k * k * ey - 2 * k * this.vy) * dt; this.want.turnX = -this.vx * dt; this.want.turnY = -this.vy * dt; return Math.abs(ex) + Math.abs(ey) }
  walk(x, z, dt, {run = false, crouch = false, look = null, near = .4} = {}) {
    const w = this.want, p = this.g.player, {home} = this.g
    { // The pod is in the way: round it on the nearer side.
      const ax = p.pos.x - home.x, az = p.pos.z - home.z, bx = x - home.x, bz = z - home.z, ux = bx - ax, uz = bz - az, l = ux * ux + uz * uz, t = l ? Math.min(1, Math.max(0, -(ax * ux + az * uz) / l)) : 0, cx = ax + ux * t, cz = az + uz * t
      if (Math.hypot(ax, az) > 3 && Math.hypot(bx, bz) > 3 && t > 0 && t < 1 && Math.hypot(cx, cz) < 3.7) { const k = l ? 5.2 / Math.sqrt(l) : 0, side = cx * uz - cz * ux > 0 ? 1 : -1; x = home.x + uz * k * side; z = home.z - ux * k * side; near = Math.min(near, .2) }
    }
    const dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz), way = Math.atan2(dx, dz) + (this.stuck > .5 ? this.side * 1.1 : 0); w.run = run; w.crouch = crouch
    if (look) this.face(look.yaw, look.pitch, dt); else this.face(way, -.06, dt, 4.5)
    if (d < near) { w.x = w.z = 0; return true }
    const off = wrap(way - p.yaw); w.z = Math.cos(off); w.x = -Math.sin(off); if (Math.abs(off) > 1.2) w.z = w.x = 0
    if (p.speed < .5 && Math.abs(off) < 1) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt * .6); if (this.stuck > 3) { this.side = -this.side; this.stuck = .6; w.jump = true } else w.jump = false
    return false
  }
  update(dt) {
    const g = this.g, w = this.want, p = g.player, {x, z, heading} = g.home, s = Math.sin(heading), c = Math.cos(heading), door = {x: x + s * 4.4, z: z + c * 4.4}, room = {x: x - s * .75, z: z - c * .75}, stand = g.pod.stand, inside = g.inside > .5, out = (p.pos.x - x) * s + (p.pos.z - z) * c
    w.hits = []; w.scan = false; w.x = w.z = 0; w.crouch = w.run = w.jump = false; w.turnX = w.turnY = 0
    if (g.state !== 'play') return w
    const {storm} = g, bring = g.found.size - g.stored.size, danger = storm.phase === 'coming' && storm.eta < 14 + Math.hypot(p.pos.x - x, p.pos.z - z) / 4 || storm.phase === 'here' || storm.phase === 'passing' && storm.at(p.pos.x, p.pos.z) > .25, home = danger || g.found.size === 8 && bring
    if (home) {
      if (inside) { if (out < .4 && !g.shut && !this.pressed) { w.hits.push('KeyE'); this.pressed = 1 } const o = g.passers.find(m => !g.known.has(m.kind)), f = o?.a.focus, seen = f && Math.abs(wrap(Math.atan2(f.x - p.eye.x, f.z - p.eye.z) - stand.heading)) < .75
        this.walk(room.x, room.z, dt, {look: seen ? {yaw: Math.atan2(f.x - p.eye.x, f.z - p.eye.z), pitch: Math.atan2(f.y - p.eye.y, Math.hypot(f.x - p.eye.x, f.z - p.eye.z))} : {yaw: stand.heading, pitch: -.02}, near: .25}); w.scan = !!seen }
      else if (g.shut) { if (this.walk(door.x, door.z, dt, {run: true, near: .8}) && !this.pressed) { w.hits.push('KeyE'); this.pressed = 1 } }
      else if (out > 4.9 || out < 1 || !this.lined) { this.lined = this.walk(door.x, door.z, dt, {run: true, near: .7}) } else this.walk(room.x, room.z, dt, {near: .3})
      if (this.pressed) { this.pressed += dt; if (this.pressed > 4) this.pressed = 0 } return w
    }
    this.lined = false
    if (inside) { if (g.shut) { if (!this.pressed) { w.hits.push('KeyE'); this.pressed = 1 } this.pressed += dt; if (this.pressed > 4) this.pressed = 0; this.face(heading, 0, dt, 3) } else { this.pressed = 0; if (g.pod.open > .95) this.walk(door.x, door.z, dt); else this.face(heading, 0, dt, 3) } return w }
    this.pressed = 0
    // Something in the sand close by comes first, but nobody searches for it longer than a quarter of a minute.
    const thing = storm.phase === 'calm' && g.finds?.list.filter(o => o.state === 'lying' && !this.passed?.has(o)).map(o => [Math.hypot(o.at.x - p.pos.x, o.at.z - p.pos.z), o]).filter(o => o[0] < 13).sort((m, n) => m[0] - n[0])[0]?.[1]
    if (thing) {
      if (this.thing !== thing) { this.thing = thing; this.spent = 0 } if ((this.spent += dt) > 15) (this.passed ??= new Set()).add(thing)
      const q = thing.middle, dx = q.x - p.eye.x, dz = q.z - p.eye.z, d = Math.hypot(dx, dz); this.walk(thing.at.x, thing.at.z, dt, {look: d < 4 ? {yaw: Math.atan2(dx, dz), pitch: Math.atan2(q.y - p.eye.y, d)} : null, near: 1}); if (g.finds.near === thing) w.hits.push('KeyE'); return w
    }
    // The nearest animal nobody has looked at yet.
    let goal = null, best = 1e9; for (const m of g.minds) { if (g.known.has(m.kind) || m.kind.veiled) continue; const d = Math.hypot(m.w.x - p.pos.x, m.w.z - p.pos.z) + (m === this.goal ? -8 : 0) + (Math.max(Math.abs(m.w.x), Math.abs(m.w.z)) > g.solid.half - 4 ? 30 : 0); if (d < best) { best = d; goal = m } }
    this.goal = goal; if (!goal) { this.walk(door.x, door.z, dt, {near: 2}); return w }
    const a = goal.a, dx = a.focus.x - p.eye.x, dz = a.focus.z - p.eye.z, d = Math.hypot(dx, dz) - a.size * .4, look = {yaw: Math.atan2(dx, dz), pitch: Math.atan2(a.focus.y - p.eye.y, Math.hypot(dx, dz))}, shy = goal.kind.slow, reach = reachOf(a), stop = goal.kind.form === 'giant' ? 17 : Math.min(reach * .8, Math.max(goal.kind.calm + 2.5, 4.5, shy * (goal.kind.bold ? 1 : .55)))
    if (d < 32) { const err = this.face(look.yaw, look.pitch, dt, 5); w.scan = d < reach && err < .5 }
    if (d > stop) { const f = w.turnX, h = w.turnY, scan = w.scan; this.walk(a.focus.x, a.focus.z, dt, {crouch: shy > 12 && d < shy * 1.5, run: d > Math.max(34, goal.kind.fast * 1.6), look: d < 32 ? look : null}); if (d < 32) { w.turnX = f; w.turnY = h } w.scan = scan } else { w.crouch = shy > 12; if (goal.do === 'charge' || goal.do === 'warn') w.z = -1 }
    return w
  }
}
