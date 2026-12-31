// The page: loads the valley, plants the pod, and hands keyboard, clock and picture to the game.
import * as T from 'three'
import {Creature, Nursery} from './animal/creature.js'
import {createWorld, createSkin, createStorm, createPod, createTool, createRides, createHeat, createPeople} from './parts.js'
import {valley} from './game/valley.js'
import {Game} from './game/game.js'
import {Input} from './game/input.js'
import {Hud} from './game/ui.js'
import {Bot} from './game/bot.js'
import {Voices} from './game/voice.js'
import {thrift} from './animal/thrift.js'
import {Sound, ahead} from './sound.js'
import {clamp} from './animal/random.js'
import {plate} from './game/plate.js'
import {Room} from './net/room.js'
import {Together} from './net/together.js'
import {Profile} from './game/profile.js'
import {Explorer} from './game/explorer.js'

const ask = new URLSearchParams(location.search), $ = s => document.querySelector(s), film = ask.has('play') // a script plays: the clock only moves when it says so
const canvas = $('#view'), bar = $('#bar'), touch = matchMedia('(pointer: coarse)').matches, quality = +(ask.get('quality') ?? (touch ? 0 : 1))
const marks = window.marks = [], mark = name => marks.push(name + ' ' + (performance.now() / 1000).toFixed(1)); mark('page')
const HOME = {x: 3, z: 32, heading: 1.15}
if (film) document.body.classList.add('film'); if (touch) document.body.classList.add('touch')
const renderer = new T.WebGLRenderer({canvas, antialias: true, preserveDrawingBuffer: film, powerPreference: 'high-performance'})
renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap
const scene = new T.Scene(), camera = new T.PerspectiveCamera(64, 1, .03, 4000)
let sharp = film ? +(ask.get('dpr') ?? 1) : Math.min(devicePixelRatio, touch ? 1.25 : 1.5)
let wide = 64, live = null // the lens, and the game that has to know when it changes
function size() { renderer.setPixelRatio(sharp); renderer.setSize(innerWidth, innerHeight, false); camera.aspect = innerWidth / innerHeight; camera.fov = wide = camera.aspect > 1 ? 64 : 74; if (live) live.wide = wide; camera.updateProjectionMatrix(); document.documentElement.style.setProperty('--zoom', clamp(Math.min(innerHeight / 820, innerWidth / 1300), 1, 1.6).toFixed(3)) }
addEventListener('resize', size); size()

