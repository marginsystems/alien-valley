// The gameplay film: every take is the real game, played by a script that only presses what a person can press.
// Loaded into the page by tools/game/film.mjs. A take: {secs, ready(g, a): sets the scene, play(a, g, t, dt): what is pressed}
const wrap = a => a - Math.PI * 2 * Math.round(a / (Math.PI * 2)), ease = (a, b, t) => { const k = Math.min(1, Math.max(0, (t - a) / (b - a))); return k * k * (3 - 2 * k) }
class Actor extends parts.Bot {
  constructor(g) { super(g); this.k = 2.6 }
  // Looks at a place, calmly, the way somebody holds a camera.
  see(x, y, z, dt, k = this.k) { const e = this.g.player.eye; return this.face(Math.atan2(x - e.x, z - e.z), Math.atan2(y - e.y, Math.hypot(x - e.x, z - e.z)), dt, k) }
  head(m, dt, k, up = 0) { const h = m.a.walker.head.base ?? m.a.focus; return this.see(h.x, h.y + up, h.z, dt, k) }
  body(m, dt, k, up = 0) { const f = m.a.focus; return this.see(f.x, f.y + up, f.z, dt, k) }
  // Walks without turning the head.
  go(x, z, {run = false, crouch = false, pace = 1} = {}) { const p = this.g.player, w = this.want, dx = x - p.pos.x, dz = z - p.pos.z, d = Math.hypot(dx, dz), off = Math.atan2(dx, dz) - p.yaw, k = Math.min(1, d / .6) * pace; w.x = -Math.sin(off) * k; w.z = Math.cos(off) * k; w.run = run; w.crouch = crouch; return d }
  clean() { const w = this.want; w.x = w.z = w.turnX = w.turnY = 0; w.run = w.crouch = w.jump = w.scan = false; w.hits = []; return w }
  stand(x, z, heading, pitch = 0) { const p = this.g.player; p.pos.set(x, this.g.solid.height(x, z), z); p.place({x, y: this.g.solid.height(x, z), z, heading}, pitch); this.vx = this.vy = 0 }
}
const of = (g, form) => g.minds.filter(m => m.kind.form === form), near = (g, list) => list.slice().sort((a, b) => Math.hypot(a.w.x - g.player.pos.x, a.w.z - g.player.pos.z) - Math.hypot(b.w.x - g.player.pos.x, b.w.z - g.player.pos.z))
const run = (g, a, secs, f) => { for (let i = 0; i < secs * 60; i++) { a.clean(); f?.(i / 60); g.advance(1 / 60, a.want) } }
// The given herds instead of those that are there. `list`: [form, x, z] ...
const cast = (g, list) => { g.empty(); for (const [form, x, z] of list) g.settle(g.valley.species.find(s => s.form === form), {x, z}); while (g.queue.length) g.queue.shift()() }
const known = (g, ...forms) => { for (const k of g.valley.species) if (forms.includes(k.form) && !g.found.has(k)) { const m = g.born(k, {x: g.home.x, z: g.home.z - 60, heading: 1}, {herd: null}); g.known.add(k); g.world.weather?.still(); const page = parts.plate(m, {renderer: g.renderer, scene: g.scene, sun: g.world.sun.direction, draw: c => g.renderer.render(g.scene, c)}); g.found.set(k, {page, at: 0}); g.stored.add(k); m.dispose() } }
const out = (g, d, side = 0) => { const {x, z, heading: h} = g.home; return [x + Math.sin(h) * d + Math.cos(h) * side, z + Math.cos(h) * d - Math.sin(h) * side] }
// The place around (x, z) from which one sees down to the ground there, with the sun as near to `sun` (radians from
// behind it) as the rocks allow. `also`: more places that must be seen.
const view = (g, x, z, far, sun, also = []) => {
  const G = g.solid, s = g.world.sun.direction, u = Math.atan2(s.x, s.z); let best = null
  for (let i = 0; i < 48; i++) {
    const w = i / 48 * Math.PI * 2, X = x + Math.sin(w) * far, Z = z + Math.cos(w) * far, eye = G.height(X, Z) + 1.6; let bad = Math.min(...[1, -1].map(k => Math.abs(wrap(w - u - sun * k)))) * .5 + (G.stone(X, Z) > .15 ? 2 : 0)
    for (const [a, b] of [[x, z], ...also]) { const foot = G.height(a, b) + .15; for (let j = 1; j < 16; j++) { const k = j / 16; bad += Math.max(0, G.height(X + (a - X) * k, Z + (b - Z) * k) - eye - (foot - eye) * k) * .6 } bad += Math.max(0, foot - eye + .4) * .5 }
    if (!best || bad < best.bad) best = {bad, x: X, z: Z}
  }
  return best
}
const storm = g => ({x: Math.sin(g.from ?? 4.75), z: Math.cos(g.from ?? 4.75)})

