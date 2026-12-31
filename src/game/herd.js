// How animals live together: they feed, wander, look at who comes, run from what frightens them, and know the storm first.
import {seeded, clamp, lerp} from '../animal/random.js'
import {clear, towards} from '../animal/pilot.js'
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), TAU = Math.PI * 2

export class Herd {
  // `kind`: an entry of valley().species. `at`: where it lives now.
  constructor(kind, ground, at, seed) {
    this.kind = kind; this.ground = ground; this.r = seeded(seed ^ 0x51f1); this.members = []; this.x = at.x; this.z = at.z; this.stay = this.r.range(14, 30); this.k = 0; this.round = at.round ?? null
    if (this.round) this.k = Math.atan2(at.x - at.round.x, at.z - at.round.z) / TAU; else this.nearWay()
    this.way = this.r.chance(.5) ? 1 : -1; this.p = {x: at.x, z: at.z}; ground.free?.(this, 5) // nobody lives inside a rock
  }
  add(creature, young = false) { const m = new (this.kind.mind ?? Mind)(creature, this, this.r.int(1, 1e9), this.members.length, young); this.members.push(m); return m }
  get size() { return this.members[0]?.a.size ?? 2 }
  // These animals were somebody else's until now: the grown ones first, and home is where they stand.
  adopt() {
    const l = this.members; if (!l.length) return; l.sort((a, b) => a.young - b.young || a.id - b.id); l.forEach((m, i) => { m.place = i; m.do = 'look'; m.left = m.r.range(.5, 3); m.anger = m.fear = 0; m.spot.x = m.w.x; m.spot.z = m.w.z })
    const old = l.filter(m => !m.young), n = old.length || 1; if (old.length) { this.x = old.reduce((s, m) => s + m.w.x, 0) / n; this.z = old.reduce((s, m) => s + m.w.z, 0) / n } this.stay = this.r.range(14, 30); this.nearWay()
  }
  // Where the way of this herd leads, k from 0 to 1. Far from the one through the middle it is a round of its own.
  go(k, p) { const o = this.round; if (!o) return this.ground.path(k, p); const a = k * TAU; p.x = o.x + Math.sin(a) * o.r; p.z = o.z + Math.cos(a) * o.r; return p }
  nearWay() { const {ground} = this; this.round = null; if (!ground.path) return; let best = 1e9; const p = {x: 0, z: 0}; for (let i = 0; i < 256; i++) { ground.path(i / 256, p); const d = Math.hypot(p.x - this.x, p.z - this.z); if (d < best) { best = d; this.k = i / 256 } } if (best > 48) { this.round = {x: this.x, z: this.z, r: 26}; this.k = this.r.next() } }
  // Now and then the whole herd goes to another place.
  update(dt) {
    this.stay -= dt
    if (this.kind.file) { // these are always on their way
      this.k += this.way * dt * .0021; this.go(this.k, this.p); this.x = this.p.x; this.z = this.p.z
    } else if (this.stay < 0) {
      this.stay = this.r.range(24, 50)
      for (let i = 0; i < 12; i++) { this.k += this.way * this.r.range(.03, .09); this.go(this.k, this.p); if (Math.max(Math.abs(this.p.x), Math.abs(this.p.z)) < this.ground.half - 14) break }
      this.x = this.p.x + this.r.range(-5, 5); this.z = this.p.z + this.r.range(-5, 5)
    }
    this.ground.free?.(this, 5)
  }
}

// A visitor, as the animals notice one: {x, y, z, vx, vz, speed, crouch, hidden}
export class Mind {
  constructor(a, herd, seed, place, young) {
    this.a = a; this.w = a.walker; this.herd = herd; this.r = seeded(seed); this.place = place; this.young = young
    this.do = 'feed'; this.left = this.r.range(1, 6); this.fear = 0; this.knows = 0; this.spot = {x: this.w.x, z: this.w.z}; this.gaze = {x: 0, y: 0, z: 0}; this.anger = 0; this.call = 0; this.heads = 0; this.tired = 0
    const t = place * 2.4 + this.r.range(0, 1); this.angle = t; this.own = this.r.range(.85, 1.1); this.late = this.r.range(.1, .9)
  }
  get kind() { return this.herd.kind }
  // Makes itself heard: 'talk', 'alarm', 'warn'
  speak(what) { if (this.call > 0) return; this.said = what; this.call = what === 'alarm' ? .9 : what === 'warn' ? 1.2 : .7; this.long = this.call; this.onCall?.(this, what) }

