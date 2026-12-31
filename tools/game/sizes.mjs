// The page at two window sizes, with the game's own clock stopped: node tools/game/sizes.mjs out
// Title, a walk with the words on, the guide half full, the pause and the end, at 1720 x 900 and on a phone.
import {mkdirSync} from 'node:fs'
import {open} from '../film/browser.mjs'
const [out = 'shots/sizes'] = process.argv.slice(2); mkdirSync(out, {recursive: true})
for (const [name, width, height, phone] of [['wide', 1720, 900, false], ['phone', 390, 844, true], ['flat', 844, 390, true]]) {
  const {page, errors, close} = await open('?play&quality=0', {width, height, phone}), shot = n => page.screenshot({path: `${out}/${name}-${n}.jpg`, type: 'jpeg', quality: 90, timeout: 240000}), pass = (s, want = null) => page.evaluate(([s, want]) => { for (let i = 0; i < s * 30; i++) game().advance(1 / 30, want); game().draw(1 / 30) }, [s, want])
  await page.evaluate(() => { game().ready = true; document.querySelector('#veil').remove(); document.body.classList.remove('film') }); await pass(1.5); await shot('1-title')
  await page.evaluate(() => game().begin()); await pass(9); await shot('2-out')
  await page.evaluate(async () => { const g = game(); await g.prepare(0); for (const k of g.valley.species) if (k.wave === 0) { const m = g.born(k, {x: g.home.x, z: g.home.z - 60, heading: 1}, {herd: null}); g.world.weather?.still(); const page = parts.plate(m, {renderer: g.renderer, scene: g.scene, sun: g.world.sun.direction, draw: c => g.renderer.render(g.scene, c)}); g.found.set(k, {page, at: 0}); if (k.form !== 'crab') g.stored.add(k); m.dispose() } g.finds.set(g.finds.list[0]); g.advance(1 / 60, {x: 0, z: 0, turnX: 0, turnY: 0, hits: ['Tab']}) }); await pass(1.2); await page.waitForTimeout(900); await shot('3-guide')
  // What does not fit, and boxes that scroll inside the page.
  console.log(name, await page.evaluate(() => JSON.stringify({wide: document.documentElement.scrollWidth - innerWidth, high: document.documentElement.scrollHeight - innerHeight, scrolls: [...document.querySelectorAll('*')].filter(e => e.scrollHeight > e.clientHeight + 2 && /auto|scroll/.test(getComputedStyle(e).overflowY)).map(e => (e.id || e.className || e.tagName) + ' ' + (e.scrollHeight - e.clientHeight))})), 'errors', errors.length)
  await page.evaluate(() => { game().reading = false; game().advance(1 / 60, null); parts.hud.pause.set(true) }); await pass(1.2); await page.waitForTimeout(700); await shot('4-pause')
  await page.evaluate(() => { parts.hud.pause.set(false); parts.hud.end.set(true) }); await pass(1.2); await page.waitForTimeout(700); await shot('5-end'); await close()
}
process.exit(0)