let number = Math.max(1, +(ask.get('valley') ?? 1) | 0)
// Who is out there already? Asked first, answered while the valley loads. ?relay=ws://... is for our own tests and works nowhere else.
const profile = new Profile(film ? {store: {getItem: () => null, setItem() {}}, chance: () => 0} : {}), relay = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? ask.get('relay') : null
const room = new Room({hope: () => !!window.OWA?.realtime && window.parent !== window, async ticket() { const t = relay ? {server: relay, ticket: 'dev:' + (ask.get('name') ?? 'somebody')} : await window.OWA?.realtime?.session?.(); if (t) { profile.read(t.ticket); self?.who(!relay) } return t ?? null }}), net = new Together(room); let self = null
if (!film || relay) net.join(number, {look: profile.look})
// On a phone memory is short: one thing after the other, one body at a time, and no array stays in the page once the
// graphics card has it.
thrift.on = quality === 0
// A phone that takes the graphics card away from a page in the background has nothing left to fill it from: load again.
if (thrift.on) canvas.addEventListener('webglcontextrestored', () => location.reload())
const nursery = new Nursery(thrift.on ? {many: 1, fresh: true} : {}), grow = (seed, wish) => nursery.grow(seed, wish), here = valley(number)
// The first animals grow while the valley loads.
// On few processors the graphics driver needs them more than the animals do, until the first picture is there.
const few = (navigator.hardwareConcurrency ?? 4) <= 4; if (few) nursery.limit = 2
// Through the window one sees the grazers, before the door stand the striders, the crabs are out of view of both.
const ORDER = ['grazer', 'strider', 'crab'], first = new Map(); if (!thrift.on) for (const k of here.species.filter(k => k.wave === 0).sort((a, b) => ORDER.indexOf(a.form) - ORDER.indexOf(b.form))) for (const young of k.young ? [false, true] : [false]) first.set(k.form + young, grow(k.seed, {form: k.form, coat: k.coat, ...(young ? {young: .48} : {})}))
// Whatever does not need the valley itself starts as soon as its light is known, and shaders are asked for as early as possible:
// the graphics driver makes them beside the page, a few at a time. So the small ones somebody waits for come first.
createStorm.ahead?.({renderer, quality}); createSkin.ahead?.({renderer}); createRides?.ahead?.({scene, quality})
const SKINS = ['hide', 'scales', 'smooth'], worn = SKINS.filter(kind => film || here.species.some(k => k.wave === 0 && k.plan.skin.kind === kind)); let skins = null, building = null
const soon = part => Promise.resolve(part).then(p => { renderer.compile(scene, camera); return p }), build = world => Promise.all([createStorm({renderer, scene, camera, world, quality}), createPod({renderer, scene, world, place: HOME, quality}), createTool({renderer, scene, camera, world, quality}), createHeat?.({renderer, scene, camera, world, quality}), createRides?.({renderer, scene, world, quality}), createPeople?.({renderer, scene, camera, world, quality})].map(soon))
function lit(part) {
  mark('light'); skins = worn.map((kind, i) => dummy(kind, part, i)); const a = skins[0], eyes = a.eyes.map(e => [e, e.visible])
  scene.add(a.group); a.mesh.visible = false; for (const [e] of eyes) e.visible = false; part.touch(a.focus); a.mesh.visible = true; for (const [e, v] of eyes) e.visible = v; scene.remove(a.group)
  for (const a of skins) renderer.compile(a.group, camera, scene)
  if (!thrift.on) building = Promise.resolve(part).then(build) // after the ground's shader was asked for
}
const world = await createWorld({renderer, scene, camera, quality, onLight: lit, onProgress(p) { bar.style.transform = `scaleX(${p * .8})` }})
mark('world'); const [storm, pod, tool, heat, rides, people] = await (building ?? build(world)); net.people = people
if (heat) { const tread = world.step; world.step = e => { heat.step(e); tread?.call(world, e) } } // every foot that presses the ground also warms it
const make = {skin: o => createSkin({light: world.light, renderer, ...o}), grow(seed, wish) { const k = wish.form + !!wish.young, f = first.get(k); if (f) { first.delete(k); return f } return grow(seed, wish) }}
const hud = new Hud(touch), input = new Input(canvas); let game = null
// Two crawlers wait beside the pod.
const PARKED = [{x: HOME.x + 9.5, z: HOME.z + 7, heading: HOME.heading + .25}, {x: HOME.x + 5, z: HOME.z + 15, heading: HOME.heading + .1}]
function park() { if (!rides) return; for (const r of [...rides.list]) r.remove(); rides.clear(); for (const p of PARKED) rides.add(p); if (audio) for (const r of rides.list) r.sound(audio.c, audio.steps.out) }
let audio = null
bar.style.transform = 'scaleX(.88)'; mark('storm, pod, tool')