  voice(dt) { if (this.call > 0) { this.call -= dt; this.w.want.call = Math.sin(clamp(1 - this.call / this.long, 0, 1) * Math.PI) } else this.w.want.call = 0 }
  near(o) { return Math.hypot(o.x - this.w.x, o.z - this.w.z) - this.a.size * .55 }
  // How much a visitor troubles it, 0..1 and above.
  notice(you, dt) {
    if (!you || you.hidden) { this.knows = Math.max(0, this.knows - dt * .4); this.fear = Math.max(0, this.fear - dt * .15); return 1e3 }
    const k = this.kind, d = this.near(you), low = you.crouch, still = you.speed < .4
    const mind = still ? lerp(k.slow * .75, k.calm, low) : you.speed > 3.6 ? k.fast : lerp(k.slow, k.calm * 1.5, low), wide = this.young ? 1.4 : 1
    // Straight at it is worse than past it.
    const to = you.speed > .3 ? ((this.w.x - you.x) * you.vx + (this.w.z - you.z) * you.vz) / Math.max(.1, Math.hypot(this.w.x - you.x, this.w.z - you.z) * you.speed) : 0
    const worry = mind ? clamp((mind * wide * (1 + .25 * to) - d) / Math.max(1.5, mind * .35), 0, 1.6) : 0
    this.knows = clamp(this.knows + (d < Math.max(12, k.fast * 1.3, this.a.size * 2) ? dt * (low ? .5 : 1.4) : -dt * .35), 0, 1)
    this.fear = clamp(this.fear + (worry > this.fear ? (worry - this.fear) * dt * 2.6 : -dt * .12), 0, 1.6)
    return d
  }

