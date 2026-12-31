import test from 'node:test'
import assert from 'node:assert/strict'

// Workers that answer when the test says so.
const all = []
globalThis.Worker = class { constructor() { all.push(this); this.got = [] } postMessage(m) { this.got.push(m) } finish() { const m = this.got.at(-1); this.onmessage({data: {id: m.id, seed: m.seed}}) } }
const {Nursery} = await import('../../src/animal/creature.js')

test('the next free worker takes the next body', async () => {
  const n = new Nursery({many: 3}), jobs = [1, 2, 3, 4].map(s => n.grow(s))
  assert.deepEqual(all.map(w => w.got.length), [1, 1, 1])
  all[2].finish(); assert.equal((await jobs[2]).seed, 3); assert.deepEqual(all.map(w => w.got.length), [1, 1, 2]); assert.equal(all[2].got[1].seed, 4)
  all[0].finish(); all[1].finish(); all[2].finish(); assert.deepEqual((await Promise.all(jobs)).map(d => d.seed), [1, 2, 3, 4])
})

test('when a worker breaks, another one does its body', async () => {
  const from = all.length, n = new Nursery({many: 2}), a = n.grow(7), b = n.grow(8), [x, y] = all.slice(from)
  x.onerror(); assert.equal(n.hands.length, 1); y.finish(); assert.equal((await b).seed, 8); assert.equal(y.got.at(-1).seed, 7); y.finish(); assert.equal((await a).seed, 7)
})
