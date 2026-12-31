// Several people in one valley. Everybody moves themselves. One of them, the keeper, also moves the animals, the storm and the
// machines nobody drives; when the keeper goes, the next one takes over the same animals where they stand.
import {seeded, clamp} from '../animal/random.js'
import {Herd, Mind} from '../game/herd.js'
import {Track} from './track.js'
import {pack, open, fitsAnimal} from './pack.js'
import {steer, doing} from './steer.js'

export const EVERY = .1, GONE = 2.6, UNSAID = 24, SILENT = 1.6, MANY = 60 // seconds between packets, until animals of one's own count as nobody's, packets without a word of an animal until it is gone, seconds until a keeper counts as gone; animals at most
const CALLS = ['talk', 'alarm', 'warn'], wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2))

export class Together {
  // `rides`: the machines of this valley, `people`: createPeople's, both may be missing
  constructor(room, {people = null, now = room.now} = {}) {
    this.room = room; this.people = people; this.now = now; this.leads = true; this.flock = new Map(); this.sent = 0; this.beat = 0; this.turn = 0; this.lone = 0; this.away = false; this.game = null; this.marks = []; this.rest = []
    room.on = {
      welcome: () => { this.leads = !this.awake.length; this.lone = 0; this.lately = -9 },
      join: o => { o.track = new Track(); o.heard = -9; o.look = o.profile?.look ?? null; this.onCome?.(o) },
      leave: o => { o.gone = true; this.undress(o); this.onGo?.(o) },
      profile: o => { o.look = o.profile?.look ?? null; o.one?.set({name: o.name, look: o.look}) },
      state: (o, s, at) => this.hear(o, s, at), event: (o, e) => this.event(o, e)
    }
  }
  get others() { return [...this.room.others.values()] }
  get awake() { return this.others.filter(o => o.body?.awake) }
  get out() { return this.others.filter(o => o.body?.out) }
  get crowded() { return this.room.live && this.awake.length > 0 }
  get order() { return this.room.id ? parseInt(this.room.id, 36) : 0 }

  hear(o, s, at) {
    const p = open(s); if (!p) return; const now = this.now(); o.heard = now; o.body = p.body; o.drive = p.drive; o.keep = p.keep ?? null; if (p.keep) o.kept = now
    // What a newcomer is told first has no time yet: the next packet brings it.
    if (at !== null) o.track.take(p.body, at, now); if (p.keep && o === this.keeper) this.learn(p.keep, now)
  }
  // Who moves the animals? Whoever does so keeps on until they leave or look away.
  decide(dt) {
    const {room} = this, now = this.now(), was = this.leads, up = this.awake, keepers = up.filter(o => o.keep && now - o.kept < SILENT).sort((a, b) => a.order - b.order), first = keepers[0] ?? null
    if (!room.live || !up.length) { this.leads = !this.away || !room.live; this.keeper = null; this.lone = 0 }
    else if (this.away) { this.leads = false; this.keeper = first }
    else if (this.leads) { this.both = first && first.order < this.order ? (this.both ?? 0) + dt : 0; if (this.both > .35) { this.leads = false; this.keeper = first; this.both = 0 } }
    else if (first) { this.lone = 0; if (this.keeper !== first) { this.keeper = first; this.learn(first.keep, now) } }
    else { // nobody does: the one who is out there longest
      this.lone += dt; const rank = (out, order) => (out ? 0 : 1e6) + order, mine = rank(this.game?.state !== 'title', this.order); if (this.lone > .5 && up.every(o => rank(o.body.out, o.order) > mine)) { this.leads = true; this.keeper = null; this.lone = 0 }
    }
    if (was !== this.leads) this.leads ? this.takeOver() : this.handOver()
  }

