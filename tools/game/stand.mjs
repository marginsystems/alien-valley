// Fixed views of the running game: node tools/game/stand.mjs out width "name:x,z,heading,pitch[,seconds]" ... ; x,z "pod" stands at the window
import {mkdirSync} from 'node:fs'
import {open, snap} from '../film/browser.mjs'
const [out = 'shots/stand', width = 1280, ...views] = process.argv.slice(2); mkdirSync(out, {recursive: true}); const {page, errors, close} = await open('?play&quality=1', {width: +width, height: Math.round(width * 9 / 16)})
await page.evaluate(() => { const g = game(); g.ready = true; g.begin(); for (let i = 0; i < 200; i++) g.advance(1 / 60, null) })
for (const v of views) {
  const [name, rest] = v.split(':'), n = rest.split(',').map(Number)
  await page.evaluate(([x, z, heading, pitch, secs = .2]) => { const g = game(), p = g.player; p.pos.x = x; p.pos.z = z; p.pos.y = g.pod.walk(p.pos, 0) ?? g.solid.height(x, z); p.y = p.pos.y; p.vel?.set?.(0, 0, 0); p.yaw = heading; p.pitch = pitch; g.turning = 0; for (let i = 0; i < secs * 60; i++) { g.advance(1 / 60, null); p.yaw = heading; p.pitch = pitch } g.draw(1 / 60) }, n); await snap(page, `${out}/${name}.jpg`)
}
console.log('errors', errors.length, errors[0] ?? ''); await close(); process.exit(0)