  // `sky`: {alarm 0..1, x, z}: the way the storm comes from, null in calm air
  update(dt, you, sky, others) {
    const {w, a, kind, herd, r} = this, p = a.plan, d = this.notice(you, dt), want = w.want; this.left -= dt; this.tired = Math.max(0, this.tired - dt)
    let speed = 0, tx = this.spot.x, tz = this.spot.z, gaze = null, low = 0, hurry = 0
    this.voice(dt)

    if (sky?.stay) { this.do = 'stay'; low = .55; this.left = 1 } // heads down until it is over
    else if (sky) {
      // First one head comes up, then all of them. They look to where the storm is, and then they go, away from it.
      this.heads += dt; const lift = this.late * 1.6, go = lift + 2.6 + this.late * 1.5
      if (this.do !== 'storm') { this.do = 'storm'; this.heads = 0; if (this.place === 0) this.speak('alarm') }
      if (this.heads > lift) { gaze = this.gaze; gaze.x = w.x + sky.x * 200; gaze.y = a.focus.y + 24; gaze.z = w.z + sky.z * 200 }
      if (this.heads > go) {
        gaze = null; const side = Math.sin(this.angle * 7) * 10, away = 60; tx = w.x - sky.x * away + sky.z * side; tz = w.z - sky.z * away - sky.x * side
        // Nobody is run over: they part around whoever stands there.
        if (you && !you.hidden) { const dx = you.x - w.x, dz = you.z - w.z, s = Math.sin(w.yaw), c = Math.cos(w.yaw), ahead = dx * s + dz * c, left = dx * c - dz * s; if (ahead > -1 && ahead < 14 && Math.abs(left) < 3.4 + p.width) { const way = left > 0 ? -1 : 1, k = 60 * (1 - Math.abs(left) / (3.4 + p.width)) * (1 - ahead / 20); tx += c * way * k; tz -= s * way * k } }
        w.free = true; speed = p.giant ? p.trot : lerp(p.trot, p.top, clamp((this.heads - go) / 1.5, 0, 1)) * this.own * (this.young ? 1 : .9); hurry = 1
        if (this.heads > go + 2 && r.chance(dt * .12)) this.speak('alarm')
      }
    } else if (kind.bold && this.anger > 0) this.charge(dt, you, d, want)
    else if (this.fear > .55 && !p.giant) {
      if (kind.bold && this.tired <= 0 && this.place === 0) { this.anger = 1; this.do = 'warn'; this.left = 2.2; this.speak('warn') } else {
        // Away, a little towards the others, and it stays gone for a while.
        if (this.do !== 'flee') { this.do = 'flee'; this.speak('alarm'); for (const m of herd.members) if (m !== this && m.fear < .9) m.fear = Math.max(m.fear, m.fear + .35) }
        this.left = 2.5; const l = Math.max(.5, Math.hypot(w.x - you.x, w.z - you.z)); tx = w.x + (w.x - you.x) / l * 18 + (herd.x - w.x) * .12; tz = w.z + (w.z - you.z) / l * 18 + (herd.z - w.z) * .12
        speed = lerp(p.trot, p.top, clamp(this.fear - .4, 0, 1)) * (you.speed > 3 || this.fear > .9 ? 1 : .75); hurry = 1; this.spot.x = tx; this.spot.z = tz
      }
    } else {
      if (this.do === 'flee' || this.do === 'storm' || this.do === 'stay') { this.do = 'look'; this.left = r.range(1.5, 3.5) }
      // Somebody is about: the head comes up and follows. Not for long if nothing happens.
      if (you && this.knows > .5 && d < Math.max(14, kind.slow * 1.8) && this.do !== 'come' && (this.fear > .12 || Math.sin(w.time * .37 + this.angle * 5) > .1)) { gaze = this.gaze; gaze.x = you.x; gaze.y = you.y; gaze.z = you.z }
      if (kind.curious && you && !you.hidden && d < 26 && d > 2.6 && you.speed < 1.2 && this.tired <= 0 && (this.place < 2 || d > 9)) {
        // Comes closer step by step, stops, looks, comes on.
        if (this.do !== 'come') { this.do = 'come'; this.left = r.range(1.2, 2.6); this.go = true; if (this.place === 0) this.speak('talk') }
        if (this.left < 0) { this.go = !this.go; this.left = this.go ? r.range(1.6, 3) : r.range(.8, 2) }
        gaze = this.gaze; gaze.x = you.x; gaze.y = you.y; gaze.z = you.z; const e = this.angle * 1.7, reach = 2.2 + this.place * 1.5 + a.size * .5; tx = you.x + Math.sin(e) * reach * .6; tz = you.z + Math.cos(e) * reach * .6
        speed = this.go && d > reach ? p.walk * 1.1 : 0; this.tired = 0
      } else {
        if (this.do === 'come') { this.do = 'look'; this.left = 2; this.tired = r.range(4, 9) }
        const far = Math.hypot(this.spot.x - w.x, this.spot.z - w.z), home = Math.hypot(herd.x - w.x, herd.z - w.z), room = 3 + herd.members.length * 1.1 * herd.size * .5
        if (kind.file) { // one behind the other
          this.do = 'move'
          const lead = herd.members[this.place - 1]
          if (lead) {
            const b = lead.w, back = a.size * 1.1 + lead.a.size * .8
            const dx = b.x - w.x, dz = b.z - w.z, gap = Math.hypot(dx, dz) - back
            // Aim for the animal in front, leaving room behind its tail.
            // Chasing a spot behind a turning tail sent the whole file in circles.
            tx = b.x; tz = b.z
            speed = clamp(b.v + gap * .75, 0, p.trot)
            if (speed < p.walk * .1 && b.v < p.walk * .1) speed = 0
          } else {
            tx = herd.x; tz = herd.z
            speed = clamp((home - 1.2) * .65, 0, p.walk * 1.15)
          }
        } else {
          if (home > room * 1.8 && this.do !== 'move') {
            this.do = 'move'; this.pickSpot(room); this.left = 30
            if (r.chance(.35)) this.speak('talk')
          } else if (this.left < 0 || (this.do === 'move' || this.do === 'step') && far < 1.2) {
            // A short pause between foraging walks. Even a sunbather eventually
            // changes patch. Give each member its own time to set off.
            const resting = this.do === 'feed' || this.do === 'look'
            this.do = resting ? 'step' : r.chance(kind.lazy ? .85 : .65) ? 'feed' : 'look'
            this.left = this.do === 'feed' ? kind.lazy ? r.range(5, 10) : r.range(2.6, 6.7) : this.do === 'look' ? r.range(1.5, 3.6) : 12
            if (this.do === 'step') this.pickSpot(room)
            if (r.chance(.1)) this.speak('talk')
          }
          if (this.do === 'feed' && !p.giant && !gaze) {
            // Nose down in the patch, a glance up before moving on.
            low = (kind.lazy ? .4 : 1) * clamp(this.left * 1.4, 0, 1)
          }
          tx = this.spot.x; tz = this.spot.z
          if (this.do === 'move') speed = home > room * 3 ? p.trot : p.walk * 1.2
          else if (this.do === 'step') speed = p.walk * .8
        }
        if (this.young && herd.members[0] !== this) { // the calf keeps to its mother, on the side away from you
          const m = herd.members[0].w, side = you ? Math.sign((you.x - m.x) * Math.cos(m.yaw) - (you.z - m.z) * Math.sin(m.yaw)) || 1 : 1, off = herd.members[0].a.plan.width * .5 + p.width + .5
          tx = m.x - Math.cos(m.yaw) * side * off - Math.sin(m.yaw) * .3; tz = m.z + Math.sin(m.yaw) * side * off - Math.cos(m.yaw) * .3; const gap = Math.hypot(tx - w.x, tz - w.z); this.trail = gap > (this.trail ? .5 : 1.6); speed = this.trail ? clamp(m.v + gap * .8, p.walk * .6, p.top) : 0; low = speed ? 0 : low
        }
      }
    }
    if (p.giant && !sky) { // always under way, slowly
      const ahead = 14; for (let i = 0; i < 40; i++) { herd.go(herd.k, herd.p); if (Math.hypot(herd.p.x - w.x, herd.p.z - w.z) > ahead) break; herd.k += herd.way * .002 }
      tx = herd.p.x; tz = herd.p.z; speed = Math.sin(w.time * .14 + this.angle + 1) > -.9 ? p.walk * .8 : 0; low = 0
    }
    if (this.do !== 'charge' && this.do !== 'warn' || !this.anger) {
      const off = wrap(Math.atan2(tx - w.x, tz - w.z) - w.yaw), turn = speed ? clamp(off * 1.7, -1, 1) : 0
      // Slow into a bend. At a tight turnaround a full walking pace would
      // overshoot the goal before the shoulders could come around.
      const angle = Math.abs(off), closing = Math.hypot(tx - w.x, tz - w.z)
      const corner = angle > 1.15 ? clamp((2.35 - angle) * .66, .12, .8) : 1
      want.speed = hurry ? speed : Math.min(speed * corner, closing * .9)
      want.turn = speed ? clear(w, herd.ground, turn) : 0
      want.gaze = gaze; want.low = low
    }
    if (want.speed > 0) this.apart(others)
    this.keepOut(dt)
  }