  // ---- the animals of somebody else ----
  learn(keep, now) {
    this.sky = keep.sky; this.skyAt = now; this.said = (this.said ?? 0) + 1 // a keeper whose computer stands still for a while has not lost its animals
    for (const r of keep.parked) this.rest[r.ride] = r.pack
    for (const a of keep.animals) { const e = this.flock.get(a.id); if (e && e.goal.kind === a.kind && e.goal.young === a.young) { e.goal = a; e.at = now; e.said = this.said } else { if (e) this.lose(e); this.flock.set(a.id, {goal: a, at: now, said: this.said, mind: null}) } }
  }
  lose(e) {
    e.lost = true
    if (e.mind && !this.strays.includes(e.mind)) this.strays.push(e.mind)
  }
  strays = []
  handOver() { // what stood here already may be the very same animals
    const g = this.game; this.flock.clear(); if (!g) return; const now = this.now()
    for (const m of [...g.minds, ...g.passers]) m.lent = true; this.lentAt = now
  }
  takeOver() {
    const g = this.game; if (!g) return
    for (const m of [...g.minds, ...g.passers]) {
      m.lent = false; m.w.want.gaze = null
      // Don't bring an exiting herd back as residents on a keeper change.
      if (g.minds.includes(m) && this.strays.includes(m) && this.flock.get(m.id)?.mind !== m) g.depart(m)
      else m.w.free = !!m.departing
    }
    g.inherit(this.sky && this.now() - this.skyAt < 20 ? {...this.sky, since: this.sky.since + (this.now() - this.skyAt)} : null)
    this.flock.clear(); this.strays.length = 0; this.sky = null
  }
  // Every frame while somebody else keeps them. `hidden(x, z, size)`: nobody here would see something come or go there.
  follow(dt, hidden = () => true, atOnce = false) {
    const g = this.game, now = this.now(), live = this.keeper && now - this.keeper.kept < SILENT, have = new Map(); for (const m of [...g.minds, ...g.passers]) have.set(m.id, m)
    for (const [id, e] of this.flock) {
      if (live && this.said - e.said > UNSAID) { this.flock.delete(id); this.lose(e); continue }
      const {goal} = e, kind = g.valley.kinds[goal.kind]; if (!kind) continue
      if (!e.mind) { const m = have.get(id); if (m && m.kind === kind && !!m.young === goal.young && g.passers.includes(m) === goal.passer) { e.mind = m; m.lent = true } else if (!e.asked && g.ready !== undefined) { const at = {x: goal.x, z: goal.z, heading: goal.yaw}; if (atOnce || hidden(goal.x, goal.z, 6) || now - (e.first ??= now) > 4) { e.asked = true; g.arrive(kind, at, goal, m => { e.asked = false; if (!m) return; if (e.lost || this.leads) this.strays.push(m); else e.mind = m }) } } if (!e.mind) continue }
      const {w, a} = e.mind, off = steer(w, goal, now - e.at, g.nearest(w, goal)); a.said = goal.what
      if (off > 7 && (atOnce || off > 14 && hidden(w.x, w.z, a.size * 1.3) && hidden(goal.x, goal.z, a.size * 1.3))) w.place(goal.x, goal.z, goal.yaw)
    }
    // Those nobody speaks of go when nobody looks. Until then they walk on by themselves.
    if (live && now - (this.lentAt ?? 0) > GONE) for (const [id, m] of have) if (!this.flock.has(id) && !this.strays.includes(m)) this.strays.push(m)
    for (let i = this.strays.length - 1; i >= 0; i--) {
      const m = this.strays[i]
      // A late packet may have put this animal back in the live herd.
      if (this.flock.get(m.id)?.mind === m) { this.strays.splice(i, 1); continue }
      if (atOnce || hidden(m.w.x, m.w.z, m.a.size * 1.3)) { g.lose(m); this.strays.splice(i, 1); continue }
      m.w.want.speed = m.a.plan.walk; m.w.want.turn = 0; m.w.want.gaze = null
    }
  }
  // Everything one needs to begin has come in.
  get known() { return this.sky && this.flock.size >= this.sky.count }

