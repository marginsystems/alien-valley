// One room on the relay (marginsystems/owa-realtime, PROTOCOL.md): who is there, what they send, and coming back after a cut.
// Knows nothing of the game. `ticket()` gives {server, ticket} or null, `open(url)` a WebSocket.
export class Room {
  constructor({ticket, hope = () => false, open = url => new WebSocket(url), now = () => performance.now() / 1000, later = (f, s) => setTimeout(f, s * 1000), forget = id => clearTimeout(id)}) { Object.assign(this, {ticket, hope, open, now, later, forget}); this.others = new Map(); this.id = null; this.state = 'off'; this.tries = 0; this.turn = 0; this.on = {} }
  get live() { return this.state === 'in' }
  join(world, profile) { this.leave(); this.world = world; this.profile = profile; this.wanted = true; this.tries = 0; return this.reach() }
  async reach() {
    const turn = ++this.turn; this.state = 'asking'; let t = null; try { t = await this.ticket() } catch { /* no answer is an answer */ }
    if (turn !== this.turn) return
    // No server for this game, or not on the arcade: one plays alone. But a page that was too busy with loading to hear the
    // answer (the arcade waits eight seconds for it) asks again, a few times.
    if (!t) { this.state = 'off'; this.settle(); if (this.met || this.tries < 6 && this.hope()) this.again(); return }
    let s; try { s = this.open(t.server) } catch { this.again(); this.settle(); return } this.socket = s; this.state = 'opening'
    const mine = () => turn === this.turn && this.socket === s
    s.onopen = () => mine() && s.send(JSON.stringify({t: 'hello', v: 1, ticket: t.ticket, world: this.world, profile: this.profile}))
    s.onmessage = e => { if (!mine()) return; let m; try { m = JSON.parse(e.data) } catch { return } this.read(m) }
    s.onclose = e => { if (!mine()) return; this.socket = null; this.drop(); this.settle(); if (e?.code === 4409) { this.wanted = false; this.state = 'elsewhere'; return } /* the same person came in from another page */ this.again() }; s.onerror = () => {}
    return new Promise(done => { this.waiting = done })
  }
  settle() { this.waiting?.(); this.waiting = null }
  again() { if (!this.wanted) return; this.state = 'waiting'; const wait = Math.min(60, 2 * 2 ** this.tries++); this.timer = this.later(() => this.reach(), wait) }
  drop() { const had = [...this.others.values()]; this.others.clear(); this.id = null; for (const o of had) this.on.leave?.(o) }
  leave() { this.wanted = false; this.turn++; this.forget(this.timer); const s = this.socket; this.socket = null; this.state = 'off'; this.drop(); this.settle(); try { s?.close(1000) } catch { /* gone already */ } }
  read(m) {
    switch (m.t) {
      case 'welcome': this.id = m.id; this.state = 'in'; this.met = true; this.tries = 0; this.tick = (m.tickMs ?? 100) / 1000; for (const p of m.players ?? []) this.add(p); this.on.welcome?.(); this.settle(); break
      case 'join': this.add(m.player); break
      case 'leave': { const o = this.others.get(m.id); this.others.delete(m.id); if (o) this.on.leave?.(o); break }
      case 'profile': { const o = this.others.get(m.id); if (o) { o.profile = m.profile ?? {}; this.on.profile?.(o) } break }
      case 'event': { const o = this.others.get(m.from); if (o && m.e && typeof m.e === 'object') this.on.event?.(o, m.e); break }
      case 'snap': if (!Array.isArray(m.players)) break; this.clock = m.time / 1000; for (const [id, ...s] of m.players) { const o = this.others.get(id); if (o) this.on.state?.(o, s, m.time / 1000) } break
      case 'error': this.why = m.code; break
    }
  }
  add(p) { if (!p?.id || p.id === this.id) return; const o = {id: p.id, order: parseInt(p.id, 36), name: String(p.name ?? '').slice(0, 24) || 'Somebody', profile: p.profile ?? {}}; this.others.set(p.id, o); this.on.join?.(o); if (Array.isArray(p.state) && p.state.length) this.on.state?.(o, p.state, null) }
  put(m) { if (!this.live || this.socket?.readyState !== 1) return false; if (this.socket.bufferedAmount > 16384) return false; this.socket.send(JSON.stringify(m)); return true } // a line that is stuck gets no more on top
  send(s) { return this.put({t: 'state', s}) }
  tell(e) { return this.put({t: 'event', e}) }
  dress(profile) { this.profile = profile; return this.put({t: 'profile', profile}) }
}