  pickSpot(room) {
    const {r, herd, w, a, spot} = this, s = Math.sin(w.yaw), c = Math.cos(w.yaw)
    const at = this.patch ??= {x: 0, z: 0}
    let best = -Infinity
    // Favour a patch a few strides ahead with space for the whole animal.
    // Check the route too, so a rock doesn't keep a forager circling its lunch.
    for (let i = 0; i < 6; i++) {
      const angle = r.range(0, TAU), reach = Math.sqrt(r.next()) * room
      at.x = herd.x + Math.sin(angle) * reach; at.z = herd.z + Math.cos(angle) * reach
      herd.ground.free?.(at, 1 + a.size * .5)
      const dx = at.x - w.x, dz = at.z - w.z, d = Math.hypot(dx, dz)
      let score = (dx * s + dz * c) / Math.max(d, .01) - Math.abs(d / room - .8) * .6
      if (d < Math.max(2.5, a.size)) score -= 3
      if (herd.ground.room?.(w.x + dx * .5, w.z + dz * .5) < a.plan.width * .6) score -= 2
      for (const m of herd.members) if (m !== this && Math.hypot(m.w.x - at.x, m.w.z - at.z) < (m.a.size + a.size) * .65) score -= 2
      if (score > best) { best = score; spot.x = at.x; spot.z = at.z }
    }
  }

