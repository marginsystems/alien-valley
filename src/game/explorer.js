// The panel about oneself: the figure as the others see it, the colours of its suit, the name the arcade knows, and what one has done.
import * as T from 'three'
import {onPaper} from './plate.js'
import {far, PATCHES, SUITS, TRIMS, VISORS} from './profile.js'
import {patches} from '../people/patches.js'
const $ = s => document.querySelector(s), W = 360, H = 520, CLOTH = [42, 38, 34], LIGHT = [216, 205, 184]
const NAMES = {suits: ['Sand', 'Clay', 'Ochre', 'Rust', 'Moss', 'Slate', 'Brick', 'Coal'], trims: ['Burnt orange', 'Brass', 'Dark red', 'Pine', 'Steel blue', 'Cream', 'Umber', 'Black'], visors: ['Gold', 'Copper', 'Silver', 'Smoke'], patches: ['Hills', 'Grazer', 'Compass', 'Spiral', 'Dunes', 'Leaf', 'Footprint', 'Two moons']}
const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))

export class Explorer {
  constructor(o) {
    Object.assign(this, o); this.on = false; this.one = null; this.turn = .5; this.canvas = $('#figure').getContext('2d'); this.spot = null
    const {look} = this.profile; this.rows = [this.row('suits', 'suit', SUITS), this.row('trims', 'trim', TRIMS), this.row('visors', 'visor', VISORS), this.row('patches', 'patch', Array.from({length: PATCHES}, (_, i) => i))]; this.emblems(look.trim)
    $('#me').onclick = $('#me2').onclick = e => this.show(true, e.currentTarget); $('#closeSelf').onclick = () => this.show(false); $('#self').addEventListener('keydown', e => { if (e.code === 'Escape') { e.preventDefault(); this.show(false) } })
    $('#signin').onclick = () => { this.profile.save(); parent.postMessage({owa: 'account', action: 'signin'}, '*') }
  }
  // One row of colours or signs, of which exactly one is worn. Arrow keys go along it.
  row(id, key, list) {
    const box = $('#' + id), {profile} = this; box.setAttribute('role', 'radiogroup'); const all = list.map((v, i) => {
      const b = document.createElement('button'); b.type = 'button'; b.setAttribute('role', 'radio'); b.setAttribute('aria-label', NAMES[id][i]); if (typeof v === 'string') b.style.setProperty('--c', v); else b.append(Object.assign(document.createElement('canvas'), {width: 76, height: 76})); b.onclick = () => pick(i); box.append(b); return b
    }), mark = () => all.forEach((b, i) => { const on = list[i] === profile.look[key]; b.setAttribute('aria-checked', on); b.tabIndex = on ? 0 : -1 })
    const pick = i => { profile.look = {...profile.look, [key]: list[i]}; mark(); all[i].focus(); if (key === 'trim') this.emblems(list[i]); profile.save(); this.one?.set({look: profile.look}); this.changed(profile.look) }
    box.addEventListener('keydown', e => { const d = {ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1}[e.code]; if (!d) return; e.preventDefault(); pick((list.indexOf(profile.look[key]) + d + list.length) % list.length) }); mark(); return all
  }
  // The signs are kept as three masks: light parts, parts in the colour of the trim, cloth.
  emblems(trim) {
    const sheet = patches().image, s = sheet.width / 4, t = rgb(trim); this.rows[3].forEach((b, i) => {
      const c = b.firstChild, g = c.getContext('2d', {willReadFrequently: true}); g.clearRect(0, 0, 76, 76); g.drawImage(sheet, s * (i % 4), s * (i >> 2), s, s, 0, 0, 76, 76); const p = g.getImageData(0, 0, 76, 76), d = p.data
      for (let k = 0; k < d.length; k += 4) { const [r, q, z] = [d[k] / 255, d[k + 1] / 255, d[k + 2] / 255]; for (let n = 0; n < 3; n++) d[k + n] = CLOTH[n] * (1 - Math.min(1, r + q)) + LIGHT[n] * r + t[n] * q; d[k + 3] = Math.max(r, q, z) * 255 } g.putImageData(p, 0, 0)
    })
  }
  // `arcade`: the page runs on the arcade, so there is something to sign in to.
  who(arcade) { const {name, guest} = this.profile, known = arcade && !!name; $('#whoName').textContent = name || 'Explorer'; $('#whoLine').textContent = !known ? 'Kept on this device.' : guest ? 'You play as a guest. Sign in to keep your explorer and your guide on every device.' : 'Saved to your Open Web Arcade account.'; $('#signin').style.display = known && guest ? '' : 'none' }
  tell() {
    const p = this.profile, kinds = Object.values(this.kept).reduce((a, b) => a + b, 0), valleys = this.valleys(); $('#log').replaceChildren(...[['Kinds in the guide', kinds], ['Valleys', valleys], ['See-through kinds', p.veiled.length], ['Storms', p.storms], ['Walked', far(p.walked)], ['Driven', far(p.driven)]].map(([t, v]) => { const d = document.createElement('div'); d.innerHTML = `<dt>${t}</dt><dd>${v}</dd>`; return d }))
  }
  show(on, from) {
    if (this.on === on) return; this.on = on; const {hud} = this, g = this.game(); g.dressing = on; hud.self.set(on); if (on) { this.back = from; this.open(true); this.tell(); hud.pause.set(false); setTimeout(() => $('#closeSelf').focus({preventScroll: true}), 60) } else { this.profile.save(); if (g.resting) hud.pause.set(true); setTimeout(() => this.back?.focus({preventScroll: true}), 60) }
  }
  update(dt) {
    const g = this.game(), p = this.profile, n = this.net.others.length; if (this.last !== g) { this.last = g; this.storms = g.storms } if (g.storms > this.storms) { if (g.state !== 'title') p.storms += g.storms - this.storms; this.storms = g.storms }
    const line = n ? `${n === 1 ? 'One other explorer is' : `${n} other explorers are`} in this valley now.` : ''; if (this.line !== line) { this.line = line; $('#here').textContent = line }
    if (this.on || this.hudUp) this.paint(dt); this.hudUp = this.hud.self.a > .01
  }
  // The figure on paper, turning slowly. Drawn with the valley's light, into the picture that is drawn over in the same moment.
  pose(dt = 1 / 60) {
    if (!this.people) return null; const {world} = this, g = this.game(); this.spot ??= {x: g.home.x + Math.sin(g.home.heading) * 9, z: g.home.z + Math.cos(g.home.heading) * 9}; const {x, z} = this.spot, y = world.ground.height(x, z); this.turn += dt * .35
    this.one ??= this.people.add({name: '', look: this.profile.look, close: true}); this.one.update(dt, {x, y, z, yaw: this.turn, pitch: 0, vx: 0, vz: 0, crouch: 0, air: false, scan: false, seat: null}); return {x, y, z}
  }
  paint(dt) {
    const at = this.pose(dt); if (!at) return; const {world, scene, renderer} = this, {x, y, z} = at, sun = world.sun.direction, a = Math.atan2(sun.x, sun.z) + .55, view = this.view ??= new T.PerspectiveCamera(20, W / H, .1, 60)
    view.position.set(x + Math.sin(a) * 6.4, y + 1.35, z + Math.cos(a) * 6.4); view.lookAt(x, y + .98, z); view.updateMatrixWorld(); this.one.group.visible = true; const q = new T.Vector3(x, y, z).project(view)
    const page = onPaper({renderer, scene, only: this.one.group, camera: view, draw: c => renderer.render(scene, c), W, H, foot: .5 - q.y / 2, wide: .42}); this.one.group.visible = false; this.canvas.drawImage(page, 0, 0)
  }
}