// The hour of the day a take plays at: 0 morning, 1 after the first storm, 2 after the second.
const day = async (g, step) => { if (!g.world.day) return; await g.world.prepareDay(step); let i = 0; while (!g.world.day(step)) { if (++i === 600) throw new Error(`hour ${step} is not ready`); await new Promise(r => setTimeout(r)) } g.day = step }

window.takes = {
  title: {secs: 6, ready() {}, play() {}},
  out: {secs: 9, ready(g, a) { g.begin(); g.next = 1e4; g.time = 90; cast(g, [['grazer', ...out(g, 23, -9)], ['strider', ...out(g, 15, 5)]]) }, play(a, g, t, dt) {
    const door = out(g, 9), m = near(g, of(g, 'grazer'))[0]
    if (t < 2.2) return; a.go(...door); const k = ease(4, 6.4, t), f = m.a.focus; a.see(door[0] + (f.x - door[0]) * k + (1 - k) * Math.sin(g.home.heading) * 9, 33 * 0 + g.player.eye.y - .1 + (f.y - g.player.eye.y + .1) * k, door[1] + (f.z - door[1]) * k + (1 - k) * Math.cos(g.home.heading) * 9, dt, 3)
  }},
  // The curious one comes over by itself, as close as it dares, and looks.
  strider: {secs: 12, ready(g, a) { g.begin(); g.next = 1e4; g.time = 90; const m = of(g, 'strider')[0], s = g.world.sun.direction, u = Math.atan2(s.x, s.z), x = m.w.x + Math.sin(u + .9) * 11, z = m.w.z + Math.cos(u + .9) * 11; a.stand(x, z, Math.atan2(m.w.x - x, m.w.z - z)); const gap = () => Math.hypot(near(g, of(g, 'strider'))[0].w.x - x, near(g, of(g, 'strider'))[0].w.z - z); for (let i = 0; i < 60 * 30 && (i < 60 || gap() > 7); i++) run(g, a, 1 / 60, () => a.head(near(g, of(g, 'strider'))[0], 1 / 60, 4)) }, play(a, g, t, dt) {
    const m = a.star ??= near(g, of(g, 'strider'))[0]; a.head(m, dt, 3.4, .02); a.want.scan = t > 1.2 && t < 7
  }},
  herd: {secs: 10, ready(g, a) { g.begin(); g.next = 1e4; g.time = 90; cast(g, [['grazer', ...out(g, 32, 12)], ['strider', ...out(g, 50, -16)]]); run(g, a, 1)
    // Across the sun, so that it draws the backs.
    const m = of(g, 'grazer')[0], s = g.world.sun.direction, l = Math.hypot(s.x, s.z), side = Math.sign((g.home.x - m.w.x) * s.z - (g.home.z - m.w.z) * s.x) || 1, x = m.w.x + s.z / l * side * 12 - s.x / l * 5, z = m.w.z - s.x / l * side * 12 - s.z / l * 5
    a.stand(x, z, Math.atan2(m.w.x - x, m.w.z - z)); run(g, a, 1.5, () => { a.body(m, 1 / 60, 4); a.want.crouch = true }) }, play(a, g, t, dt) {
    const m = a.star ??= near(g, of(g, 'grazer').filter(m => !m.young))[0]; a.want.crouch = true; a.body(m, dt, 2.6, .3); a.want.scan = t > 1.6
  }},
  crab: {secs: 7, ready(g, a) { g.begin(); g.next = 1e4; g.time = 90; const m = of(g, 'crab')[0], x = m.w.x - 7, z = m.w.z - 5; a.stand(x, z, Math.atan2(m.w.x - x, m.w.z - z)); run(g, a, 2, () => { a.body(near(g, of(g, 'crab'))[0], 1 / 60, 4); a.want.crouch = true }) }, play(a, g, t, dt) {
    const m = a.star ??= near(g, of(g, 'crab'))[0], w = m.w, e = g.player.pos, to = Math.atan2(e.x - w.x, e.z - w.z) - .4; a.body(m, dt, 4, .1); a.go(w.x + Math.sin(to) * 4.6, w.z + Math.cos(to) * 4.6, {crouch: t < 2.6, pace: .9}); a.want.scan = t > 2
  }},
  flight: {secs: 23, ready(g, a) { g.begin(); g.time = 90; known(g, 'grazer', 'strider'); g.next = .01; run(g, a, 22)
    // Into the way of the great herd.
    const {home} = g, list = () => { const s = storm(g); return g.minds.filter(m => m.heads >= 60 && (m.w.x - home.x) * s.x + (m.w.z - home.z) * s.z > 40) }; for (let i = 0; i < 60 * 25 && !list().length; i++) run(g, a, 1 / 60)
    const s = storm(g), big = list(), side = m => (m.w.x - home.x) * s.z - (m.w.z - home.z) * s.x, mid = big.reduce((q, m) => q + side(m), 0) / Math.max(1, big.length), k = Math.max(-13, Math.min(13, mid)), x = home.x + s.x * 17 + s.z * k, z = home.z + s.z * 17 - s.x * k
    a.stand(x, z, Math.atan2(s.x, s.z)); let n = 0; const close = () => Math.min(...big.map(m => Math.hypot(m.w.x - x, m.w.z - z))); while (close() > 74 && n++ < 60 * 30) { a.clean(); a.face(Math.atan2(s.x, s.z), .05, 1 / 60, 3); g.advance(1 / 60, a.want) } a.big = big
  }, play(a, g, t, dt) {
    const s = storm(g), wall = Math.atan2(s.x, s.z), {home} = g, p = g.player.pos; if (g.shut && !a.hit && t < 1) a.want.hits.push('KeyE')
    const passed = a.big.filter(m => (m.w.x - p.x) * s.x + (m.w.z - p.z) * s.z < -3).length; if (!a.off && (passed > a.big.length * .3 || t > 13)) a.off = t
    if (!a.off) { a.face(wall + .16 * Math.sin(t * .5), .06 - .05 * ease(4, 8, t), dt, 2.4); return }
    const h = home.heading, line = (p.x - home.x) * Math.sin(h) + (p.z - home.z) * Math.cos(h), inside = g.inside > .5
    if (inside) { a.lined = true; if (line < .4 && !g.shut && !a.hit) { a.hit = 1; a.want.hits.push('KeyE') } const r = out(g, -.75), stand = g.pod.stand.heading; if (Math.hypot(r[0] - p.x, r[1] - p.z) > .25) a.go(...r); a.face(stand, .02, dt, 3.2) }
    else { const d = out(g, 5.2); if (!a.lined) a.lined = parts.Bot.prototype.walk.call(a, d[0], d[1], dt, {run: true, near: 1}); else { a.go(...out(g, -.75), {run: true}); a.face(h + Math.PI, 0, dt, 5) } }
  }},
  find: {secs: 9, ready(g, a) { g.begin(); g.next = 1e4; g.time = 90; known(g, 'grazer')
    // The best one of the first three to look at, with the sun from the side and an animal behind it if there is one.
    const lie = g.finds.list.filter(o => o.state === 'lying'), o = a.thing = lie.find(o => o.type === 'egg') ?? lie[0], s = g.world.sun.direction, u = Math.atan2(s.x, s.z), G = g.solid; let best = null
    for (const side of [1.1, -1.1, 1.6, -1.6, .7, -.7]) { const x = o.at.x + Math.sin(u + side) * 6.4, z = o.at.z + Math.cos(u + side) * 6.4; let bad = 0; for (let i = 0; i <= 12; i++) { const k = i / 12, X = x + (o.at.x - x) * k, Z = z + (o.at.z - z) * k; bad += Math.max(0, G.height(X, Z) - G.height(x, z) - 1.2 * (1 - k)) + (G.stone(X, Z) > .15 ? 1 : 0) } if (!best || bad < best.bad) best = {bad, x, z} }
    a.stand(best.x, best.z, Math.atan2(o.at.x - best.x, o.at.z - best.z)); run(g, a, 1, () => a.see(o.middle.x, o.middle.y + .5, o.middle.z, 1 / 60, 4)) }, play(a, g, t, dt) {
    const o = a.thing, p = g.player.pos, d = Math.hypot(o.at.x - p.x, o.at.z - p.z); if (o.state === 'lying') { a.see(o.middle.x, o.middle.y + .45 * (1 - ease(.5, 2.5, t)), o.middle.z, dt, 3); if (d > 1.15) a.go(o.at.x, o.at.z, {pace: Math.min(1, .3 + d / 4)}); a.want.crouch = d < 1.9; if (d < 1.35 && t > 4.2) a.want.hits.push('KeyE') }
    else { a.want.crouch = o.t < 1.2; const e = g.player.eye; if (o.t > .5) a.see(e.x + Math.sin(g.player.yaw) * 9, e.y - 1.2 + ease(.8, 3, o.t) * .9, e.z + Math.cos(g.player.yaw) * 9, dt, 1.6) }
  }},
  window: {secs: 15, ready(g, a) { g.begin(); g.time = 90; known(g, 'grazer', 'strider', 'crab'); for (const o of g.finds.list) if (o.state === 'lying') { g.finds.set(o); o.goal.t = 9 } g.next = .01; run(g, a, 2); g.shut || g.toggleDoor(); run(g, a, 58, () => a.face(g.pod.stand.heading, 0, 1 / 60, 3)); for (let i = 0; i < 60 * 40 && !g.passers.length; i++) { a.clean(); a.face(g.pod.stand.heading, 0, 1 / 60, 3); g.advance(1 / 60, a.want) } run(g, a, 1.5, () => a.face(g.pod.stand.heading, 0, 1 / 60, 3)) }, play(a, g, t, dt) {
    const o = g.passers[0], h = g.pod.stand.heading; if (!o) { a.face(h, .02, dt, 2.4); return } const f = o.a.focus, e = g.player.eye, yaw = Math.atan2(f.x - e.x, f.z - e.z), off = wrap(yaw - h), seen = Math.abs(off) < .85
    a.face(h + Math.max(-.5, Math.min(.5, off)), t < 2.6 ? -.30 + .33 * ease(.9, 2.6, t) : seen ? Math.max(.02, Math.min(.2, Math.atan2(f.y - e.y, Math.hypot(f.x - e.x, f.z - e.z)))) : .03, dt, 2.2); a.want.scan = seen && t > 3
  }},
  charge: {secs: 10, async ready(g, a) { await day(g, 1); g.begin(); g.next = 1e4; g.time = 90; g.storms = 1; g.wave = 1; known(g, 'grazer', 'strider', 'crab', 'giant'); const [x, z] = out(g, 26, 6); cast(g, [['hexer', x, z], ['runner', ...out(g, 44, -16)]]); const m = of(g, 'hexer')[0]; a.star = m; m.w.free = true; const v = view(g, m.w.x, m.w.z, 9.5, 1.9); a.stand(v.x, v.z, Math.atan2(m.w.x - v.x, m.w.z - v.z)); run(g, a, 1, () => a.body(m, 1 / 60, 4)) }, play(a, g, t, dt) {
    const m = a.star; a.head(m, dt, 3.4, -.15); a.want.scan = t > .8 && t < 6 && m.do !== 'charge'; if (m.do === 'charge') { a.want.x = 1; a.want.z = -.3; a.ran ??= t } else if (m.do !== 'warn' && !a.ran) a.want.z = .55; else if (a.ran && t < a.ran + 4) a.want.z = -.6
  }},
  giant: {secs: 12, async ready(g, a) { await day(g, 2); g.begin(); g.next = 1e4; g.time = 90; g.storms = 2; g.wave = 2; known(g, 'grazer', 'strider', 'crab', 'giant', 'hexer', 'runner'); cast(g, [['giant', ...out(g, 34, -4)], ['grazer', ...out(g, 52, 14)]]); const m = of(g, 'giant')[0], w = m.w; run(g, a, 3); const s = Math.sin(w.yaw), c = Math.cos(w.yaw); a.stand(w.x + s * 21 + c * 6.5, w.z + c * 21 - s * 6.5, w.yaw + Math.PI); run(g, a, .6, () => a.head(m, 1 / 60, 8)) }, play(a, g, t, dt) {
    const m = a.star ??= of(g, 'giant')[0], h = m.w.head.base, f = m.a.focus, k = ease(6, 11, t); a.see(h.x + (f.x - h.x) * k, h.y + (f.y - h.y - 1.5) * k, h.z + (f.z - h.z) * k, dt, 1.8)
  }},
  file: {secs: 14, async ready(g, a) { await day(g, 2); g.begin(); g.next = 1e4; g.time = 90; g.storms = 2; g.wave = 2; known(g, 'grazer', 'strider', 'crab', 'giant', 'hexer', 'runner', 'crawler'); cast(g, [['strand', ...out(g, 28, 4)]]); run(g, a, 2); const m = of(g, 'strand')[0], w = m.w, s = Math.sin(w.yaw), c = Math.cos(w.yaw), v = view(g, w.x + s * 5, w.z + c * 5, 6.5, 1.9, [[w.x, w.z], [w.x + s * 9, w.z + c * 9]]); a.stand(v.x, v.z, Math.atan2(w.x - v.x, w.z - v.z)); run(g, a, .8, () => a.body(m, 1 / 60, 8)) }, play(a, g, t, dt) {
    const m = a.star ??= of(g, 'strand')[0]; a.body(m, dt, 2.2); a.want.scan = t > 1 && t < 10; if (t > 11 && !a.open) { a.open = true; a.want.hits.push('Tab') }
  }}
}
window.film = {
  // Opens a take and returns how long it is.
  async open(name) { const g = game(); await g.prepare(0); await g.prepare(1); await g.prepare(2); await new Promise(r => setTimeout(r, 500)); g.ready = true; for (let i = 0; i < 150; i++) g.advance(1 / 60, null); this.a = new Actor(g); this.take = takes[name]; await this.take.ready(g, this.a); if (name !== 'find') { g.told.add('ticks'); g.hud.news.say('') } return this.take.secs },
  // One pass: the sound card waits at every picture until the picture has been taken.
  // `only`: the spans of seconds that are wanted; elsewhere the game plays on without being drawn.
  async roll(fps, only = null, lead = 1) {
    const g = game(), {a, take} = this, rate = 48000, all = take.secs + lead, c = new OfflineAudioContext(2, Math.round(rate * all), rate), gain = c.createGain(); gain.connect(c.destination); const steps = new parts.Sound(c, gain); steps.wind(0, .05); g.sounds = {c, out: gain, steps, voices: new parts.Voices(c, steps.out)}; parts.storm.sound(c, steps.out); parts.pod.sound(c, steps.out); parts.tool.sound(c, steps.out)
    const sub = Math.max(1, Math.round(60 / fps)), dt = 1 / fps / sub, pictures = Math.round(take.secs * fps), first = Math.round(lead * fps); let n = 0, t = 0, broken = null
    const tick = async () => {
      if (n < first) { if (n === 0) this.held = true; g.sounds.steps.update?.(0) }
      else { for (let i = 0; i < sub; i++) { a.clean(); take.play(a, g, t, dt); g.advance(dt, a.want); t += dt } const at = (n - first) / fps, soon = !only || only.some(([from, to]) => at > from - .35 && at < to + .35), now = !only || only.some(([from, to]) => at > from - .05 && at < to + .3); if (soon) delete g.world.render; else g.world.render = () => {}; g.draw(1 / fps); await shoot(n - first, !now) }
      n++; if (n < first + pictures) c.suspend(n / fps).then(tick2, () => {}); c.resume()
    }, tick2 = () => tick().catch(e => { broken = String(e.stack ?? e); c.resume() })
    c.suspend(0).then(tick2); const b = await c.startRendering(); if (broken) throw new Error(broken)
    const l = b.getChannelData(0), r = b.getChannelData(1), from = Math.round(lead * rate), o = new Int16Array((b.length - from) * 2); let top = 0; for (let i = from; i < b.length; i++) { top = Math.max(top, Math.abs(l[i]), Math.abs(r[i])); o[(i - from) * 2] = Math.max(-1, Math.min(1, l[i])) * 32767; o[(i - from) * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767 }
    const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return {pcm: btoa(s), top}
  }
}
