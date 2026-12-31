import * as T from 'three'
import {Nursery, Creature} from './animal/creature.js'
import {Pilot, clear} from './animal/pilot.js'
import {Reel} from './film/reel.js'
import {Chase} from './camera.js'
import {clamp} from './animal/random.js'

const ask = new URLSearchParams(location.search), film = ask.has('film'), plain = ask.has('plain')
const canvas = document.querySelector('#view'), card = document.querySelector('#card'), keys = document.querySelector('#keys'), veil = document.querySelector('#veil'), bar = document.querySelector('#bar')
if (film) document.body.classList.add('film')
const renderer = new T.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: film, powerPreference: 'high-performance'})
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.setPixelRatio(film ? +(ask.get('dpr') ?? 1) : Math.min(devicePixelRatio, 2))
const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, .05, 4000)
const parts = plain ? await import('./animal/standin.js') : {...await import('./parts.js')}
const world = await parts.createWorld({renderer, scene, camera, onProgress(p) { if (bar) bar.style.transform = `scaleX(${p * .8})` }}), {ground} = world
const nursery = new Nursery({plain}), chase = new Chase(camera, ground), animals = []
let now = null, seed = +(ask.get('seed') ?? 9), pilot = null, hands = 0, next = null
const held = new Set(), jump = new T.Vector3(), motion = {springs: []}

function size() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() }
addEventListener('resize', size); size()

const make = (grown, place) => { const a = new Creature(grown, {ground, scene, place, skin: parts.createSkin({plan: grown.plan, light: world.light, renderer, laid: grown.laid})}); a.pilot = new Pilot(a.walker, ground, grown.plan.seed); return a }
const add = (grown, place) => { const a = make(grown, place); animals.push(a); return a }
const start = ground.starts?.[0] ?? {x: 0, z: 0, heading: 0}

// The new one is met a little further on, outside the picture. The camera travels to it, nothing pops.
const eyeTo = new T.Vector3(), looks = new T.Vector3()
const seen = (x, y, z, r) => { camera.getWorldDirection(looks); eyeTo.set(x, y, z).sub(camera.position); const d = eyeTo.length(); return d < r * 2 || eyeTo.angleTo(looks) < Math.atan(Math.tan(camera.fov * Math.PI / 360) * Math.max(1, camera.aspect) * 1.1) + Math.atan(r / d) }
function meeting(plan, size) {
  let best = null
  for (let i = 0; i < 160; i++) {
    const p = ground.path ? ground.path(i / 160, {x: 0, z: 0}) : {x: Math.sin(i) * 20, z: Math.cos(i * 1.7) * 20}, q = ground.path ? ground.path(i / 160 + .01, {x: 0, z: 0}) : {x: 0, z: 0}, away = Math.hypot(p.x - now.walker.x, p.z - now.walker.z), want = now.size * .8 + size + 6 + plan.height
    let cost = Math.abs(away - want) / want + (seen(p.x, ground.height(p.x, p.z) + plan.height * .6, p.z, size) ? 3 : 0)
    for (const a of animals) { const d = Math.hypot(a.walker.x - p.x, a.walker.z - p.z) - a.size - size; if (d < 1) cost += 4 }
    if (ground.stone) for (let k = 0; k < 8; k++) cost += Math.max(0, ground.stone(p.x + Math.sin(k * .785) * size * .7, p.z + Math.cos(k * .785) * size * .7) / plan.height - .15)
    if (!best || cost < best.cost) best = {cost, x: p.x, z: p.z, heading: Math.atan2(q.x - p.x, q.z - p.z)}
  }
  return best
}
const reachOf = p => (p.gap * (p.pairs - 1) + p.front + p.rear + p.neck.length + p.head.length + p.tail.length * .5) * .5 + p.height * .35
async function meet(wish = {}, n = ++seed) {
  if (meet.busy) return; meet.busy = true; wait(true)
  const grown = !wish.form && next?.seed === n ? await next.job : await nursery.grow(n, wish), {plan} = grown
  const place = now ? meeting(plan, reachOf(plan)) : start, a = make(grown, place); a.group.visible = false; a.walker.want.speed = plan.walk
  // Its materials are made ready before it is shown, so no picture has to wait for them.
  await renderer.compileAsync(scene, camera); animals.push(a); a.group.visible = true; now = a; pilot = a.pilot; hands = 0; wait(false); label(a)
  next = {seed: seed + 1, job: nursery.grow(seed + 1)}; meet.busy = false
  return a
}
// Those met before wander on, and are let go once nobody sees them.
function tidy() {
  if (animals.length < 4) return
  let out = animals.find(a => a !== now && !seen(a.focus.x, a.focus.y, a.focus.z, a.size)); if (!out && animals.length > 6) out = animals.find(a => a !== now)
  if (out) { animals.splice(animals.indexOf(out), 1); out.dispose() }
}
// Animals keep out of each other's way.
function apart(a) {
  const w = a.walker, s = Math.sin(w.yaw), c = Math.cos(w.yaw)
  for (const o of animals) {
    if (o === a) continue
    const dx = o.focus.x - a.focus.x, dz = o.focus.z - a.focus.z, ahead = dx * s + dz * c, left = dx * c - dz * s, room = (a.size + o.size) * .75 + 1
    if (ahead < 0 || Math.hypot(dx, dz) > room + w.v * 1.5) continue
    const near = clamp(1.6 - Math.hypot(dx, dz) / room, 0, 1), side = Math.abs(left) < .2 ? (a.plan.seed % 2 ? 1 : -1) : -Math.sign(left)
    w.want.turn = clamp(w.want.turn + side * near * 1.6, -1, 1); if (o.size > a.size * .6 || near < .5) w.want.speed *= 1 - near * .45
  }
}