// The bodies take longest, in workers of their own. Meanwhile the page and the graphics card get everything else ready.
// The first picture waits for the herd one sees in it, the button for the one before the door (`met`). With ?play for all.
async function arrive(v) {
  heat?.clear(); park(); const g = live = new Game({renderer, scene, camera, world, storm, pod, tool, rides, heat, people, valley: v, place: HOME, make, hud}); g.wide = wide; g.look = profile.look; const kinds = g.kindsOf(0), grown = new Map(), there = new Set()
  for (const k of [...kinds].sort((a, b) => ORDER.indexOf(a.form) - ORDER.indexOf(b.form))) grown.set(k, Promise.all(k.young ? [g.body(k), g.body(k, true)] : [g.body(k)]).then(() => there.add(k)))
  await rehearse(g); mark('rehearsal'); await Promise.all(kinds.filter(k => film || k.form === ORDER[0]).map(k => grown.get(k))); mark('bodies'); g.populate(0)
  const late = new Map(kinds.filter(k => !there.has(k)).map(k => [k.form, follow(g, k, grown.get(k))])); g.met = late.get(ORDER[1])
  while (g.queue.length) g.queue.shift()()
  for (let i = 0; i < 90; i++) { for (const h of g.herds) h.update(1 / 30); for (const m of g.minds) { m.update(1 / 30, null, null, g.minds); m.a.update(1 / 30, null) } }
  mark('herds'); await renderer.compileAsync(scene, camera); mark('shaders'); await meet(g); mark('first looks')
  // Somebody is out there: their animals are here before the curtain goes up.
  if (!film || relay) { net.enter(g, {look: profile.look}); for (let i = 0; i < 40 && room.live && net.others.length; i++) { net.update(.1); if (net.leads) { if (i > 5) break } else { net.follow(0, () => true, true); if (net.known && g.minds.length + g.passers.length >= net.flock.size) break } await new Promise(r => setTimeout(r, 100)) } mark(net.leads ? 'alone' : 'joined') }
  hud.forget(); return g
}
// A herd that is not grown yet settles later, at the place it would have had, while nobody looks there.
async function follow(g, k, grown) {
  const empty = g.herds.find(h => h.kind === k), at = {x: empty.x, z: empty.z}, p = g.player, seen = () => Math.cos(Math.atan2(at.x - p.pos.x, at.z - p.pos.z) - p.yaw) > .3
  g.herds.splice(g.herds.indexOf(empty), 1); await grown; while (seen()) await new Promise(r => setTimeout(r, 200))
  if (!g.gone && !g.wave && net.leads) { g.settle(k, at); mark(k.form) }
}
// Everything is drawn once behind the veil: a graphics card prepares a thing when it sees it for the first time, and
// that must not happen while somebody plays.
const breath = () => new Promise(r => setTimeout(r)), seen = new WeakSet(), aside = async f => { const at = camera.position.clone(), turn = camera.quaternion.clone(); await f(); camera.position.copy(at); camera.quaternion.copy(turn); camera.updateMatrixWorld() }
function look(a) {
  camera.position.set(a.focus.x + a.size + 2, a.focus.y + 1, a.focus.z + 1); camera.lookAt(a.focus); camera.updateMatrixWorld(); a.mesh.visible = a.shade.visible = true; for (const e of a.eyes) e.visible = true; world.update(1 / 60, camera, a.focus, 24)
  const {looks, shades} = a.wear, all = !seen.has(a.wear); seen.add(a.wear)
  for (let i = all ? looks.length - 1 : 0; i >= 0; i--) { a.mesh.geometry = looks[i]; a.shade.geometry = shades[Math.min(i, shades.length - 1)]; renderer.render(scene, camera) }
}
// One triangle in one kind of skin, so that the shaders of the animals are finished before the animals are. Kept, or
// their shaders are thrown away.
function dummy(kind, {light, ground}, i, at = {x: HOME.x + 6 + i, z: HOME.z + 6}) {
  const body = {position: new Float32Array([0, .5, 0, .3, 1, 0, 0, 1, .3]), normal: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]), tone: new Float32Array(12), part: new Float32Array(12), grain: new Float32Array([0, 0, 1, 0, 0, 1, 0, 0, 1]), bone: new Uint8Array(12), weight: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), index: new Uint32Array([0, 1, 2]), light: [], eyes: [{centre: [0, 0, 0], r: .03, out: [1, 0, 0], up: [0, 1, 0], axis: [0, 0, 1], close: 1}]}
  const first = here.species[0].plan, plan = {...first, skin: {...first.skin, kind}}, laid = {vertices: 3, data: new Float32Array(12)}
  return new Creature({plan, body, laid}, {ground, scene: new T.Group(), place: {...at, heading: 0}, skin: createSkin({light, renderer, plan, laid})})
}
// Kinds of skin that come with a later herd: made ready while the title is up, and drawn once far behind the mountains.
async function later() {
  await heat?.warm?.(game.warmth()); if (self.pose()) { await renderer.compileAsync(self.one.group, camera, scene).catch(() => {}); self.paint() }
  for (const kind of SKINS) {
    if (worn.includes(kind)) continue; worn.push(kind); const a = dummy(kind, world, 0, {x: 700, z: 700}); skins.push(a); await renderer.compileAsync(a.group, camera, scene).catch(() => {})
    scene.add(a.group); for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame); scene.remove(a.group)
  }
}
const rehearse = g => aside(async () => {
  if (!rehearse.skins) {
    rehearse.skins = skins ??= worn.map((kind, i) => dummy(kind, world, i)); for (const a of rehearse.skins) scene.add(a.group); await renderer.compileAsync(scene, camera); mark('shaders of all')
    for (const a of rehearse.skins) { look(a); await breath(); scene.remove(a.group) }
  }
  // Every kind of stone, also what lies behind the eye or far away: its pictures travel to the graphics card now.
  if (!rehearse.stones) {
    rehearse.stones = true; const was = [], idle = () => {}
    scene.traverse(o => {
      const many = o.geometry?.isInstancedBufferGeometry; if (!o.isMesh || o.isSkinnedMesh || !(many ? /rocks|pebbles/.test(o.parent?.name) : /^(pod|relic)/.test(o.material.name))) return
      was.push([o, o.visible, o.frustumCulled, o.geometry.instanceCount, o.onBeforeShadow]); o.visible = true; o.frustumCulled = false; if (many && !o.geometry.instanceCount) { o.geometry.instanceCount = 1; o.onBeforeShadow = idle }
    })
    renderer.render(scene, camera); for (const [o, visible, culled, count, before] of was) { o.visible = visible; o.frustumCulled = culled; o.onBeforeShadow = before; if (count !== undefined) o.geometry.instanceCount = count } await breath()
  }
  // The hand with the scanner up.
  const hand = up => { for (let i = 0; i < 40; i++) tool.update(.05, {speed: 0, crouch: 0, turn: {x: 0, y: 0}, raise: up, storm: 0}) }
  hand(1); g.draw(1 / 60); await breath(); hand(0)
  for (const r of rides?.list ?? []) { camera.position.set(r.pos.x + 9, r.pos.y + 3, r.pos.z + 6); camera.lookAt(r.pos); camera.updateMatrixWorld(); r.update(1 / 60, null); renderer.render(scene, camera); await breath() }
  if (rides?.list.length) { rides.list[0].view(camera, 1 / 60, {seat: 0, yaw: 0, pitch: 0}); renderer.render(scene, camera); rides.list[0].leave(); await breath() }
  if (!rehearse.storm) { rehearse.storm = true; storm.start({from: 4.75, warn: 2, hold: 6}); for (let i = 0; i < 6; i++) { storm.update(1, camera.position); g.draw(1 / 60); await breath() } storm.flash?.(.01, 0, 0); storm.update(.1, camera.position); g.draw(1 / 60); storm.clear(); await breath() }
})
// The animals themselves, each of them once from near, and the first page of the guide.
const meet = g => aside(async () => {
  for (const h of g.herds) for (const m of h.members) { look(m.a); await breath() }
  const a = g.minds[0]?.a; if (a) { plate(a, {renderer, scene, sun: world.sun.direction, draw: c => renderer.render(scene, c)}); await breath(); a.skin.scan.y = .3; g.draw(1 / 60); await breath(); a.skin.scan.y = 0 }
})
game = await arrive(here); bar.style.transform = 'scaleX(1)'

