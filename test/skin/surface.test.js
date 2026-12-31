import test from 'node:test'
import assert from 'node:assert/strict'
import {ShaderLib} from 'three'
import '../../src/world/sun.js'
import {valley} from '../../src/game/valley.js'
import {grow} from '../../src/animal/genome.js'
import {createSkin} from '../../src/skin/index.js'
import {styleOf} from '../../src/skin/fit.js'
import {surfaces} from '../../src/skin/surface.js'

test('six surfaces in the first valley, inherited by calves', () => {
  const seen = new Set()
  for (const {form, coat, seed, plan} of valley(1).species) {
    const calf = grow(seed, {form, coat, young: .48})
    assert.equal(calf.skin.surface, plan.skin.surface)
    assert.equal(calf.skin.eyeSeed, plan.skin.eyeSeed)
    assert.ok(calf.skin.grain < plan.skin.grain)
    seen.add(plan.skin.surface)
  }
  assert.deepEqual(seen, new Set(['fur', 'feathers', 'shell', 'hide', 'scales', 'smooth']))
})

function uniformsFor(material) {
  const shader = {...ShaderLib.physical, uniforms: {}}
  material.onBeforeCompile(shader)
  return shader.uniforms
}

test('coats reuse the three prewarmed skin programs', () => {
  const template = grow(24, {form: 'grazer'})
  const keys = new Set()
  for (const [kind, coats] of [['hide', ['hide', 'fur', 'shell']], ['scales', ['scales', 'feathers', 'shell']], ['smooth', ['smooth']]]) {
    for (const surface of coats) {
      const skin = {...template.skin, kind, surface}
      const wear = createSkin({plan: {...template, skin}})
      try {
        keys.add(wear.material.customProgramCacheKey())
        assert.equal(uniformsFor(wear.material).skinMapSize.value.z, surfaces[surface] ?? 0)
        if (kind === 'scales' && surface !== kind) assert.equal(styleOf(skin).name, surface)
      } finally { wear.dispose() }
    }
  }
  assert.equal(keys.size, 3)
})

test('a herd shares pupil shape, each animal repeats its own iris', () => {
  const plan = grow(5, {form: 'runner'})
  function eye(offset) {
    const wear = createSkin({plan: {...plan, skin: {...plan.skin, seed: plan.skin.seed + offset}}})
    try { return uniformsFor(wear.eye).eyeShape.value } finally { wear.dispose() }
  }
  const first = eye(0)
  assert.deepEqual(first, eye(0))
  for (const offset of [1, 43, 116, 809]) {
    const other = eye(offset)
    assert.equal(first.x, other.x)
    assert.notEqual(first.z, other.z)
  }
})