// ---- words ----
function spring(el, from, to, done) { // a spring for every change of the text
  let x = 0, v = 0, last = performance.now(); const step = t => { const dt = Math.min(.03, (t - last) / 1000); last = t; v += (170 * (1 - x) - 22 * v) * dt; x += v * dt; el.style.opacity = clamp(from.o + (to.o - from.o) * x, 0, 1); el.style.transform = `translateY(${from.y + (to.y - from.y) * x}px)`; if (Math.abs(1 - x) + Math.abs(v) > .004) requestAnimationFrame(step); else done?.() }; requestAnimationFrame(step)
}
const count = ['', '', 'Two', '', 'Four', '', 'Six', '', 'Eight']
let late = 0
function wait(on) { clearTimeout(late); if (on && !film && card.children.length) late = setTimeout(() => say('Growing the next one', 'New body, new legs, new hide'), 280) }
function label({plan}) { const kg = plan.mass; if (!film) say(plan.name, `${count[plan.legs]} legs, ${plan.height.toFixed(plan.height < 1 ? 2 : 1)} m at the hip, ${kg > 1500 ? (kg / 1000).toFixed(1) + ' t' : Math.round(kg) + ' kg'}`) }
function say(title, line) {
  for (const o of [...card.children]) spring(o, {o: 1, y: 0}, {o: 0, y: -10}, () => o.remove())
  const d = document.createElement('div'), h = document.createElement('h1'), p = document.createElement('p'); h.textContent = title; p.textContent = line; d.append(h, p); d.style.opacity = 0; card.append(d); spring(d, {o: 0, y: 12}, {o: 1, y: 0})
}
const forms = {Digit2: ['strider'], Digit4: ['runner', 'grazer', 'crawler'], Digit6: ['hexer', 'skink'], Digit8: ['strand', 'crab']}, withLegs = k => meet({form: forms[k][(seed + 1) % forms[k].length]})
const buttons = [['New animal', 'Space', () => meet()], ['2 legs', '2', () => withLegs('Digit2')], ['4 legs', '4', () => withLegs('Digit4')], ['6 legs', '6', () => withLegs('Digit6')], ['8 legs', '8', () => withLegs('Digit8')], ['Giant', 'G', () => meet({form: 'giant'})], ['Walk', 'W', 'KeyW'], ['Run', 'Shift', 'ShiftLeft'], ['Left', 'A', 'KeyA'], ['Right', 'D', 'KeyD']]
for (const [text, key, act] of buttons) { const b = document.createElement('button'), k = document.createElement('kbd'); b.type = 'button'; b.textContent = text; k.textContent = key; b.append(k); if (typeof act === 'function') b.onclick = act; else { b.onpointerdown = e => { b.setPointerCapture(e.pointerId); held.add(act) }; b.onpointerup = b.onpointercancel = () => held.delete(act) } keys.append(b) }

addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  held.add(e.code); if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return }
  if (e.code === 'Space') { e.preventDefault(); document.activeElement?.blur?.(); meet() } else if (e.code === 'KeyG') meet({form: 'giant'}); else if (forms[e.code]) withLegs(e.code); else if (e.code === 'KeyH') document.body.classList.toggle('quiet')
})
addEventListener('keyup', e => held.delete(e.code)); addEventListener('blur', () => held.clear())
const touch = new Map(); let pinch = 0
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); touch.set(e.pointerId, [e.clientX, e.clientY]) })
canvas.addEventListener('pointermove', e => { const o = touch.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1]; touch.set(e.pointerId, [e.clientX, e.clientY]); if (touch.size === 1) chase.drag(dx, dy); else if (touch.size === 2) { const [a, b] = [...touch.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) chase.zoom(pinch / d); pinch = d } })
for (const n of ['pointerup', 'pointercancel']) canvas.addEventListener(n, e => { touch.delete(e.pointerId); pinch = 0 })
canvas.addEventListener('wheel', e => { e.preventDefault(); chase.zoom(Math.exp(clamp(e.deltaY, -60, 60) * .004)) }, {passive: false})

function steer(dt) {
  const w = now.walker, p = now.plan, on = c => c.some(k => held.has(k)), go = on(['KeyW', 'ArrowUp']), run = on(['ShiftLeft', 'ShiftRight']), left = on(['KeyA', 'ArrowLeft']), right = on(['KeyD', 'ArrowRight']), stop = on(['KeyS', 'ArrowDown'])
  if (go || run || left || right || stop) hands = 7
  hands = Math.max(0, hands - dt)
  if (!hands) return pilot.update(dt)
  w.want.speed = stop ? 0 : run ? p.top : go ? p.walk : left || right ? w.want.speed : 0; w.want.turn = clear(w, ground, (left ? 1 : 0) - (right ? 1 : 0))
}
function advance(dt) {
  for (const a of animals) { if (a === now) { if (!film) steer(dt) } else a.pilot.update(dt); if (!film && (a !== now || !hands)) apart(a); a.update(dt, world) }
  if (!film) tidy()
}
function draw(dt) {
  let r = now.size * 1.15; for (const a of animals) { const d = a.focus.distanceTo(now.focus) + a.size; if (d < Math.max(now.size * 3, 14)) r = Math.max(r, d) }
  world.update(dt, camera, now.focus, r); if (world.render) world.render(); else renderer.render(scene, camera) }

if (film) {
  // Pictures on demand: the clock only moves when a script moves it.
  window.film = {
    T, scene, camera, renderer, world, ground, animals, nursery, chase, get now() { return now },
    async grow(n, wish, place) { const g = await nursery.grow(n, wish); const a = add(g, place ?? start); now = a; return {name: a.plan.name, form: a.plan.form, height: a.plan.height, size: a.size, walk: a.plan.walk, trot: a.plan.trot, top: a.plan.top, kind: a.plan.skin.kind} },
    put(g, place) { const a = add(g, place); now ??= a; return a }, focusOn(a) { now = a },
    clear() { while (animals.length) animals.shift().dispose(); now = null },
    advance, draw, look(eye, at, fov = 30) { camera.fov = fov; camera.position.set(...eye); camera.lookAt(...at); camera.near = .02; camera.updateProjectionMatrix(); camera.updateMatrixWorld() }
  }
  window.film.reel = new Reel(window.film, clamp)
  window.ready = true
} else {
  await meet({}, seed); if (bar) bar.style.transform = 'scaleX(1)'
  advance(1 / 60); chase.update(1 / 60, now.focus, now.size); draw(1 / 60); veil.classList.add('gone'); window.ready = true; window.live = {animals, camera, ground, get now() { return now }}
  let last = performance.now()
  renderer.setAnimationLoop(t => { const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t; advance(dt); chase.update(dt, now.focus, now.size); draw(dt) })
}
void jump; void motion
