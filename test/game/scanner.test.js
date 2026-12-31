import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Vector3, Vector4} from 'three'
import {facts} from '../../src/game/game.js'
import {Scanner} from '../../src/game/scan.js'
import {Hud} from '../../src/game/ui.js'
import {mph, valley} from '../../src/game/valley.js'

test('species cards and the guide give top speeds in mph and lengths in metres', () => {
  assert.equal(mph(0), '0 mph')
  assert.equal(mph(10), '22 mph')
  assert.equal(mph(26.8224), '60 mph')
  for (const kind of valley(1).species) {
    const v = kind.plan.top, text = facts(kind)
    assert.match(text, / m at the hip/)
    assert.ok(text.endsWith(mph(v)))
    assert.equal(kind.plan.top, v)
  }
})

test('the sweep fades on release, resumes the reading and completes only once', () => {
  const s = new Scanner({height: () => 0})
  const kind = {}, skin = {scan: new Vector4()}, a = {focus: new Vector3(0, 1, 5), size: 2, wear: {span: [-2, 2]}, skin}
  const m = {kind, a}, known = new Set(), eye = new Vector3(0, 1, 0), dir = new Vector3(0, 0, 1)
  const update = want => s.update(1 / 60, {eye, dir, minds: [m], known, want})
  for (let i = 0; i < 110; i++) update(true)
  const share = s.share, start = skin.scan.x
  assert.ok(share > .3 && share < .7 && skin.scan.y > .7)
  update(true)
  assert.ok(skin.scan.x > start)
  for (let i = 0; i < 65; i++) update(false)
  assert.ok(s.share < share && s.share > 0 && !s.on)
  assert.equal(skin.scan.y, 0)
  let readings = 0
  for (let i = 0; i < 600; i++) {
    const done = update(true)
    if (done) { assert.equal(done, m); readings++; known.add(kind) }
  }
  assert.equal(readings, 1)
  assert.equal(s.share, 0)
  assert.equal(skin.scan.y, 0)
})

test('the ring keeps partial progress but gives the caption room when the button is released', () => {
  const hud = {tag: {say(text) { this.text = text }}, bar: {style: {}}, percent: {}, line: {set(on) { this.on = on }}}
  const aim = {close: true, quiet: true, share: .638, name: 'Unknown', line: 'Hold to scan'}
  Hud.prototype.aim.call(hud, aim)
  assert.equal(hud.bar.style.strokeDashoffset, '36.20')
  assert.equal(hud.percent.textContent, '63%')
  assert.equal(hud.tag.text, '')
  Hud.prototype.aim.call(hud, {...aim, quiet: false})
  assert.match(hud.tag.text, /Hold to scan/)
  assert.equal(hud.percent.textContent, '')
  assert.ok(hud.line.on)
  Hud.prototype.aim.call(hud, aim)
  Hud.prototype.aim.call(hud, null)
  assert.equal(hud.percent.textContent, '')
  assert.ok(!hud.line.on)
})
