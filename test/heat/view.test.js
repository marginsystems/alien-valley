import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync, readdirSync} from 'node:fs'
import {beacon, between, dustyWay, fire, fuller, humData} from '../../src/heat/glsl.js'
import {left, windowFor} from '../../src/heat/trail.js'
import {stirred} from '../../src/heat/veil.js'
import {presence} from '../../src/heat/sound.js'

test('warmth goes from black over red and orange to white, never purple, blue or green', () => {
  let was = -1; for (let i = 0; i <= 100; i++) { const [r, g, b] = fire(i / 100), l = .2126 * r + .7152 * g + .0722 * b; assert.ok(l >= was - 1e-9, `darker at ${i}`); was = l; assert.ok(r >= g && g >= b, `${i}: ${r} ${g} ${b}`) }
  assert.deepEqual(fire(0), [0, 0, 0]); assert.ok(fire(1)[2] > .8)
})
test('the switch never jumps and never shows black', () => {
  for (const up of [true, false]) { let last = null; for (let i = 0; i <= 200; i++) { const k = between(i / 200, up); assert.ok(k.plain + k.warm > .3, `dark at ${i / 200}`); if (last) for (const n of ['plain', 'warm', 'blurPlain', 'blurWarm', 'gain', 'cold', 'drift']) assert.ok(Math.abs(k[n] - last[n]) < .03, `${n} jumps at ${i / 200}`); last = k } }
  const a = between(0, true), b = between(1, true); assert.equal(a.warm, 0); assert.equal(a.plain, 1); assert.equal(b.plain, 0); assert.equal(b.warm, 1); assert.equal(b.blurWarm, 0); assert.equal(b.drift < 1e-9, true)
})
test('a picture that is held is only shown while it is out of focus or faint', () => {
  for (let i = 0; i <= 100; i++) { const up = between(i / 100, true), down = between(i / 100, false); if (up.live === 'plain') assert.equal(up.warm, 0); if (up.live === 'warm' && up.plain > .02) assert.ok(up.blurPlain > .2); if (down.live === 'plain' && down.warm > .02) assert.ok(down.blurWarm > .3); if (down.live === 'warm') assert.ok(down.plain < .02) }
})
test('prints cool in some twenty seconds and never jump', () => { assert.equal(left(0), 1); assert.ok(left(10) > .15); assert.ok(left(20) < .06); assert.equal(left(26), 0); for (let t = 0; t < 27; t += .1) assert.ok(left(t) - left(t + .1) >= 0 && left(t) - left(t + .1) < .03); const a = windowFor(0, 0, 0, 1), b = windowFor(0, 0, 0, 6); assert.ok(a.z - a.wide / 2 < -4, 'prints at your feet'); assert.ok(b.z + b.wide / 2 > 100) })
test('small on screen means fuller and brighter, big means as it is', () => { assert.equal(fuller(200, 1080), 0); assert.ok(fuller(8, 1080) > .8); assert.equal(beacon(200), 0); assert.equal(beacon(4), 1) })
test('dust takes sight only where there is dust', () => {
  const storm = {x: 0, z: 1, front: 50}, at = z => ({x: 0, y: 0, z}); assert.equal(dustyWay(at(0), at(40), storm), 0); assert.equal(dustyWay(at(0), at(100), storm), 50); assert.equal(dustyWay(at(60), at(100), storm), 40); assert.equal(dustyWay(at(100), at(0), storm), 50)
})
test('noise is the same every time and fills its range', () => { const a = humData(16), b = humData(16); assert.deepEqual(a, b); let lo = 255, hi = 0; for (const v of a) { lo = Math.min(lo, v); hi = Math.max(hi, v) } assert.ok(lo < 40 && hi > 215) })
test('a body swirls more the faster it goes', () => { const plan = {walk: 1, top: 5}; assert.ok(stirred(0, 0, plan) < .12); assert.ok(stirred(1, 0, plan) > stirred(.3, 0, plan)); assert.ok(stirred(5, 0, plan) > .9); assert.ok(stirred(9, 3, plan, 1) <= 1) })
test('one hears it behind, hardly in front, and not from afar', () => { assert.ok(presence(6, -1) > .8); assert.ok(presence(6, 1) < .15); assert.equal(presence(30, -1), 0) })
test('no word of another team that the shaders lean on has gone', () => {
  const read = d => readdirSync(new URL(`../../src/${d}/`, import.meta.url)).filter(f => f.endsWith('.js')).map(f => readFileSync(new URL(`../../src/${d}/${f}`, import.meta.url), 'utf8')).join('\n'), world = read('world')
  for (const name of ['uGroundRelief', 'uStrata', 'uStrataMean', 'uDip', 'uRockColour', 'uRockRelief', 'uCover', 'uLandNear', 'uLandFar', 'uNoise', 'uFront', 'landAt', 'scanHigh', 'layersOfRock', "'valley ground'", "'valley rocks'", "'valley sky'", 'varying vec3 vRay', 'varying vec4 vStone', 'varying vec3 vFace', 'varying float vUp', 'varying float vPart', 'varying float vTint', 'varying vec2 vAt', 'varying vec3 vWorld']) assert.ok(world.includes(name), `${name} is no longer in src/world`)
})
