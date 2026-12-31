// Who one is: the name the arcade knows, the colours of the suit, and what one has done so far. The arcade keeps `localStorage` for
// the account of whoever is signed in, and for this browser otherwise.
const KEY = 'alien valley explorer'
export const SUITS = ['#a8a190', '#8f8674', '#7d6a4a', '#8a5a3c', '#6e6f52', '#56606a', '#6b4038', '#3f3d3a'], TRIMS = ['#9e4c22', '#b08a35', '#7c2f28', '#44604f', '#3c5a70', '#d3c8b2', '#5a4a3c', '#24211f'], VISORS = ['#c9a24a', '#b0703a', '#8f9ba3', '#4d5a5c'], PATCHES = 8
const whole = (v, most) => Number.isFinite(v) && v >= 0 ? Math.min(most, v) : 0

export class Profile {
  constructor({store = globalThis.localStorage, chance = Math.random} = {}) {
    this.store = store; let v = {}; try { v = JSON.parse(store.getItem(KEY) ?? '{}') ?? {} } catch { /* nothing yet, or not ours */ }
    const l = v.look ?? {}, one = (list, value) => list.includes(value) ? value : list[Math.floor(chance() * list.length)]
    this.look = {suit: one(SUITS, l.suit), trim: one(TRIMS, l.trim), visor: one(VISORS, l.visor), patch: Number.isInteger(l.patch) && l.patch >= 0 && l.patch < PATCHES ? l.patch : Math.floor(chance() * PATCHES)}
    if (this.look.trim === this.look.suit) this.look.trim = TRIMS[0]
    this.walked = whole(v.walked, 1e8); this.driven = whole(v.driven, 1e8); this.storms = Math.round(whole(v.storms, 1e6)); this.veiled = Array.isArray(v.veiled) ? v.veiled.filter(x => typeof x === 'string').slice(0, 20) : []; this.name = ''; this.guest = true; this.late = 0
  }
  // The arcade signs who somebody is; the page only reads it out.
  read(ticket) { try { const [, body] = ticket.split('.'), text = atob(body.replace(/-/g, '+').replace(/_/g, '/')), o = JSON.parse(new TextDecoder().decode(Uint8Array.from(text, c => c.charCodeAt(0)))); this.name = String(o.name ?? '').slice(0, 24); this.guest = !String(o.sub ?? '').startsWith('u:') } catch { /* a ticket of a test server */ } }
  // What a visit has added since the last look.
  count(stats, dt) { this.walked += stats.steps * .75; this.driven += stats.drive; stats.steps = stats.drive = 0; if ((this.late += dt) > 20) this.save() }
  save() { this.late = 0; try { this.store.setItem(KEY, JSON.stringify({look: this.look, walked: Math.round(this.walked), driven: Math.round(this.driven), storms: this.storms, veiled: this.veiled})) } catch { /* a page that may not remember */ } }
}
export const far = m => m < 950 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)} km`
