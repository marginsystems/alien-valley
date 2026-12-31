// After a build: node tools/skin/cost.mjs shots/cost [both|body|frames|software|encounter|encounter-software] [dist]
// Use an exclusive NVIDIA box for frames. The software modes check the route and draw cost on Linux.
// 'encounter' faces the first breach. Keep the 13 walkers in view in addition to the wildlife.
import {mkdirSync, writeFileSync} from 'node:fs'
import {open, snap} from '../film/browser.mjs'

const [out = 'shots/cost', mode = 'both', root = 'dist'] = process.argv.slice(2)
const software = mode === 'software' || mode === 'encounter-software'
const encounter = mode === 'encounter' || mode === 'encounter-software'
if (!software && !encounter && !['body', 'frames', 'both'].includes(mode)) throw new Error('Unknown timing mode')
if (mode !== 'body') process.env.FREE = '1'
mkdirSync(out, {recursive: true})

async function body() {
  const {make, valley} = game(), {seed, form, coat} = valley.species.find(k => k.form === 'grazer')
  const ms = []
  let vertices, triangles
  // The first herd is already in the scene. Ask the nursery directly, bypassing the game's body cache.
  for (let i = 0; i < 8; i++) {
    const start = performance.now(), grown = await make.grow(seed, {form, coat})
    const elapsed = performance.now() - start
    if (!Number.isInteger(grown.id)) throw new Error('No worker job ID. The page grew this body itself.')
    if (i) ms.push(elapsed)
    vertices = grown.body.position.length / 3
    triangles = grown.body.index.length / 3
  }
  return {seed, form, vertices, triangles, ms}
}

async function frames({software, encounter}) {
  const g = game(), p = g.player, {camera, renderer, world, T} = parts
  await g.prepare(1)
  await g.prepare(2)
  if (encounter) {
    g.begin()
    await g.wildlife?.ready
    await world.prepareDay(1)
    if (g.wildlife && g.wildlife.animals.length !== 7) throw new Error('Wildlife missing')
  }
  g.empty()
  const [x, z, heading, high, pitch] = encounter ? [15, 37.6, 1.433, 2.5, .042] : [21, 40, Math.PI, 3.5, -.24]
  const s = encounter ? Math.sin(heading) : 0, c = encounter ? Math.cos(heading) : -1
  // Track the herd broadside, with small animals in front and the giant behind.
  // The hand scanner is left out so it cannot cover the front row.
  const rows = [
    [7, 4.8, ['crawler', 'crab', 'crawler']],
    [12, 6, ['grazer', 'runner', 'strider', 'grazer']],
    [19, 7.5, ['hexer', 'runner', 'strand', 'hexer', 'strider']],
    [31, 0, ['giant']]
  ]
  for (const [distance, gap, forms] of rows) forms.forEach((form, i) => {
    const kind = g.valley.species.find(k => k.form === form)
    const right = gap * (i - (forms.length - 1) / 2), forward = distance + (encounter ? 3 : 0)
    const a = g.born(kind, {x: x + s * forward - c * right, z: z + c * forward + s * right, heading: heading - Math.PI / 2})
    a.walker.want.speed = .8
    g.passers.push({a, kind, w: a.walker})
  })
  p.place({x, z, y: world.ground.height(x, z) + high, heading}, pitch)
  const {info} = renderer, reset = info.autoReset, centre = new T.Vector3()
  const ms = [], calls = [], triangles = [], dt = 1 / 120
  const warm = software ? 3 : 180, count = software ? 12 : 600
  const gl = renderer.getContext(), pixel = new Uint8Array(4)
  const room = {live: true, turn: 1, clock: software ? 15.2 : 11.2}
  let start, breaches = 0
  try {
    info.autoReset = false
    for (let f = -warm; f <= count; f++) {
      await new Promise(requestAnimationFrame)
      const now = performance.now()
      if (f > 0) ms.push(now - start)
      if (f === count) break
      start = now
      info.reset()
      const offset = .8 * (f + warm) * dt
      p.pos.x = x - c * offset
      p.pos.z = z + s * offset
      p.compose(dt)
      for (const {a} of g.passers) a.update(dt, world)
      if (encounter && g.wildlife) {
        g.wildlife.update(dt, room)
        room.clock += dt
      }
      g.draw(dt)
      // llvmpipe can queue seconds of work while requestAnimationFrame keeps ticking.
      if (software) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
      if (f < 0) continue
      for (const {a} of g.passers) {
        centre.copy(a.focus).project(camera)
        if (!a.mesh.visible || Math.max(Math.abs(centre.x), Math.abs(centre.y), Math.abs(centre.z)) > 1) throw new Error(a.plan.form + ' out of frame')
      }
      if (encounter && g.wildlife) {
        const worm = g.wildlife.animals.find(a => a.plan.form === 'sandworm' && a.mesh.visible)
        if (!worm || !g.planes.intersectsSphere(worm.mesh.boundingSphere)) throw new Error('Breach is out of frame')
        breaches++
      }
      calls.push(info.render.calls)
      triangles.push(info.render.triangles)
    }
    return {animals: g.passers.length, breaches, ms, calls, triangles}
  } finally {
    info.autoReset = reset
    for (const {a} of g.passers) a.dispose()
    g.passers = []
  }
}

const stats = samples => {
  const sorted = [...samples].sort((a, b) => a - b)
  const q = p => +sorted[Math.ceil(p * sorted.length) - 1].toFixed(3)
  return {count: sorted.length, median: q(.5), p95: q(.95)}
}
async function main() {
  const {page, errors, close} = await open('?mute&play&bare=tool&valley=1&quality=1', {root, width: 320, height: 180})
  try {
    await page.setViewportSize({width: 1920, height: 1080})
    await page.evaluate(() => parts.renderer.setSize(1920, 1080, false))
    const report = await page.evaluate(() => {
      const gl = parts.renderer.getContext(), ext = gl.getExtension('WEBGL_debug_renderer_info')
      return {renderer: ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL), width: gl.drawingBufferWidth, height: gl.drawingBufferHeight, samples: gl.getParameter(gl.SAMPLES)}
    })
    console.log(report)
    if (mode !== 'body' && !software && (!/NVIDIA/i.test(report.renderer) || report.width !== 1920 || report.height !== 1080)) throw new Error('Expected NVIDIA at 1920x1080')
    if (mode !== 'frames' && !encounter) {
      const sample = await page.evaluate(body)
      report.body = {...sample, workerMs: stats(sample.ms)}
      console.log(report.body)
    }
    if (mode !== 'body') {
      const {animals, breaches, ms, calls, triangles} = await page.evaluate(frames, {software, encounter})
      report.frames = {animals, encounter, breaches, synchronous: software, frameMs: stats(ms), calls: stats(calls), triangles: stats(triangles)}
      console.log(report.frames)
      await snap(page, out + '/herd.jpg', 94)
    }
    writeFileSync(out + '/report.json', JSON.stringify({...report, errors}, null, 2))
    if (errors.length) throw new Error(errors[0])
  } finally { await close() }
}
main().catch(e => { console.error(e); process.exit(1) })
