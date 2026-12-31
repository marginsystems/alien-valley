// What a see-through animal does. It has come to look at you: it keeps its distance, wanders round towards your back, stands still when
// you look its way, and slips off when you run at it. If you stand still and use the heat view, it dares to come close, once in a while.
// It never harms anybody. In the shape of Mind (src/game/herd.js), so the game treats it like any other animal.
//
// Of the visitor it knows what the others know, and two things more: `yaw`, where they look, and `heat`, whether the heat view is on.
// Without them it goes by where they walk, and never comes for a visit.
import {Mind} from '../game/herd.js'
import {clear} from '../animal/pilot.js'
import {clamp, lerp, smooth} from '../animal/random.js'

const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))
export const NEAR = 12, FAR = 25                    // metres: the ring it keeps around you
const SEES = 75                                     // from here on it takes an interest
const LOOKS = .50, LEAVES = .64                     // half the angle in which you look at it, and out of which it feels unseen again

export class Stalker extends Mind {
  constructor(a, herd, seed, place = 0, young = false) {
    super(a, herd, seed, place, young); const {r} = this
    this.do = 'drift'; this.ring = r.range(15, 20); this.way = r.chance(.5) ? 1 : -1
    this.seen = 0; this.unseen = 9; this.watched = false; this.react = r.range(.14, .32); this.hold = 1   // your look, and how long it stays still after it
    this.quiet = 0; this.shy = r.range(7, 15); this.stay = 0                                             // what a visit needs
    this.still = 0; this.tired = 0
    const p = a.plan; this.pace = lerp(p.walk, p.trot, .5)
  }
  // Is the visitor looking its way?
  looked(you, d) {
    const {w} = this, yaw = you.yaw ?? (Math.hypot(you.vx ?? 0, you.vz ?? 0) > .4 ? Math.atan2(you.vx, you.vz) : null); if (yaw === null || d > 60) return false
    return Math.abs(wrap(Math.atan2(w.x - you.x, w.z - you.z) - yaw)) < (this.watched ? LEAVES : LOOKS) + Math.atan2(this.a.size * .5, d)
  }
  update(dt, you, sky, others = []) {
    const {w, r} = this, {want} = w; this.left -= dt; this.shy = Math.max(0, this.shy - dt); want.call = want.low = 0; w.free = false
    const dx = you ? w.x - you.x : 0, dz = you ? w.z - you.z : 0, d = you ? Math.hypot(dx, dz) : 1e3, storm = sky?.stay ? 1 : 0
    if (!you || d > SEES && this.do === 'drift' || d > SEES * 1.3) { this.knows = this.fear = 0; this.watched = false; this.drift() } else this.stalk(dt, you, d, Math.atan2(dx, dz), storm, sky, others)
    this.apart(others)
  }
  // `out`: the way from you to it.
  stalk(dt, you, d, out, storm, sky, others) {
    const {w, a, r, gaze} = this, {want} = w, p = w.plan, speed = you.speed ?? 0
    gaze.x = you.x; gaze.y = you.y; gaze.z = you.z; want.gaze = gaze; this.knows = 1; this.spot.x = you.x; this.spot.z = you.z
    if (this.looked(you, d)) { this.seen += dt; this.unseen = 0; if (this.seen > this.react) this.watched = true } else { this.unseen += dt; this.seen = 0; if (this.unseen > this.hold) this.watched = false }
    this.quiet = speed < .25 && you.heat && !you.hidden ? this.quiet + dt : Math.max(0, this.quiet - dt * 3)
    this.fear = Math.max(0, this.fear - dt * .15)

    // Somebody runs at it or stands too close: off it goes, past you and not only away.
    const coming = d > .1 ? ((you.vx ?? 0) * Math.sin(out) + (you.vz ?? 0) * Math.cos(out)) : 0, close = a.size * .5 + (this.do === 'visit' ? 1 : 3.4)
    if (this.do !== 'slip' && !you.hidden && (coming > 2.6 && d < 30 || coming > 1.1 && d < 10 || d < close)) { this.do = 'slip'; this.left = r.range(2, 3.6); this.fear = 1; this.away = (r.chance(.5) ? 1 : -1) * r.range(.35, .8); this.shy = Math.max(this.shy, r.range(12, 24)) }
    if (this.do === 'slip') {
      if (this.left < 0 && d > NEAR * 1.25 || d > FAR * 1.2) { this.do = 'circle'; this.tired = r.range(1, 3) }
      this.go(out + this.away, lerp(p.trot, p.top, smooth(18, 6, d) * .8 + .1), true); return
    }

    // Once in a while curiosity wins: you stand there, quite still, and see it anyway. One dares at a time, and after it nobody for a while.
    if (this.do !== 'visit') for (const o of others) if (o !== this && o.do === 'visit') this.shy = Math.max(this.shy, 14)
    if (this.do !== 'visit' && this.quiet > 3.4 && this.shy <= 0 && d < FAR * 1.4 && !sky) { this.do = 'visit'; this.stay = r.range(4, 6.5) }
    if (this.do === 'visit') {
      const to = 2.3 + a.size * .55
      if (speed > .9 || !you.heat || this.stay < 0) { this.do = 'circle'; this.shy = r.range(40, 75); this.gone = r.range(4, 7) }
      else if (d > to + .3 && !(this.still > 0 && d < to + .9)) { this.still = 0; this.go(out + Math.PI + this.way * .5 * smooth(4, 14, d), lerp(p.walk, this.pace, smooth(4, 9, d))) } else { this.still = 1; this.stay -= dt; this.stand(out, 1.1) }
      return
    }
    this.gone = Math.max(0, (this.gone ?? 0) - dt)

    // You look: nothing moves any more, and a moment longer. Only when you stare for long it takes a few steps on.
    if (this.watched && d > 6 && !storm && !this.gone && d < 45) {
      if (this.do !== 'freeze') { this.do = 'freeze'; this.hold = r.range(.6, 2); this.stare = r.range(9, 16) }
      this.stare -= dt; if (this.stare < -2.6) this.stare = r.range(8, 14); if (this.stare > 0) { this.stand(out, 2); return }
    } else this.do = d > FAR * 1.1 ? 'come' : 'circle'

    // Round you at its distance, the shorter way to your back. There it waits.
    const ring = storm ? 9 : this.gone ? FAR * .95 : this.ring + 2.5 * Math.sin(w.time * .13 + this.angle), back = you.yaw === undefined ? null : wrap(out - you.yaw - Math.PI), off = d - ring
    if (back !== null && Math.abs(back) > .6) this.way = back > 0 ? -1 : 1
    this.still = back !== null && Math.abs(back) < (this.still ? .55 : .28) && Math.abs(off) < (this.still ? 3.2 : 1.6) ? 1 : 0
    if (this.still) { this.stand(out, 1.1); return }
    // Outside the ring it turns inward, inside outward.
    this.go(out + this.way * (Math.PI / 2 + clamp(off / 5, -1.2, 1.35)), this.pace * lerp(1, d > 45 ? 1.9 : 1.35, smooth(2, 10, Math.abs(off))))
  }
  // Nobody is there: it wanders like the others, only alone.
  drift() {
    const {w, r, herd} = this; this.do = 'drift'; w.want.gaze = null; const far = Math.hypot(this.spot.x - w.x, this.spot.z - w.z)
    if (this.left < 0) { this.left = r.range(5, 14); this.still = r.chance(.45) ? 1 : 0; this.pickSpot(9 + Math.hypot(herd.x - w.x, herd.z - w.z) * .1) }
    if (this.still || far < 1.5) this.stand(null); else this.go(Math.atan2(this.spot.x - w.x, this.spot.z - w.z), w.plan.walk * 1.2)
  }
  // Stands. When you are further round than its neck reaches, it turns with small steps.
  stand(out, most = 9) { const {w} = this, off = out === null ? 0 : wrap(out + Math.PI - w.yaw); w.want.speed = 0; this.turns = Math.abs(off) > (this.turns ? .5 : most); w.want.turn = this.turns ? clamp(off, -1, 1) * .45 : 0 }
  go(angle, speed, haste = false) {
    const {w} = this, off = wrap(angle - w.yaw); this.turns = false
    w.want.turn = clear(w, this.herd.ground, clamp(off * 1.7, -1, 1)); w.want.speed = speed * (haste ? 1 : Math.abs(off) > 1.2 ? .6 : 1)
  }
}
