// The words on the screen. Every change comes and goes on a spring, driven by the game's own clock.
import {clamp} from '../animal/random.js'
const $ = s => document.querySelector(s)

// Something that is there or not, and moves a little when it comes and goes.
export class Show {
  constructor(el, {y = 10, x = 0, k = 150, on = false} = {}) { this.el = el; this.y = y; this.dx = x; this.k = k; this.on = on; this.v = 0; this.a = on ? 1 : 0; this.last = -1; this.set(on); this.paint() }
  set(on) { this.on = !!on; const p = on ? '' : 'none'; if (this.el.style.pointerEvents !== p) this.el.style.pointerEvents = p; return this }
  update(dt) {
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, c = 1.75 * Math.sqrt(this.k); for (let i = 0; i < n; i++) { this.v += (this.k * ((this.on ? 1 : 0) - this.a) - c * this.v) * h; this.a += this.v * h }
    if (!this.on && this.a < .002 && Math.abs(this.v) < .02) this.a = this.v = 0
    this.paint()
  }
  paint() { if (Math.abs(this.a - this.last) < 5e-4 && this.a !== 0) return; if (this.a === this.last) return; this.last = this.a; const s = this.el.style; s.opacity = clamp(this.a, 0, 1).toFixed(3); s.transform = `translate(${((1 - this.a) * this.dx).toFixed(2)}px, ${((1 - this.a) * this.y).toFixed(2)}px)`; s.visibility = this.a > .002 ? 'visible' : 'hidden' }
}
// Words that change: the old ones leave, then the new ones come.
export class Words {
  constructor(el, options) { this.el = el; this.options = options; this.key = ''; this.list = [] }
  say(html, key = html) {
    if (key === this.key) { const top = this.list.at(-1); if (top && html && top.html !== html) { top.html = html; top.el.innerHTML = html } return }
    this.key = key; for (const s of this.list) s.set(false); if (!html) return
    const d = document.createElement('div'); d.innerHTML = html; this.el.append(d); const s = new Show(d, this.options); s.html = html; s.wait = this.list.length ? .13 : 0; s.set(true); this.list.push(s)
  }
  update(dt) { for (const s of this.list) if (s.wait > 0) s.wait -= dt; else s.update(dt); const gone = this.list.filter(s => !s.on && s.a === 0); for (const s of gone) s.el.remove(); if (gone.length) this.list = this.list.filter(s => s.on || s.a !== 0) }
}