// ---- sound: starts with the first step out of the door, unless it was switched off before ----
let loud = !film && !ask.has('bot') && !ask.has('mute')
function listen(on = !loud, start = game.state !== 'title') {
  if (on && start && !audio) { const c = new AudioContext(), out = c.createGain(); out.gain.value = 0; const steps = new Sound(c, out); out.connect(c.destination); steps.wind(0, .05); audio = {c, out, steps, voices: new Voices(c, steps.out)}; storm.sound(c, steps.out); pod.sound(c, steps.out); tool.sound(c, steps.out); heat?.sound(c, steps.out); for (const r of rides?.list ?? []) r.sound(c, steps.out) }
  loud = on; if (audio) { audio.c.resume(); audio.out.gain.setTargetAtTime(on ? 1 : 0, audio.c.currentTime, .15) } game.sounds = audio
  for (const b of [$('#sound'), $('#sound2')]) { b.textContent = on ? 'Sound on' : 'Sound off'; b.setAttribute('aria-pressed', on) }
}
listen(loud, false); if (!film) ahead()

// ---- what was found in all valleys so far ----
const kept = (() => { try { const v = JSON.parse(localStorage.getItem('alien valley') ?? '{}'); return v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, n]) => Number.isInteger(n) && n > 0 && n <= 8)) : {} } catch { return {} } })()
function count() { const all = Object.values(kept), n = all.reduce((a, b) => a + b, 0); $('#kept').textContent = `Valley ${number}.` + (n ? ` Your guide holds ${n} kinds from ${all.length} valley${all.length > 1 ? 's' : ''}.` : '') }
const keep = g => { g.onSight = k => { const id = `${g.valley.number} ${k.form}`; if (!film && !profile.veiled.includes(id)) { profile.veiled.push(id); profile.save() } }; g.onStore = n => { if (film || n <= (kept[g.valley.number] ?? 0)) return; kept[g.valley.number] = n; self?.tell(); try { localStorage.setItem('alien valley', JSON.stringify(kept)) } catch { /* a page that may not remember */ } count() } }
keep(game); count()