  // Bold ones: turn to face you, head down, a call. Who stays is run at. It pulls up if you give way.
  charge(dt, you, d, want) {
    const {w, a} = this, p = a.plan, to = towards(w, you.x, you.z); want.gaze = this.gaze; this.gaze.x = you.x; this.gaze.y = you.y; this.gaze.z = you.z
    if (this.do === 'warn') {
      want.speed = Math.abs(to) > .5 ? p.walk * .5 : 0; want.turn = to; want.low = .35
      if (d > this.kind.slow * 1.5) { this.anger = 0; this.do = 'look'; this.left = 3; this.fear = .2; this.tired = 6 } else if (this.left < 0) { this.do = 'charge'; this.left = 5; this.speak('warn'); this.hit = false }
      return
    }
    want.low = .2; want.speed = p.top * .85; want.turn = clear(w, this.herd.ground, to)
    if (d < a.size * .25 + .5 && !this.hit) { this.hit = true; this.onHit?.(this); this.left = Math.min(this.left, .4) }
    if (this.left < 0 || d > 24) { this.anger = 0; this.do = 'look'; this.left = 3; this.fear = .1; this.tired = 9 }
  }

  // It steers around what stands in the land, but fright, a mother or a corner can still press it against the rock. There nose, middle and
  // rump are held out of it, never faster than it goes itself: so it slides along instead of jumping.
  keepOut(dt) {
    const {w} = this, g = this.herd.ground; if (!g.room) return; const wide = w.plan.width * .5 + .2; if (g.room(w.x, w.z) > wide + Math.max(w.z1, -w.z0) + .5) return
    const s = Math.sin(w.yaw), c = Math.cos(w.yaw), o = this.held ??= {x: 0, z: 0}; let left = (Math.abs(w.v) + 1.5) * dt
    for (const z of [w.z1, 0, w.z0]) {
      const x0 = w.x + s * z, z0 = w.z + c * z; if (g.room(x0, z0) >= wide) continue
      o.x = x0; o.z = z0; g.push(o, wide); const dx = o.x - x0, dz = o.z - z0, d = Math.hypot(dx, dz), k = d > left ? left / d : 1; w.x += dx * k; w.z += dz * k; left -= d * k
      w.yaw += clamp((dx * c - dz * s) * k / (z || 1e9), -.8 * dt, .8 * dt) // pushed at the nose it turns away
    }
  }
  // Animals keep out of each other's way.
  apart(others) {
    const {w, a} = this, s = Math.sin(w.yaw), c = Math.cos(w.yaw)
    for (const m of others) {
      const o = m.a; if (o === a) continue
      const dx = o.focus.x - a.focus.x, dz = o.focus.z - a.focus.z, d = Math.hypot(dx, dz), room = (a.size + o.size) * (m.herd === this.herd ? .5 : .75) + .6
      if (d > room + w.v * 1.5) continue
      const ahead = dx * s + dz * c, left = dx * c - dz * s; if (ahead < -room * .2) continue
      const near = clamp(1.6 - d / room, 0, 1), side = Math.abs(left) < .2 ? (this.place % 2 ? 1 : -1) : -Math.sign(left)
      w.want.turn = clamp(w.want.turn + side * near * 1.5, -1, 1); if (o.size > a.size * .6 || near < .5) w.want.speed *= 1 - near * (m.herd === this.herd ? .3 : .45)
    }
  }
}