  // ---- the others ----
  update(dt) {
    const g = this.game, now = this.now(); if (!g) return; this.decide(dt)
    for (const o of this.others) {
      const b = o.track.at(now); o.at = b; if (!b || !o.body?.out) { this.undress(o); continue }
      if (!o.one && this.people) o.one = this.people.add({name: o.name, look: o.look})
      const ride = b.seat && g.rides?.[b.seat.ride], seat = ride ? ride.seat(b.seat.place) : null
      o.one?.update(dt, {x: b.x, y: b.y, z: b.z, yaw: b.yaw, pitch: b.pitch, vx: b.vx, vz: b.vz, crouch: b.crouch, air: b.air, scan: b.scan, seat})
      // As the animals notice them. The machine frightens for the one at its wheel, who only rides along is not noticed.
      const y = o.you ??= {}; y.x = b.x; y.y = b.y + 1.6; y.z = b.z; y.vx = b.vx; y.vz = b.vz; y.speed = b.speed; y.crouch = b.crouch; y.yaw = b.yaw; y.heat = b.heat; y.hidden = b.shut || !!b.seat && b.seat.place > 0; y.who = o; if (ride && b.seat.place === 0) g.nose(y, ride)
    }
    for (const m of this.marks) m.left -= dt; if (this.marks.length) this.marks = this.marks.filter(m => m.left > 0)
    if (now - this.sent >= (this.room.others.size ? EVERY : 1) - .008) { this.sent = now; this.say() }
  }
  undress(o) { o.one?.remove(); o.one = null; o.you = null }
  say() {
    const g = this.game; if (!this.room.live || !g) return; const me = g.pose() /* the room is there before the valley is */, drive = me.seat?.place === 0 && g.rides?.[me.seat.ride] ? {ride: me.seat.ride, pack: g.rides[me.seat.ride].pack()} : null; me.awake = !this.away; let keep = null
    if (this.leads && !this.away) {
      const all = [...g.minds, ...g.passers].filter(m => fitsAnimal(m.w)).slice(0, MANY)
      const each = Math.max(5, Math.ceil(all.length * .4)), list = []
      if (this.turn >= all.length) this.turn = 0
      for (let i = 0; i < Math.min(each, all.length); i++) { const m = all[(this.turn + i) % all.length], {w} = m; list.push({id: m.id, kind: m.kind.index, young: m.young, passer: g.passers.includes(m), x: w.x, z: w.z, yaw: w.yaw, speed: w.v, what: m.w.want ? doing(m) : 0}) } this.turn = (this.turn + each) % Math.max(1, all.length)
      // Machines nobody drives: while they still roll with every packet, else now and then for whoever comes in.
      const parked = []; (g.rides ?? []).forEach((r, i) => { if (!g.driver(i) && (Math.abs(r.speed) > .05 || (this.beat + i * 5) % 10 === 0)) parked.push({ride: i, pack: r.pack()}) })
      keep = {sky: {...g.course(), count: all.length, beat: this.beat}, parked, animals: list}
    }
    this.beat++; this.room.send(pack(me, drive, keep))
  }
  // Going away and coming back: said at once, the page may not get another moment.
  leaveScreen(away) { if (this.away === away) return; this.away = away; if (away) { this.say(); if (this.crowded) { this.gave = this.leads; this.leads = false } } else { this.sent = 0; const was = this.leads || this.gave; this.gave = false; if (this.awake.length) { this.leads = false; if (was) this.handOver() } } }
  // Nothing new from the one who keeps the animals.
  get quiet() { return !this.keeper || this.now() - this.keeper.kept > 1 }

  event(o, e) {
    const g = this.game; if (!g) return
    if (Array.isArray(e.c) && o === this.keeper) this.flock.get(e.c[0])?.mind?.speak?.(CALLS[e.c[1]] ?? 'talk')
    if (e.h === this.room.id && Number.isFinite(e.y)) { const m = this.flock.get(e.i)?.mind; g.struck(m ?? {w: {yaw: e.y}, kind: null}) }
    if (typeof e.d === 'boolean') g.doorFrom(e.d, o)
    if (Array.isArray(e.p) && e.p.length === 3 && e.p.every(v => Math.abs(v) < 40000)) this.marks = [...this.marks.filter(m => m.o !== o), {o, x: e.p[0] / 100, y: e.p[1] / 100, z: e.p[2] / 100, left: 12}]
  }
  cry(m, what) { if (this.crowded && this.leads) this.room.tell({c: [m.id, Math.max(0, CALLS.indexOf(what))]}) }
  hit(o, m) { this.room.tell({h: o.id, y: Math.round(m.w.yaw * 1000) / 1000, i: m.id}) }
  door(open) { if (this.crowded) this.room.tell({d: open}) }
  mark(x, y, z) { if (this.crowded) this.room.tell({p: [x, y, z].map(v => Math.round(v * 100))}) }

  // One room for every valley. It may be asked for while the valley is still loading: what the others say is kept until `enter`.
  join(number, profile) { this.game = null; this.valley = number; this.flock.clear(); this.strays.length = 0; this.sky = null; this.rest = []; this.leads = true; this.keeper = null; return this.room.join('valley-' + number, profile) }
  enter(game, profile) { const joined = this.valley === game.valley.number && this.room.wanted ? null : this.join(game.valley.number, profile); this.game = game; game.net = this; this.lentAt = -99; return joined }
  leave() { for (const o of this.others) this.undress(o); this.room.leave(); this.game = null; this.valley = null }
}
