// The heat view inside the game itself, once the game calls it: they come, you turn, look, scan. node tools/heat/game.mjs [out], after `vite build`.
import {mkdirSync} from 'node:fs'
import {open, snap} from '../film/browser.mjs'
const out = process.argv[2] ?? 'shots/heat/game'; mkdirSync(out, {recursive: true})
const {page, errors, close} = await open('?play&quality=1', {width: 960, height: 540}), run = (f, x) => page.evaluate(f, x), say = (...a) => console.log(...a)
await run(async () => {
  const g = game(), nothing = {x: 0, z: 0, turnX: 0, turnY: 0, hits: []}; g.ready = true; g.begin(); window.nothing = nothing
  // Out of the door and a little on, without a picture.
  window.go = (secs, want = {}) => { for (let t = 0; t < secs; t += 1 / 30) { const w = typeof want === 'function' ? want(t) : want; g.advance(1 / 30, {...nothing, ...w}); parts.heat.advance?.(1 / 30) } }
  window.ghosts = () => g.minds.filter(m => m.a.veiled).map(m => { const p = g.player, dx = m.w.x - p.pos.x, dz = m.w.z - p.pos.z; return {name: m.kind.name, do: m.do, far: +Math.hypot(dx, dz).toFixed(1), behind: +Math.cos(Math.atan2(dx, dz) - p.yaw).toFixed(2)} })
  window.face = m => { const p = g.player, a = m.a.focus, d = Math.hypot(a.x - p.eye.x, a.z - p.eye.z); p.yaw = Math.atan2(a.x - p.eye.x, a.z - p.eye.z); p.pitch = Math.atan2(a.y - p.eye.y, d) }
  go(2.6); go(5, {z: 1}); for (const m of g.minds.filter(m => m.a.veiled)) g.lose(m); await g.haunt(); go(1)
})
say('both here', JSON.stringify(await run(() => { go(1); return ghosts() })))
for (let i = 0; i < 4; i++) say(`${(i + 1) * 9} s`, JSON.stringify(await run(() => { go(9); return ghosts() })))
await run(() => { game().draw(1 / 60) }); await snap(page, `${out}/ahead.jpg`)
say('you turn', JSON.stringify(await run(() => { window.one = game().minds.find(m => m.a.veiled && m.kind.form === 'strider'); go(.5, () => { face(one); return {} }); go(1.2, () => { face(one); return {} }); game().draw(1 / 60); game().draw(1 / 60); return [ghosts(), 'scanner sees', game().scanner.target?.kind.name ?? 'nothing'] }))); await snap(page, `${out}/turned.jpg`)
const shaders = () => run(() => { const old = window.known ?? new Set(), now = parts.renderer.info.programs; window.known = new Set(now.map(p => p.cacheKey)); return [now.length, ...now.filter(p => !old.has(p.cacheKey)).map(p => p.name + ' ' + p.cacheKey.slice(0, 60))] }), before = (await shaders())[0]
say('heat view', JSON.stringify(await run(() => { go(.1, {hits: ['KeyQ']}); go(1, () => { face(one); return {} }); game().draw(1 / 60); return [parts.heat.on, parts.heat.amount, ghosts(), 'scanner sees', game().scanner.target?.kind.name ?? 'nothing'] }))); await snap(page, `${out}/turned_heat.jpg`)
say('shaders before the first look', before, 'after', JSON.stringify(await shaders()))
say('standing still with it', JSON.stringify(await run(() => { let near = 99, came = 0; for (let i = 0; i < 40; i++) { go(1); for (const m of game().minds) if (m.a.veiled) { const d = Math.hypot(m.w.x - game().player.pos.x, m.w.z - game().player.pos.z); near = Math.min(near, d); if (m.do === 'visit') came++ } } return {nearest: +near.toFixed(1), visiting: came, now: ghosts()} })))
say('scan', JSON.stringify(await run(() => { const g = game(), m = window.near = g.minds.filter(m => m.a.veiled).sort((a, b) => g.player.pos.distanceTo(a.a.focus) - g.player.pos.distanceTo(b.a.focus))[0]; go(2.4, () => { face(m); return {scan: true} }); g.draw(1 / 60); return [m.kind.name, 'share', g.scanner.share, 'found', [...g.sights.keys()].map(k => k.name)] }))); await snap(page, `${out}/scan_heat.jpg`)
say('guide', JSON.stringify(await run(() => { const g = game(), m = near; go(14, () => { face(m); return {scan: true} }); const f = [...g.sights.entries()][0]; if (f) window.pageOf = Object.values(f[1]).find(v => v instanceof HTMLCanvasElement) ?? (f[1] instanceof HTMLCanvasElement ? f[1] : null); return [[...g.sights.keys()].map(k => k.name), !!window.pageOf] })))
const sheet = await run(() => window.pageOf?.toDataURL('image/jpeg', .9)); if (sheet) (await import('node:fs')).writeFileSync(`${out}/guide.jpg`, Buffer.from(sheet.split(',')[1], 'base64'))
await run(() => { parts.heat.zoom = 4; go(1, () => { face(near); return {} }); game().draw(1 / 60) }); await snap(page, `${out}/zoomed.jpg`)
await run(() => { parts.heat.zoom = 1; go(1); for (const [w, h] of [[640, 360], [500, 700], [960, 540]]) { parts.renderer.setSize(w, h, false); parts.camera.aspect = w / h; for (const on of [true, false]) { parts.heat.on = on; go(.5); game().draw(1 / 60) } } parts.heat.on = true; go(.5) }); say('resized')
say('back to plain', JSON.stringify(await run(() => { go(.1, {hits: ['KeyQ']}); go(1, () => { face(near); return {} }); const t = performance.now(); game().draw(1 / 60); return [parts.heat.amount, Math.round(performance.now() - t) + ' ms', ghosts()] }))); await snap(page, `${out}/scan_plain.jpg`)
say('errors', errors.length, errors[0] ?? ''); await close(); process.exit(errors.length ? 1 : 0)
