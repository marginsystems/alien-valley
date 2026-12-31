// The pod and the scanner in the real game, as somebody sees them who plays: the bot plays, and the moments that matter are
// drawn for a desk, an upright phone and one on its side.
//   mergestorm run --size full --wait 1800 --fetch 'shots/**' -- "npx vite build && node tools/pod/game.mjs shots/game 5"
import {mkdirSync} from 'node:fs'
import {open} from '../film/browser.mjs'
const [out = 'shots/game', minutes = 5] = process.argv.slice(2), SIZES = {desk: [1720, 967], tall: [390, 844], flat: [844, 390]}; mkdirSync(out, {recursive: true})
const {page, errors, close} = await open('?play&quality=1&valley=1', {width: 1720, height: 967})
await page.evaluate(() => { const g = game(); g.ready = true; for (let i = 0; i < 150; i++) g.advance(1 / 60, null); g.begin(); window.bot = new parts.Bot(g); window.clock = 0; window.had = {} })
// Plays on until something worth a picture happens, twenty seconds at most.
const next = () => page.evaluate(() => {
  const g = game(), once = (k, on) => on && !had[k] ? (had[k] = true, k) : null
  for (let i = 0; i < 1200; i++) {
    g.advance(1 / 60, bot.update(1 / 60)); clock += 1 / 60; const s = g.scanner, eta = g.storm.eta, n = g.storms ?? 0
    const k = once('scan' + g.found.size, s.on && s.share > .5 && g.found.size < 3) ?? once('stored' + g.found.size, g.found.size && g.found.size < 3 && s.raise > .8 && !s.on) ?? once('coming', g.storm.phase === 'coming' && eta < 30) ?? once('home' + n, g.storm.phase === 'coming' && g.inside > .9 && n < 3) ?? once('storm' + n, g.storm.phase === 'here' && g.inside > .9 && g.pod.open < .02 && (had.since = (had.since ?? 0) + 1 / 60) > 9 * n && n < 3) ?? once('after', had.storm1 && g.storm.phase === 'calm' && g.inside < .1)
    if (k || g.state === 'end') { g.draw(1 / 60); return {k: k ?? 'end', at: clock} }
  } g.draw(1 / 60); return {k: null, at: clock}
})
for (;;) {
  const {k, at} = await next(); if (k) { for (const [name, [width, height]] of Object.entries(SIZES)) { await page.setViewportSize({width, height}); await page.evaluate(() => { dispatchEvent(new Event('resize')); for (let i = 0; i < 3; i++) step(1 / 60, null) }); await page.screenshot({path: `${out}/${k}-${name}.jpg`, type: 'jpeg', quality: 90}) } await page.setViewportSize({width: 1720, height: 967}); console.log(at.toFixed(0) + ' s', k) }
  if (k === 'end' || at > minutes * 60) break
}
console.log('errors', errors.length, errors.slice(0, 3).join(' | ')); await close(); process.exit(errors.length ? 1 : 0)
