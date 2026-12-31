import test from 'node:test'
import assert from 'node:assert/strict'
import {Group, ShaderLib, Vector3} from 'three'
import {grow} from '../../src/animal/genome.js'
import {Walker} from '../../src/animal/walker.js'
import {assemble} from '../../src/animal/assemble.js'
import {Creature} from '../../src/animal/creature.js'
import {createSkin} from '../../src/skin/index.js'

function uniforms(material) {
  const shader = {...ShaderLib.physical, uniforms: {}}
  material.onBeforeCompile(shader)
  return shader.uniforms
}

test('the true sockets and muzzle go to the skin and follow the rest frame', () => {
  const ground = {half: 1e4, height: () => 0}, scene = new Group()
  const plan = grow(3, {form: 'crawler'}), rest = new Walker(plan, ground)
  const body = assemble(plan, rest), {face} = body
  const base = createSkin({plan}), skin = createSkin({plan, twin: base})
  const actor = new Creature({plan, body}, {ground, scene, skin, place: {x: 2, z: 5, heading: 1}})
  try {
    const u = uniforms(skin.material), eye = uniforms(skin.eye), L = plan.head.length
    assert.equal(uniforms(base.material).faceEye.value.w, 0)
    assert.equal(face.orbits.length, 2)
    assert.deepEqual(u.faceNose.value.toArray().slice(0, 3), face.nose)
    assert.ok(face.nose[0] > 0 && face.nose[2] > .7)
    assert.deepEqual(face.frame, [rest.head.base.y, rest.head.base.z, rest.head.up.y, rest.head.up.z])
    const first = u.faceEye.value.clone()
    actor.walker.want.speed = plan.walk
    for (let i = 0; i < 37; i++) actor.update(1 / 60)
    actor.walker.head.blink = .5
    actor.follow(1 / 60)
    assert.equal(eye.eyeClosure.value, 1)
    assert.deepEqual(u.faceEye.value, first)
    const h = actor.walker.head
    for (const [i, e] of actor.eyes.entries()) {
      const q = i < 2 ? u.faceEye.value : u.faceRear.value
      const actual = new Vector3().setFromMatrixPosition(e.matrix)
      const expected = h.base.clone().addScaledVector(h.side, (i % 2 ? -1 : 1) * L * q.x)
        .addScaledVector(h.up, L * q.y).addScaledVector(h.dir, L * q.z)
      assert.ok(actual.distanceTo(expected) < 1e-6)
      assert.ok(Math.abs(q.w * L - actor.eyesAt[i].r) < 1e-6)
    }
    actor.walker.head.blink = 0
    actor.follow(0)
    assert.equal(eye.eyeClosure.value, 0)
  } finally { actor.dispose(); base.dispose() }
})

test('a single eye pair shares its rim placement on a beak, plain bodies need no landmarks', () => {
  const plan = grow(12, {form: 'strider'})
  plan.head.beak = true
  const skin = createSkin({plan}), u = uniforms(skin.material)
  try {
    assert.equal(u.faceEye.value.w, 0)
    const orbit = [.17, .081, .31, .062]
    skin.face({frame: [1, .5, .8, .6], orbits: [orbit], nose: [.17, .1, .3]})
    assert.deepEqual(u.faceEye.value.toArray(), orbit)
    assert.deepEqual(u.faceRear.value, u.faceEye.value)
    assert.equal(u.faceNose.value.w, 0)
  } finally { skin.dispose() }
})

test('guard hairs grow in mirrored pairs and pivot with the eyelid through a blink', () => {
  const plan = grow(12, {form: 'strider'}), ground = {half: 1e4, height: () => 0}
  const body = assemble(plan, new Walker(plan, ground))
  const actor = new Creature({plan, body}, {ground, scene: new Group(), skin: createSkin({plan})})
  try {
    const lid = actor.rig.ids.lids[0], roots = body.sheets.filter(i => body.bone[i * 4] === lid)
    assert.ok(roots.length > 5 && roots.length <= 11)
    const point = (i, blink) => {
      actor.walker.head.blink = blink
      actor.follow(0)
      actor.mesh.updateMatrixWorld(true)
      actor.mesh.skeleton.update()
      return actor.mesh.getVertexPosition(i, new Vector3())
    }
    for (const i of roots) {
      const other = actor.rig.ids.lids[1]
      let j = i + 1
      while (j * 4 < body.bone.length && body.bone[j * 4] === lid) j++
      assert.equal(body.bone[j * 4], other)
      const left = point(i, 0), right = point(j, 0)
      assert.ok(Math.abs(left.x + right.x) < 1e-5)
      assert.ok(left.distanceTo(point(i, .5)) > .37 * actor.eyesAt[0].r)
      assert.ok(left.distanceTo(point(i, 1)) < 1e-5)
    }
  } finally { actor.dispose() }
})
