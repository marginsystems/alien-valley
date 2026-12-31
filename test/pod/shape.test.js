// What is drawn agrees with what is walked on, the baked light belongs to the shape, the scanner stands where it should.
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import * as T from 'three'
import {buildModel, M, LAMPS, LOOSE} from '../../src/pod/model.js'
import {buildTool, LCD} from '../../src/tool/shape.js'
import {held, HELD, createMotion} from '../../src/tool/motion.js'
import {createLoose} from '../../src/pod/loose.js'
import {createBeacon} from '../../src/pod/beacon.js'
import {createDoor} from '../../src/pod/door.js'
import {splitShadow} from '../../src/pod/paint.js'
import {DOOR, FLOOR, ROOM, PANE, HULL, strut} from '../../src/pod/plan.js'

const pod = buildModel(), tool = buildTool(), each = (bin, fn) => { const p = bin.position; for (let i = 0; i < p.length; i += 3) fn(p[i], p[i + 1], p[i + 2], i / 3) }
test('every part is whole: finite, normals of length one, known materials, light inside the sheet', () => {
  for (const [name, b] of [...Object.entries(pod.bins), ['tool', tool.bins.tool]]) {
    let bad = 0; for (const x of b.position) if (!Number.isFinite(x)) bad++; for (let i = 0; i < b.normal.length; i += 3) if (Math.abs(Math.hypot(b.normal[i], b.normal[i + 1], b.normal[i + 2]) - 1) > .01) bad++
    for (const x of b.uv2) if (!(x >= 0 && x <= 1)) bad++; if (!/marks/i.test(name)) for (let i = 0; i < b.tag.length; i += 4) if (b.tag[i] > M.paper) bad++; for (const i of [...b.index, ...b.small]) if (i * 3 >= b.position.length) bad++
    assert.equal(bad, 0, name)
  }
})
test('the room one walks in is empty, so are doorway and window', () => {
const hits = [], free = (x, y, z) => x > ROOM.right + .08 && x < ROOM.left - .08 && z > ROOM.back + .05 && z < ROOM.front - .16 && y > FLOOR + .04 && y < FLOOR + 1.8 // a body is wider than what stands out from the walls here
  for (const b of [pod.bins.hull, pod.bins.cabin]) each(b, (x, y, z) => { if (free(x, y, z) || (Math.abs(x) < DOOR.half - .004 && z > 1.19 && z < 1.6 && y > FLOOR + .03 && y < DOOR.high - .14 && (Math.abs(x) < .38 || y > FLOOR + .14)) || (Math.abs(x) < PANE.half - .03 && y > PANE.low + .17 && y < PANE.high - .17 && z < -1.0)) hits.push([x, y, z]) })
  assert.deepEqual(hits.slice(0, 5).map(p => p.map(v => +v.toFixed(3))), [])
})
test('the door clears the frame, the rods stay in their sleeves on the whole way', () => {
  for (let i = 0; i <= 40; i++) { const a = DOOR.angle * i / 40, s = strut(a), low = s.length - 1.08; assert.ok(low > .0 && low < .88, `rod ends ${low.toFixed(3)} m up the sleeve at ${a.toFixed(2)}`) }
  let deep = 9; each(pod.bins.door, (x, y, z) => { if (z < 0) deep = Math.min(deep, DOOR.half - Math.abs(x)) }); assert.ok(deep > -.035, 'the plug fits the opening, its rubber lies on the frame')
})
test('the baked light was made for this shape', () => {
  for (const [file, mark] of [['light', pod.mark], ['scanner', tool.mark]]) assert.equal(JSON.parse(readFileSync(new URL(`../../public/pod/${file}.json`, import.meta.url))).mark, mark, `run tools/pod/bake.sh for ${file}`)
})
const seen = (a, tall, aspect, p) => { const v = new T.Vector3(...p).applyEuler(new T.Euler(a.pitch, a.yaw, a.roll, 'YXZ')).add(new T.Vector3(a.x, a.y, a.z)); return [.5 + v.x / -v.z / tall / aspect / 2, .5 - v.y / -v.z / tall / 2] }
test('raised, the display is right of the middle and low, and nothing of the housing covers the animal', () => {
  const tall = Math.tan(32 * Math.PI / 180), a = held(HELD.high, tall, 16 / 9), [x, y] = seen(a, tall, 16 / 9, [0, LCD.y, LCD.z]); assert.ok(Math.abs(x - .66) < .012 && Math.abs(y - .74) < .012, `${x} ${y}`)
  let top = 1; each(tool.bins.tool, (...p) => { top = Math.min(top, seen(a, tall, 16 / 9, p)[1]) }); assert.ok(top > .58, `top at ${top}`)
})
test('on a narrow phone the whole housing stays in the picture', () => {
  const tall = Math.tan(32 * Math.PI / 180), wide = 390 / 844; for (const h of [HELD.high, HELD.low]) { const a = held(h, tall, wide); for (const x of [-.079, .079]) for (const y of [-.060, .060]) for (const z of [-.036, .03]) { const p = seen(a, tall, wide, [x, y, z]); assert.ok(p[0] > 0 && p[0] < 1 && p[1] < 1, `${p}`) } }
})
test('raising and turning never jump from one frame to the next', () => {
  const m = createMotion(); let was = null; for (let i = 0; i < 400; i++) { m.update(1 / 60, {speed: i % 90 < 45 ? 3 : 0, raise: i > 60 && i < 200 ? 1 : 0, turn: {x: i % 50 < 20 ? 4 : -2, y: 0}, storm: i > 250 ? 1 : 0}); if (was) assert.ok(Math.hypot(m.at.x - was.x, m.at.y - was.y, m.at.z - was.z) < .034 && Math.abs(m.at.yaw - was.yaw) < .06); was = {...m.at} }
})
test('loose things swing in the storm, softly, and come to rest', () => {
  const uniforms = {uLampIn: {value: new T.Color()}, uLampOut: {value: new T.Color()}, uLampMast: {value: new T.Color()}, uBulb: {value: [new T.Vector3(), new T.Vector3()]}, groundColor: {value: new T.Color()}, skyColor: {value: new T.Color()}}
  const loose = createLoose({bins: {}, mesh: () => new T.Object3D(), paint: {uniforms}, hull: new T.Group()}); let most = 0, was = 0
  let clinks = 0, late = 0
  for (let i = 0; i < 3600; i++) { loose.update(1 / 60, {storm: i < 2400 ? 1 : 0, within: 1}); for (const e of loose.events) { clinks++; if (i > 3300) late++; assert.ok(e.level > 0 && e.level <= 1) } loose.events.length = 0; const a = loose.items[0].m.rotation.x; assert.ok(Math.abs(a - was) < .05); was = a; if (i < 2400) most = Math.max(most, Math.abs(a)) }
  assert.ok(clinks > 4 && clinks < 160, `clinks ${clinks}`); assert.equal(late, 0)
  assert.ok(most > .04 && most < .5, `swings ${most}`); assert.ok(Math.abs(loose.items[0].m.rotation.x) < .01)
})
test('lamps are where the shape has them', () => { let near = 9; each(pod.bins.hull, (x, y, z, i) => { if (pod.bins.hull.tag[i * 4] === M.lamp) near = Math.min(near, Math.hypot(x - LAMPS.mast.x, y - LAMPS.mast.y, z - LAMPS.mast.z)) }); assert.ok(near < .06) })
test('in a storm the lamps are drawn over it: seen from 25 m, not from inside, not in clean air', () => {
  const scene = new T.Scene(), group = new T.Group(); let drawn = null, before = 0; scene.onAfterRender = () => { before++ }
  const renderer = {autoClear: true, info: {autoReset: true}, getRenderTarget: () => null, render(s) { drawn = [...s.children[0].geometry.attributes.shine.array] }}, one = c => c.setRGB(1, .6, .3), beacon = createBeacon({renderer, scene, group, lamps: [one, one, one]}), camera = {isPerspectiveCamera: true}
  const look = (storm, z, within = 0) => { drawn = null; for (let i = 0; i < 5; i++) beacon.update(1 / 60, {eye: new T.Vector3(0, 1.7, z), storm, within, open: 1}); scene.onAfterRender(renderer, scene, camera); return drawn }
  assert.equal(look(0, 10), null); const near = look(1, 10), far = look(1, 26); assert.ok(near[0] > .5 && near[4] > .4 && near[8] > .1); assert.ok(far[0] > .08 && far[0] < near[0]); assert.ok(look(1, 80)[0] < .004); assert.equal(look(1, 0, 1), null); assert.ok(look(1, -10)[4] < .01, 'the lamp over the door is not seen from behind')
  assert.ok(before >= 5, 'what hung there before still runs'); let was = 0; for (let i = 0; i < 300; i++) { beacon.update(1 / 60, {eye: new T.Vector3(0, 1.7, 12), storm: i / 300, within: 0, open: 1}); drawn = [0]; scene.onAfterRender(renderer, scene, camera); assert.ok(Math.abs(drawn[0] - was) < .03); was = drawn[0] }
})
test('slammed, the door is shut at once and opens again as always', () => { const d = createDoor(false); d.ask(true); for (let i = 0; i < 200; i++) d.update(1 / 60); assert.ok(d.open > .99); d.slam(); assert.equal(d.open, 0); assert.equal(d.busy, false); d.ask(true); for (let i = 0; i < 170; i++) d.update(1 / 60); assert.ok(d.open > .97) })
test('the pod asks the valley\'s sun behind itself, whichever way the world has set it up', async () => {
  const before = T.ShaderChunk.shadowmap_pars_fragment, {createSun} = await import('../../src/world/sun.js'); assert.ok(createSun && before)
  const told = splitShadow('#include <shadowmap_pars_fragment>\n#include <lights_fragment_begin>', T.ShaderChunk)
  assert.ok(told.includes('vSunShadowWorldPosition.xyz + sunDirection * uReach +')); assert.equal(told.match(/directLight\.color \*= pdShade \* pdSun/g).length >= 1, true); assert.ok(!told.includes('#include <lights_fragment_begin>'))
})
test('the bulb at the window swings clear of pane and heads', () => {
  const b = LOOSE.bulb2, reach = Math.sin(.55) * b.long + .055 // .55 is as far as a pendulum goes in loose.js
  assert.ok(b.z - reach > -HULL.deep + .052 + .01, 'pane'); assert.ok(b.z + reach < ROOM.back + .3 - .12, 'a head at the desk'); assert.ok(Math.abs(b.x) + reach < PANE.half)
})

test('touch controls leave the whole scanner display visible when lowered and raised', () => {
  for (const [w, h, x, y] of [[390, 844, 16, 726], [320, 568, 16, 450], [667, 375, 489, 203], [1024, 768, 845, 596]]) {
    const room = {right: x > w / 2 ? 2 * x / w - 1 : 1, bottom: x > w / 2 ? 1 : 2 * y / h - 1}
    const tall = Math.tan((w > h ? 32 : 37) * Math.PI / 180)
    for (const pose of [HELD.low, HELD.high]) {
      const at = held(pose, tall, w / h, {}, room)
      for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
        const [u, v] = seen(at, tall, w / h, [dx * LCD.w / 2, LCD.y + dy * LCD.h / 2, LCD.z])
        assert.ok(u > 0 && v > .5 && (u * w < x || v * h < y), `${w}×${h} at ${[u, v]}`)
      }
    }
  }
})
