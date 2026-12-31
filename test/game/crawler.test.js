// The real crawler in the real game, without a picture: in, off, out at speed, through a storm, and two at one wheel.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {openGround} from '../../src/world/ground.js'
import {raise} from '../../src/animal/raise.js'
import {Game} from '../../src/game/game.js'
import {valley} from '../../src/game/valley.js'
import {createStorm, createPod, createTool} from '../../src/game/standin.js'

const at = p => new URL('../../public/world/' + p, import.meta.url), ground = openGround({top: readFileSync(at('top.bin')), info: JSON.parse(readFileSync(at('top.json')))}), bodies = new Map()
const grow = async (seed, wish) => { const k = JSON.stringify([seed, wish]); if (!bodies.has(k)) bodies.set(k, raise({seed, wish, plain: true})); return {...bodies.get(k)} }
const light = {sunDirection: {value: new T.Vector3(.6, .4, .5).normalize()}}, skin = () => ({material: new T.MeshBasicMaterial(), eye: new T.MeshBasicMaterial(), update() {}, dispose() {}})
const {Drive} = await import('../../src/ride/drive.js'), S = (await import('../../src/ride/drive.js')).S
// The driving is the real one; shape, sound and lamps are left out.
function machine(x, z, yaw) {
  const d = new Drive(ground); d.place(x, z, yaw); const r = {
    pos: new T.Vector3(x, ground.height(x, z), z), yaw, solid: [{x, z, r: 1.5}], left: 0, get speed() { return d.now[S.v] },
    update(dt, want) { d.update(dt, want ?? {drive: 0, steer: 0, brake: true}); r.pos.set(d.now[S.x], d.now[S.y], d.now[S.z]); r.yaw = d.now[S.yaw]; Object.assign(r.solid[0], {x: r.pos.x, z: r.pos.z}) },
    follow() {}, pack: () => [0], leave() { r.left++ }, keep() {}, view() {}, near: (p, taken = []) => { const seat = [0, 1, 2, 3].find(k => !taken.includes(k)); return seat === undefined || Math.hypot(p.x - r.pos.x, p.z - r.pos.z) > 6 ? null : {seat} },
    seat: () => ({eye: r.pos.clone().add(new T.Vector3(0, 3, 0)), turn: new T.Quaternion(), out: {x: r.pos.x + 3.4 * Math.cos(r.yaw), z: r.pos.z - 3.4 * Math.sin(r.yaw)}})
  }; return r
}
const want = (o = {}) => ({x: 0, z: 0, turnX: 0, turnY: 0, hits: [], ...o}), rest = () => new Promise(r => setTimeout(r, 0))
async function visit() {
  const world = {ground, light, sun: {direction: light.sunDirection.value}, step() {}, clear() {}, update() {}}, place = {x: 3, z: 32, heading: 1.15}, r = machine(12.5, 39, .8)
  const g = new Game({scene: new T.Scene(), camera: new T.PerspectiveCamera(), world, storm: createStorm(), pod: createPod({world, place}), tool: createTool(), valley: valley(1), place, make: {skin, grow}, rides: {list: [r]}}); await g.prepare(0); g.populate(0); g.ready = true; g.begin(); g.next = 9999
  g.player.place({x: 12.5 + 3.2 * Math.cos(.8), z: 39 - 3.2 * Math.sin(.8), heading: 0}); return {g, r}
}
const go = async (g, secs, w = {}) => { const n = Math.round(secs * 30); for (let i = 0; i < n; i++) { g.advance(1 / 30, want({...w, hits: i ? [] : w.hits ?? []})); if (i % 30 === 0) await rest() } }

test('in, off, and out again at speed: it brakes first', async () => {
  const {g, r} = await visit(); await go(g, .5); await go(g, .3, {hits: ['KeyE']}); assert.equal(g.seat?.place, 0); const x = r.pos.x, z = r.pos.z; await go(g, 5, {z: 1}); assert.ok(r.speed > 5, 'fast: ' + r.speed); assert.ok(Math.hypot(r.pos.x - x, r.pos.z - z) > 15)
  await go(g, .2, {hits: ['KeyE']}); assert.ok(g.seat, 'not while it is fast'); await go(g, 5); assert.equal(g.seat, null); assert.equal(r.left, 1); assert.ok(Math.hypot(g.player.pos.x - r.pos.x, g.player.pos.z - r.pos.z) < 7, 'next to it')
  // Whoever gives power again stays in.
  await go(g, .3, {hits: ['KeyE']}); assert.ok(g.seat); await go(g, 4, {z: 1}); await go(g, .1, {hits: ['KeyE']}); await go(g, 3, {z: 1}); assert.ok(g.seat, 'changed their mind')
})
test('the cabin keeps the storm out, far from the pod', async () => {
  const {g} = await visit(); await go(g, .3, {hits: ['KeyE']}); await go(g, 7, {z: 1}); g.next = .1; let least = 1, thick = 0
  for (let i = 0; i < 130; i++) { await go(g, 1); least = Math.min(least, g.air); thick = Math.max(thick, g.storm.at(g.player.pos.x, g.player.pos.z)); assert.ok(g.seat, 'still in the seat') }
  assert.ok(thick > .9, 'the storm was here'); assert.ok(least > .98, 'air ' + least); assert.equal(g.faint > 0, false)
})
test('two at one wheel: the later one moves over, or gets out when no seat is free', async () => {
  const {g, r} = await visit(), sat = place => ({order: 1 + place, body: {seat: {ride: 0, place}, out: true}, drive: null}), net = {leads: true, order: 9, crowded: false, out: [], rest: [], marks: [], sky: null, update() {}, door() {}, cry() {}, hit() {}, mark() {}, now: () => 0}
  await go(g, .3, {hits: ['KeyE']}); g.net = net; net.out = [sat(0)]; await go(g, .2); assert.deepEqual({...g.seat}, {ride: 0, place: 1}); g.seat = {ride: 0, place: 0}; net.out = [0, 1, 2, 3].map(sat); await go(g, .2); assert.equal(g.seat, null); assert.equal(r.left, 1); await go(g, 1)
})

test('a climber uses the near ladder, then gets the controls and can climb back out', async () => {
  const {g, r} = await visit()
  r.to = () => [-3, 0]
  r.group = new T.Group()
  const original = r.seat
  r.seat = (i, side) => ({...original(), side})
  const key = (...hits) => go(g, 1 / 30, {hits})
  await go(g, .5)
  await key('KeyE')
  await go(g, .7, {hits: ['KeyV', 'KeyE', 'BracketLeft'], z: 1})
  assert.equal(g.climb?.side, -1)
  assert.equal(g.climb?.ladder, true)
  assert.equal(g.chase, false)
  assert.equal(g.gear, 0)
  assert.ok(Math.abs(r.speed) < .1)
  await go(g, 1.3)
  assert.equal(g.climb, null)
  await key('KeyV', 'BracketLeft', 'KeyH')
  assert.equal(g.chase, true)
  assert.equal(g.showKeys, 0)
  assert.equal(g.gear, 1)
  await key('KeyV', 'BracketRight', 'KeyH')
  assert.equal(g.chase, false)
  assert.equal(g.gear, 2)
  assert.ok(g.showKeys > 0)
  await key('Digit0')
  assert.equal(g.gear, 0)
  await key('KeyE')
  assert.equal(g.seat, null)
  assert.equal(g.climb?.side, -1)
  await go(g, 2, {hits: ['KeyE']})
  assert.equal(g.seat, null)
  assert.equal(g.climb, null)
})
