import * as T from 'three'
import {Nursery, Creature} from './animal/creature.js'
import {Pilot, clear} from './animal/pilot.js'
import {Reel} from './film/reel.js'
import {Chase} from './camera.js'
import {clamp} from './animal/random.js'

const ask = new URLSearchParams(location.search), film = ask.has('film'), plain = ask.has('plain')
const canvas = document.querySelector('#view'), card = document.querySelector('#card'), keys = document.querySelector('#keys'), veil = document.querySelector('#veil')
if (film) document.body.classList.add('film')
const renderer = new T.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: film, powerPreference: 'high-performance'})
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap; renderer.setPixelRatio(film ? +(ask.get('dpr') ?? 1) : Math.min(devicePixelRatio, 2))
const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, .05, 4000)
const parts = plain ? await import('./animal/standin.js') : {...await import('./parts.js')}
const world = await parts.createWorld({renderer, scene, camera, onProgress() {}}), {ground} = world
const nursery = new Nursery({plain}), chase = new Chase(camera, ground), animals = []
let now = null, seed = +(ask.get('seed') ?? 9), pilot = null, hands = 0, next = null
const held = new Set(), jump = new T.Vector3(), motion = {springs: []}

function size() { renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() }
addEventListener('resize', size); size()

const add = (grown, place) => { const a = new Creature(grown, {ground, scene, place, skin: parts.createSkin({plan: grown.plan, light: world.light, renderer, laid: grown.laid})}); a.pilot = new Pilot(a.walker, ground, grown.plan.seed); animals.push(a); return a }
const start = ground.starts?.[0] ?? {x: 0, z: 0, heading: 0}

// The new one is met a little further on. The camera travels, nothing pops.
async function meet(wish = {}, n = ++seed) {
  if (meet.busy) return; meet.busy = true
  const grown = !wish.form && !wish.legs && next?.seed === n ? await next.job : await nursery.grow(n, wish), {plan} = grown
  let place = start
  if (now) { // off to the side of the picture, on free ground, heading across it
    const w = now.walker, gap = now.size + plan.height * 3 + 5, a = Math.atan2(camera.position.x - now.focus.x, camera.position.z - now.focus.z) + (n % 2 ? 1 : -1) * 1.9
    let x = w.x + Math.sin(a) * gap, z = w.z + Math.cos(a) * gap; const m = ground.half * .75; if (Math.abs(x) > m || Math.abs(z) > m) { x *= .6; z *= .6 }
    place = {x, z, heading: Math.atan2(-x, -z) + (n % 2 ? .6 : -.6)}
  }
  const a = add(grown, place); now = a; pilot = a.pilot; label(a)
  while (animals.length > 3) animals.shift().dispose()
  next = {seed: seed + 1, job: nursery.grow(seed + 1)}; meet.busy = false
  return a
}

// ---- words ----
function spring(el, from, to, done) { // a spring for every change of the text
  let x = 0, v = 0, last = performance.now(); const step = t => { const dt = Math.min(.03, (t - last) / 1000); last = t; v += (170 * (1 - x) - 22 * v) * dt; x += v * dt; el.style.opacity = clamp(from.o + (to.o - from.o) * x, 0, 1); el.style.transform = `translateY(${from.y + (to.y - from.y) * x}px)`; if (Math.abs(1 - x) + Math.abs(v) > .004) requestAnimationFrame(step); else done?.() }; requestAnimationFrame(step)
}
const count = ['', '', 'Two', '', 'Four', '', 'Six', '', 'Eight']
function label({plan}) {
  if (film) return
  for (const o of [...card.children]) spring(o, {o: 1, y: 0}, {o: 0, y: -10}, () => o.remove())
  const d = document.createElement('div'), h = document.createElement('h1'), p = document.createElement('p'); h.textContent = plan.name; const kg = plan.mass
  p.textContent = `${count[plan.legs]} legs, ${plan.height.toFixed(plan.height < 1 ? 2 : 1)} m at the hip, ${kg > 1500 ? (kg / 1000).toFixed(1) + ' t' : Math.round(kg) + ' kg'}`; d.append(h, p); d.style.opacity = 0; card.append(d); spring(d, {o: 0, y: 12}, {o: 1, y: 0})
}
const buttons = [['New animal', 'Space', () => meet()], ['Giant', 'G', () => meet({form: 'giant'})], ['Walk', 'W', 'KeyW'], ['Run', 'Shift', 'ShiftLeft'], ['Left', 'A', 'KeyA'], ['Right', 'D', 'KeyD']]
for (const [text, key, act] of buttons) { const b = document.createElement('button'), k = document.createElement('kbd'); b.type = 'button'; b.textContent = text; k.textContent = key; b.append(k); if (typeof act === 'function') b.onclick = act; else { b.onpointerdown = e => { b.setPointerCapture(e.pointerId); held.add(act) }; b.onpointerup = b.onpointercancel = () => held.delete(act) } keys.append(b) }

const legKeys = {Digit2: ['strider'], Digit4: ['runner', 'grazer', 'crawler'], Digit6: ['hexer', 'skink'], Digit8: ['strand', 'crab']}
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return
  held.add(e.code); if (e.repeat) { if (e.code === 'Space') e.preventDefault(); return }
  if (e.code === 'Space') { e.preventDefault(); document.activeElement?.blur?.(); meet() } else if (e.code === 'KeyG') meet({form: 'giant'}); else if (legKeys[e.code]) { const l = legKeys[e.code]; meet({form: l[(seed + 1) % l.length]}) } else if (e.code === 'KeyH') document.body.classList.toggle('film')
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
  for (const a of animals) { if (a === now) { if (!film) steer(dt) } else a.pilot.update(dt); a.update(dt, world) }
}
function draw(dt) { world.update(dt, camera, now.focus, now.size * 1.15); if (world.render) world.render(); else renderer.render(scene, camera) }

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
  await meet({}, seed); veil.classList.add('gone')
  let last = performance.now()
  renderer.setAnimationLoop(t => { const dt = Math.min(.05, Math.max(0, (t - last) / 1000)); last = t; advance(dt); chase.update(dt, now.focus, now.size); draw(dt) })
}
void jump; void motion
