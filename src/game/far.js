// Herds out in the land, each around its own place. They are there once somebody comes near, and gone again when everybody has left.
import {seeded, clamp} from '../animal/random.js'

export const AROUND = 43, COME = 140, LEAVE = 175, SUDDEN = 105, MOST = 36 // metres: how wide its round is; a herd is there from here on, no longer after, may begin even in plain view; animals in the whole valley at most

export class Far {
  constructor({ground, home, seed}) {
    const r = seeded(seed ^ 0x3a7), edge = ground.half - 58; this.r = r; this.wait = 0
    // The places the land itself is proud of, else a ring around the middle.
    const list = (ground.places ?? []).filter(p => Math.hypot(p.x - home.x, p.z - home.z) > 100), many = 7, turn = r.range(0, 6.28)
    this.spots = (list.length >= 4 ? list.map(p => ({x: p.x, z: p.z})) : edge < 100 ? [] : Array.from({length: many}, (_, i) => { const a = turn + (i + r.range(-.25, .25)) / many * Math.PI * 2, d = r.range(130, 175); return {x: Math.sin(a) * d, z: Math.cos(a) * d} })).map((p, i) => ({x: clamp(p.x, -edge, edge), z: clamp(p.z, -edge, edge), r: AROUND, i}))
  }
  // Only on the computer that moves the animals. `game`: minds, herds, crowd, kindsOf, settle, unseen, lose
  update(dt, game) {
    if ((this.wait -= dt) > 0) return; this.wait = .7; const {crowd, herds, minds} = game
    const all = this.spots.map(s => { let near = 1e9; for (const y of crowd) near = Math.min(near, Math.hypot(y.x - s.x, y.z - s.z)); return {s, near, herd: herds.find(h => h.members.length && Math.hypot(h.x - s.x, h.z - s.z) < 62)} }).sort((a, b) => a.near - b.near)
    for (const {s, near, herd} of all) {
      if (herd) herd.round = s // also when somebody else moved it until now
      if (herd && near > LEAVE) { for (const m of [...herd.members]) if (game.unseen(m.w.x, m.w.z, m.a.size * 1.3) || near > LEAVE + 50) game.lose(m) }
      else if (!herd && near < COME && (near > SUDDEN || game.unseen(s.x, s.z, 12)) && !(s.asked > 0)) {
        // Another kind at every place, and another one after every storm.
        const kinds = game.kindsOf(game.wave).filter(k => k.form !== 'crab' && game.grown.get(game.keyOf(k))?.ready && (!k.young || game.grown.get(game.keyOf(k, true))?.ready)); if (!kinds.length) continue
        const k = kinds[(s.i + game.storms) % kinds.length]; if (minds.length + game.queue.length + k.many + k.young > MOST) { // the herd farthest from everybody makes room
          const o = all.findLast(o => o.herd?.members.length && o.near > Math.max(SUDDEN, near + 10)); if (o) for (const m of [...o.herd.members]) if (game.unseen(m.w.x, m.w.z, m.a.size * 1.3)) game.lose(m)
          if (minds.length + game.queue.length + k.many + k.young > MOST) continue
        }
        s.asked = 6; const a = this.r.range(0, 6.28); game.settle(k, {x: s.x + Math.sin(a) * s.r, z: s.z + Math.cos(a) * s.r, round: s}) // what stands in the middle belongs to the land
      }
      s.asked = Math.max(0, (s.asked ?? 0) - .7)
    }
    if (!game.queue.length && !this.spots.some(s => s.asked > 0)) game.herds = game.herds.filter(h => h.members.length || Math.hypot(h.x, h.z) < 95)
  }
}
