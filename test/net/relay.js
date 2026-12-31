// A small copy of our relay (marginsystems/owa-realtime, src/hub.ts) for tests: same messages, same limits, a clock of its own.
export class Relay {
  constructor({tick = .1, most = 12, stateMax = 240, eventBytes = 512} = {}) { Object.assign(this, {tick, most, stateMax, eventBytes}); this.time = 0; this.rooms = new Map(); this.mail = []; this.next = tick; this.bytes = 0; this.refused = []; this.delay = () => .03 }
  // What `room.open` gets: a socket whose words need a moment.
  socket(name) {
    const s = {readyState: 0, bufferedAmount: 0, name}; this.post(() => { s.readyState = 1; s.onopen?.() })
    s.send = text => { this.post(() => this.read(s, JSON.parse(text), text.length)) }; s.close = () => { if (s.readyState === 3) return; s.readyState = 3; this.gone(s) }
    s.cut = () => { s.readyState = 3; this.gone(s); s.onclose?.({code: 1006}) }; return s
  }
  post(f) { this.mail.push([this.time + this.delay(), f]) }
  tellTo(s, m) { const text = JSON.stringify(m); this.bytes += text.length; this.post(() => { if (s.readyState === 1) s.onmessage?.({data: text}) }) }
  others(s) { return [...(this.rooms.get(s.world)?.members ?? [])].filter(o => o !== s) }
  read(s, m, size) {
    if (s.readyState !== 1) return; if (size > 4096) { this.refused.push('frame ' + size); return }
    if (m.t === 'hello') { let r = this.rooms.get(m.world); if (!r) this.rooms.set(m.world, r = {members: new Set(), id: 1}); s.world = m.world; s.id = (r.id++).toString(36); s.profile = m.profile; s.state = []; this.tellTo(s, {t: 'welcome', id: s.id, room: 'alien-valley/' + m.world, tickMs: this.tick * 1000, players: this.others(s).map(o => ({id: o.id, name: o.name, profile: o.profile, state: o.state}))}); r.members.add(s); for (const o of this.others(s)) this.tellTo(o, {t: 'join', player: {id: s.id, name: s.name, profile: s.profile, state: []}}) }
    else if (m.t === 'state') { if (!Array.isArray(m.s) || m.s.length > this.stateMax || !m.s.every(Number.isFinite)) { this.refused.push('state ' + m.s?.length); return } if (JSON.stringify(s.state) === JSON.stringify(m.s)) return; s.state = m.s; s.dirty = true }
    else if (m.t === 'event') { if (JSON.stringify(m.e).length > this.eventBytes) { this.refused.push('event'); return } for (const o of this.others(s)) this.tellTo(o, {t: 'event', from: s.id, e: m.e}) }
    else if (m.t === 'profile') { s.profile = m.profile; for (const o of this.others(s)) this.tellTo(o, {t: 'profile', id: s.id, profile: m.profile}) }
  }
  gone(s) { const r = this.rooms.get(s.world); if (!r?.members.delete(s)) return; for (const o of r.members) this.tellTo(o, {t: 'leave', id: s.id}); if (!r.members.size) this.rooms.delete(s.world) }
  step(dt) {
    this.time += dt; const now = this.mail.filter(m => m[0] <= this.time); this.mail = this.mail.filter(m => m[0] > this.time); for (const m of now) m[1]()
    while (this.time >= this.next) { this.next += this.tick; for (const r of this.rooms.values()) { const players = [...r.members].filter(s => s.dirty).map(s => { s.dirty = false; return [s.id, ...s.state] }); if (players.length) for (const s of r.members) this.tellTo(s, {t: 'snap', tick: 0, time: Math.round((this.time + 5000) * 1000), players}) } }
  }
}