// ---- the page around the game ----
const lines = touch ? 'Left thumb walks, right thumb looks.' : [['W A S D', 'walk'], ['Shift', 'run'], ['C', 'crouch'], ['E', 'door, crawler'], ['Q', 'heat view'], ['Tab', 'guide'], ['', 'left button scans']].map(([k, what]) => `<span>${k.split(' ').filter(Boolean).map(k => `<kbd>${k}</kbd>`).join('')} ${what}</span>`).join(' ')
$('#keysline').innerHTML = lines; let paused = false
const play = () => { paused = game.resting = false; hud.pause.set(false); input.on = true; if (!touch) input.lock() }
const rest = () => { if (game.state !== 'play' || paused || auto) return; paused = game.resting = true; $('#pause h2').textContent = net.crowded ? 'The valley goes on' : 'Paused'; input.on = false; input.drop(); input.free(); hud.pause.set(true); hud.all.set(false); hud.pads.set(false) }
$('#go').onclick = () => { if (game.state === 'title' && game.ready) { game.begin(); play(); listen(loud, true) } }
$('#on').onclick = play; $('#sound').onclick = $('#sound2').onclick = () => listen()
$('#stay').onclick = () => { game.state = 'play'; play() }
async function elsewhere() {
  if (elsewhere.busy) return; elsewhere.busy = true; input.on = false; input.free(); $('#waitText').textContent = 'Flying to another valley'; bar.style.transform = 'scaleX(.1)'; $('#veil').classList.remove('gone'); await new Promise(r => setTimeout(r, 1250))
  const old = game; if (old.seat) old.getOut(true); old.gloves?.dispose(); old.lookWarm(false); old.gone = true; number++; storm.clear(); old.empty(); old.finds.dispose(); for (const j of old.grown.values()) if (j.ready) { j.ready.trial?.dispose(); j.ready.base.dispose(); j.ready.shared?.dispose() } world.clear(); bar.style.transform = 'scaleX(.5)'
  net.leave(); if (!film || relay) net.join(number, {look: profile.look}); const g = game = await arrive(valley(number)); game.sounds = audio; keep(game); count(); Promise.resolve(g.met).then(() => { g.ready = true }); hud.end.set(false); $('#endTitle').textContent = ''; bar.style.transform = 'scaleX(1)'; $('#veil').classList.add('gone'); elsewhere.busy = false
}
$('#other').onclick = $('#again').onclick = elsewhere
$('#closeBook').onclick = () => { game.reading = false; play() }
input.onFree = () => { if (game.reading || game.state !== 'play') return; rest() }
document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); net.leaveScreen(document.hidden) })
addEventListener('pagehide', () => { profile.save(); room.leave() })
const pad = (id, down, up) => { const b = $(id); b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture(e.pointerId); b.classList.add('on'); down() }; b.onpointerup = b.onpointercancel = () => { if (id !== '#padLow' || !input.low || game.seat) b.classList.remove('on'); up?.() } }
pad('#padScan', () => { input.scanTouch = true }, () => { input.scanTouch = false }); pad('#padLow', () => { if (game.seat) input.brake = true; else input.low = !input.low }, () => { input.brake = false }); pad('#padDoor', () => input.hits.push('KeyE')); pad('#padBook', () => input.hits.push('Tab')); pad('#padHeat', () => input.hits.push('KeyQ')); pad('#padView', () => input.hits.push('KeyV'))
for (const [id, key] of [['#padDown','BracketLeft'], ['#padUp','BracketRight'], ['#padAuto','Digit0'], ['#padLamp','KeyL']]) pad(id, () => input.hits.push(key))
addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat) listen(); if (e.code === 'Enter' && game.state === 'title' && document.activeElement === document.body) $('#go').click() })

