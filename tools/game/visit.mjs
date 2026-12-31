// A whole visit without pictures, told as a table: node tools/game/visit.mjs valley minutes
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {openGround} from '../../src/world/ground.js'
import {raise} from '../../src/animal/raise.js'
import {Game} from '../../src/game/game.js'
import {Bot} from '../../src/game/bot.js'
import {valley} from '../../src/game/valley.js'
import {createStorm, createPod, createTool} from '../../src/game/standin.js'
const at = p => new URL('../../public/world/' + p, import.meta.url), ground = openGround({top: readFileSync(at('top.bin')), info: JSON.parse(readFileSync(at('top.json')))}), bodies = new Map()
const light = {sunDirection: {value: new T.Vector3(.6, .4, .5).normalize()}}, plain = () => ({material: new T.MeshBasicMaterial(), eye: new T.MeshBasicMaterial(), update() {}, dispose() {}})
for (const number of (process.argv[2] ?? '1').split(',').map(Number)) {
  const grow = async (seed, wish) => { const k = JSON.stringify([seed, wish]); if (!bodies.has(k)) bodies.set(k, raise({seed, wish, plain: true})); return {...bodies.get(k)} }
  const world = {ground, light, sun: {direction: light.sunDirection.value}, step() {}, clear() {}, update() {}}, place = {x: 3, z: 32, heading: 1.15}
  const g = new Game({scene: new T.Scene(), camera: new T.PerspectiveCamera(), world, storm: createStorm(), pod: createPod({world, place}), tool: createTool(), valley: valley(number), place, make: {skin: plain, grow}}); await g.prepare(0); g.populate(0); g.ready = true; g.begin()
  const bot = new Bot(g), say = g.say?.bind(g); let last = -1, t = 0; console.log(`valley ${number}: ${g.valley.species.map(s => s.form + ' ' + s.seed).join(', ')}`)
  for (; t < (process.argv[3] ?? 15) * 60 && g.state === 'play'; t++) {
    for (let i = 0; i < 60; i++) g.advance(1 / 60, bot.update(1 / 60)); await new Promise(r => setTimeout(r, 0))
    const fresh = g.found.size !== last; last = g.found.size
    if (fresh || t % 20 === 0) { const p = g.player.pos, by = {}; for (const m of g.minds) (by[m.kind.form] ??= []).push(m.do + '@' + Math.hypot(m.w.x - p.x, m.w.z - p.z).toFixed(0)); console.log(`${t}s wave ${g.wave} found ${g.found.size} stored ${g.stored.size} ${g.storm.phase} next ${g.next.toFixed(0)} goal ${bot.goal?.kind?.form ?? bot.goal ?? '-'} at ${p.x.toFixed(0)},${p.z.toFixed(0)} | ${Object.entries(by).map(([k, v]) => k + ' ' + v.slice(0, 4).join(' ')).join(' | ')}`) }
  }
  console.log(`valley ${number}: ${g.stored.size} of 8 after ${t} s, ${g.storms} storms; missing ${g.valley.species.filter(s => !g.stored.has(s)).map(s => s.form)}`)
}
