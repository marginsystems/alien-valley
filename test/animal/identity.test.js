import test from 'node:test'
import assert from 'node:assert/strict'
import {grow} from '../../src/animal/genome.js'
import {valley} from '../../src/game/valley.js'

// Draws for the coat come before the skull, horns, ridge, name and tail.
// Keep the eight hand-picked animals recognizable when adding another marking.
test('the first valley keeps its bodies and seeds', () => {
  const identities = valley(1).species.map(({plan: p}) =>
    [p.form, p.seed, p.name, p.legs, p.head.face, p.extras.ridge, p.skin.seed, p.mass])
  assert.deepEqual(identities, [
    ['grazer', 24, 'Nokzanrus', 4, 'long', 'spines', 808128, 2685],
    ['strider', 12, 'Galr', 2, 'wedge', 'spines', 938792, 125],
    ['crab', 24, 'Unkuphis', 8, 'broad', 'sail', 631669, 1512],
    ['runner', 5, 'Hulvak', 4, 'broad', 'none', 320869, 465],
    ['hexer', 2, 'Torx', 6, 'ram', 'spines', 473906, 319],
    ['crawler', 3, 'Hulgur', 4, 'wedge', 'none', 419878, 393],
    ['giant', 1, 'Draril', 4, 'broad', 'knobs', 682026, 133146],
    ['strand', 8, 'Brodorkan', 8, 'bill', 'knobs', 243427, 1328]
  ])
})

test('the nursery can reconstruct each plan and its calf wears the same colours', () => {
  for (const number of [1, 2, 3, 4]) for (const {seed, form, coat, plan} of valley(number).species) {
    assert.deepEqual(grow(seed, {form, coat}), plan)
    const calf = grow(seed, {form, coat, young: .48})
    for (const key of ['base', 'back', 'belly', 'horn', 'mark', 'display', 'pattern', 'motif', 'eye', 'seed']) {
      assert.equal(calf.skin[key], plan.skin[key], `valley ${number} ${form} ${key}`)
    }
  }
})

test('a valley never draws two neighbouring shades of the same colour', () => {
  const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]))
  // Guard against near duplicates, not just matching hex strings. Judge final
  // colour, including light, haze and tone mapping, with tools/skin/field.mjs.
  const seen = new Set()
  for (let n = 1; n <= 128; n++) {
    const herd = valley(n).species.map(k => k.plan.skin)
    assert.equal(herd.length, 8)
    for (const [i, skin] of herd.entries()) {
      seen.add(skin.base)
      const base = rgb(skin.base)
      assert.ok(Math.hypot(...rgb(skin.back)) < Math.hypot(...base))
      assert.ok(Math.hypot(...rgb(skin.belly)) > Math.hypot(...base))
      for (const other of herd.slice(i + 1)) {
        assert.ok(distance(base, rgb(other.base)) > 40, `valley ${n}: ${skin.base} and ${other.base}`)
      }
    }
  }
  assert.ok(seen.size >= 15)
})