let auto = ask.has('bot') ? new Bot(game) : null // ?bot: the page plays by itself, for measuring
const nothing = {x: 0, z: 0, turnX: 0, turnY: 0, hits: []}
self = new Explorer({profile, hud, people, renderer, scene, camera, world, net, kept, game: () => game, valleys: () => Object.keys(kept).length, open(on) { if (on) { input.on = false; input.free() } }, changed(look) { room.dress({look}); if (live) { live.look = look; live.self?.set({look}) } }}); self.who(!relay)
function step(dt, want) { game.advance(dt, want); self.update(dt); game.draw(dt) }
window.game = () => game; window.parts = {T, Bot, plate, Voices, Sound, renderer, scene, camera, world, storm, pod, tool, hud, input, valley, listen, rides, heat, people, net, room, profile, self}
if (film) { window.step = step; window.ready = true } else {
  const g = game; Promise.resolve(g.met).then(() => { g.ready = window.ready = true; mark('button') }); step(1 / 60, nothing); mark('first picture'); $('#veil').classList.add('gone'); nursery.limit = Infinity; nursery.next(); Promise.resolve(g.met).then(later)
  let last = performance.now(), slow = 0, count = 0, late = 0, calm = 0, tries = 0, most = sharp; const least = touch ? .65 : 1
  renderer.setAnimationLoop(t => {
    const raw = (t - last) / 1000; last = t; if (elsewhere.busy) return; const dt = clamp(raw, 0, .05)
    const own = input.read(), want = auto && input.on ? (auto.g === game ? auto : auto = new Bot(game)).update(dt) : own; const held = paused && !net.crowded; if (!held) game.advance(dt, input.on ? want : nothing); else hud.update(dt); profile.count(game.stats, dt); self.update(dt)
    if (game.reading && input.locked) input.free(); if (game.state === 'end' && input.on) { input.on = false; input.free() } if (game.state === 'end' && !$('#endTitle').textContent) { const took = Math.round(game.took); $('#endTitle').textContent = 'The guide is full'; $('#endLine').textContent = `All eight kinds of valley ${number}, in ${Math.floor(took / 60)} minutes ${took % 60} seconds. ${game.storms} storm${game.storms === 1 ? '' : 's'} sat out in the pod.${game.finds.kept ? ` ${game.finds.kept} of 8 things from the sand under the window.` : ''}` }
    game.draw(held ? 0 : dt)
    // A machine that stays slow gets a softer picture, never below one dot a point on a computer. One slow moment does
    // not count, and after a while it is tried sharp again.
    if (!paused && raw < .2) {
      slow += raw; if (++count === 90) {
        const each = slow / 90; slow = count = 0; late = each > .0215 ? late + 1 : 0; calm = each < .0185 ? calm + 1 : 0
        if (late === 2 && sharp > least) { sharp = Math.max(least, sharp * .85); late = 0; tries++; size() } else if (calm === 12 && sharp < most && tries < 3) { calm = 0; sharp = Math.min(most, sharp / .85); size() }
      }
    }
  })
}
