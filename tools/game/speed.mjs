// Frame times of the real page while the bot plays: node tools/game/speed.mjs out width height seconds (on a machine with a graphics card)
import {mkdirSync} from 'node:fs'
import {open} from '../film/browser.mjs'
const [out = 'shots/speed', width = 1920, height = 1080, secs = 60, query = ''] = process.argv.slice(2), t0 = Date.now(); mkdirSync(out, {recursive: true})
const {page, errors, close} = await open('?bot' + query, {width: +width, height: +height}); console.log('ready after', Date.now() - t0, 'ms', await page.evaluate(() => { const g = parts.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : '' }))
await page.evaluate(() => { window.times = []; let last = performance.now(); const f = t => { times.push(t - last); last = t; requestAnimationFrame(f) }; requestAnimationFrame(f) })
console.log('loading:', await page.evaluate(() => marks.join(', '))); await page.click('#go'); let n = 0
for (let t = 0; t < +secs; t += 5) {
  await new Promise(r => setTimeout(r, 5000)); await page.screenshot({path: `${out}/${String(++n * 5).padStart(3, '0')}.jpg`, type: 'jpeg', quality: 85})
  console.log(await page.evaluate(() => { const s = times.splice(0).sort((a, b) => a - b), q = k => s[Math.floor(s.length * k)]?.toFixed(1), i = parts.renderer.info.render, g = game(); return `${g.time.toFixed(0)}s ${s.length} frames, half ${q(.5)} ms, 95 % ${q(.95)}, 99 % ${q(.99)}, worst ${s.at(-1)?.toFixed(0)} | calls ${i.calls} triangles ${(i.triangles / 1e6).toFixed(2)} M | found ${g.found.size} storm ${g.storm.phase} ratio ${parts.renderer.getPixelRatio().toFixed(2)}` }))
}
console.log('errors', errors.length); await close(); process.exit(0)