const key = k => `<kbd>${k}</kbd>`
export class Hud {
  constructor(touch) {
    this.touch = touch; this.root = $('#hud'); this.all = new Show(this.root, {y: 0}); this.tag = new Words($('#tag'), {y: 6}); this.hint = new Words($('#hint'), {y: 10}); this.news = new Words($('#news'), {y: -10}); this.count = new Words($('#count'), {y: 8})
    this.dot = $('#dot'); this.ring = 0; this.vRing = 0; this.line = new Show($('#line'), {y: 0}); this.bar = $('#line circle:last-child'); this.pod = new Show($('#pod'), {y: 0}); this.podText = $('#pod span'); this.podArrow = $('#pod i'); this.found = new Show($('#found'), {y: 0, x: 40, k: 110}); this.guide = new Show($('#guide'), {y: 18}); this.title = new Show($('#title'), {y: 16}); this.end = new Show($('#end'), {y: 18}); this.pause = new Show($('#pause'), {y: 10}); this.pads = new Show($('#pads'), {y: 12})
    this.dark = $('#dark'); this.black = $('#black'); this.shows = [this.all, this.line, this.pod, this.found, this.guide, this.title, this.end, this.pause, this.pads]; this.words = [this.tag, this.hint, this.news, this.count]; this.cell = []; this.foundFor = 0; this.newsFor = 0
  }
  key(name, touch) { return this.touch ? `<b>${touch}</b>` : key(name) }
  // `aim`: {name, line, share, close} or null
  aim(aim) { const words = aim && !aim.quiet; this.tag.say(words ? `<b>${aim.name}</b><p>${aim.line}</p>` : '', words ? aim.key : ''); this.wantRing = aim ? aim.close ? 1 : .55 : 0; this.line.set(aim && aim.share > 0); if (aim?.share > 0) this.bar.style.strokeDashoffset = (100 - aim.share * 100).toFixed(2) }
  tell(html, secs = 5) { this.news.say(html); this.newsFor = secs }
  marker(show, x, y, text, angle) { this.pod.set(show); if (!show) return; const s = $('#pod').style; s.left = (x * 100).toFixed(2) + '%'; s.top = (y * 100).toFixed(2) + '%'; if (this.podText.textContent !== text) this.podText.textContent = text; this.podArrow.style.transform = `rotate(${angle.toFixed(3)}rad)`; }
  card(kind, page, facts) { const f = $('#found'); f.replaceChildren(page, Object.assign(document.createElement('div'), {innerHTML: `<h2>${kind.name}</h2><p>${facts}</p><p class="mood">${kind.mood}</p>`})); this.found.a = 0; this.found.v = 0; this.found.last = -1; this.foundFor = 8 }
  // The eight pages of the guide.
  book(species, found, stored, words, finds) {
    const box = $('#pages'); if (!this.cell.length) for (const s of species) { const c = document.createElement('article'); c.append(document.createElement('figure'), document.createElement('div')); box.append(c); this.cell.push({el: c, state: ''}) }
    species.forEach((s, i) => {
      const c = this.cell[i], state = found.has(s) ? stored.has(s) ? 'stored' : 'carried' : 'missing', thing = finds?.of(s), own = finds?.has(s), all = state + (own ? '+' : ''); if (c.state === all) return; c.state = all; const line = own ? `<p class="mood">${thing.name} found${state === 'missing' ? ', so the scanner reads it twice as fast' : ''}.</p>` : ''; c.el.className = state; const [fig, text] = c.el.children
      if (state === 'missing') { fig.replaceChildren(); text.innerHTML = `<h3>Not met yet</h3><p>${['Feeds near the pod', 'Comes after the first storm', 'Only seen when a storm drives it here'][s.wave]}</p>${line}` } else { const page = found.get(s).page; if (page && !fig.contains(page)) { const copy = document.createElement('canvas'); copy.width = page.width; copy.height = page.height; copy.getContext('2d').drawImage(page, 0, 0); fig.replaceChildren(copy) } text.innerHTML = `<h3>${s.name}</h3><p>${words(s)}</p><p class="mood">${state === 'stored' ? s.mood : 'Bring it to the pod to keep it.'}</p>${line}` }
    })
    $('#pagesof').textContent = `${found.size} of ${species.length} kinds, ${stored.size} stored in the pod${finds?.carried + finds?.kept ? `, ${finds.carried + finds.kept} thing${finds.carried + finds.kept > 1 ? 's' : ''} from the sand` : ''}`
  }
  forget() { this.cell = []; $('#pages').replaceChildren() }
  update(dt) {
    if (this.foundFor > 0) { this.foundFor -= dt; this.found.set(this.foundFor > 0) }
    if (this.newsFor > 0) { this.newsFor -= dt; if (this.newsFor <= 0) this.news.say('') }
    this.vRing += (260 * ((this.wantRing ?? 0) - this.ring) - 26 * this.vRing) * dt; this.ring += this.vRing * dt; const r = 4 + this.ring * 20
    this.dot.style.width = this.dot.style.height = r.toFixed(1) + 'px'; this.dot.style.backgroundColor = `rgba(255, 246, 232, ${(.85 * clamp(1 - this.ring * 1.6, 0, 1)).toFixed(3)})`; this.dot.style.borderColor = `rgba(255, 246, 232, ${clamp(this.ring * 1.2, 0, .8).toFixed(3)})`
    for (const s of this.shows) s.update(dt); for (const w of this.words) w.update(dt)
  }
  shade(faint, black) { this.dark.style.opacity = clamp(faint, 0, 1).toFixed(3); this.black.style.opacity = clamp(black, 0, 1).toFixed(3) }
}
