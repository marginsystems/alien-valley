// Takes stills of the skin bench on a Mergestorm machine:
//   node tools/skin/shoot.mjs --size 960x540 'elephant:flank@.6/60 eye@.2/60' 'croc:back@1.5/90'
// grown animals: `w1.2` walks and `r1.2` runs for so many seconds, `c` counts what crawls, `j` checks the shadow.
// look : place @ metres / degrees to the sun, `b.5` bends the legs, `j.05` shakes the soft parts.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync} from 'node:fs'

const args = process.argv.slice(2), take = (name, other) => { const i = args.indexOf('--' + name); return i < 0 ? other : args.splice(i, 2)[1] }
const [w, h] = take('size', '960x540').split('x').map(Number), out = take('out', 'shots'), type = take('type', 'jpeg'), page0 = take('page', '/tools/skin/index.html'), workers = +take('workers', 2), valley = args.includes('--valley') && args.splice(args.indexOf('--valley'), 1)
mkdirSync(out, {recursive: true})
const server = await createServer({server: {port: 5311}, logLevel: 'error', root: process.cwd()}); await server.listen()
const box = process.env.MERGESTORM_BOX === '1'
let bad = 0
async function run(jobs) {
  const browser = await chromium.launch({args: ['--disable-dev-shm-usage', '--mute-audio', ...(box ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : [])]})
  const page = await browser.newPage({viewport: {width: w, height: h}})
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' || m.type() === 'warning') { if (!/GPU stall|swiftshader|Automatic fallback/i.test(t)) { bad++; console.log(m.type(), t.slice(0, 3000)) } } else if (/^(sun|note)/.test(t)) console.log(t) })
  page.on('pageerror', e => { bad++; console.log('page error', e.message, e.stack?.slice(0, 600)) })
  await page.goto('http://localhost:5311' + page0); await page.waitForFunction('window.ready', null, {timeout: 240000})
  if (valley) await page.evaluate(() => window.bench.settle())
  for (const job of jobs) {
    const [look, list] = job.split(':')
    if (look === 'eyes') { // eyes:elephant/50 monitor/120y.5p.2g.3
      for (const one of list.trim().split(/\s+/)) {
        const m = one.match(/^(\w+)\/(\d+)(?:y([-\d.]+))?(?:p([-\d.]+))?(?:g([-\d.]+))?(?:s(\d+))?$/); if (!m) throw new Error('What is ' + one)
        await page.evaluate(o => window.bench.eye(o), {look: m[1], sunAt: +m[2], yaw: +(m[3] || 0), pitch: +(m[4] || 0), gaze: +(m[5] || 0), extra: m[6] ? {seed: +m[6]} : {}})
        const file = `${out}/eye-${one.replace(/\//g, '-')}.jpg`; await page.screenshot({path: file, type: 'jpeg', quality: 90}); console.log(file)
      }
      continue
    }
    if (/^\d/.test(look)) { // a grown animal: 9.giant:flank@.3/60 whole@0/90 knee@1/60w1.2 side@0/40r1
      console.log(JSON.stringify(await page.evaluate(l => window.bench.raise(l), look)))
      for (const one of list.trim().split(/\s+/)) {
        const m = one.match(/^(\w+)@([\d.]+)\/(\d+)(?:w([\d.]+))?(?:r([\d.]+))?([cj])?$/); if (!m) throw new Error('What is ' + one)
        const ms = await page.evaluate(o => window.bench.visit(o), {at: m[1], far: +m[2], sunAt: +m[3], walk: +(m[4] || 0), run: +(m[5] || 0)})
        const file = `${out}/${valley ? 'v' : ''}${look}-${one.replace(/[@/]/g, '-')}.jpg`; await page.screenshot({path: file, type: 'jpeg', quality: 90}); console.log(file, ms + ' ms', m[6] ? JSON.stringify(await page.evaluate(k => k === 'c' ? window.bench.calm() : window.bench.wobble(), m[6])) : '')
      }
      continue
    }
    console.log(JSON.stringify(await page.evaluate(l => window.bench.dress(l), look)))
    for (const one of list.trim().split(/\s+/)) {
      const m = one.match(/^(\w+)@([\d.]+)\/(\d+)(?:b([-\d.]+))?(?:j([\d.]+))?$/); if (!m) throw new Error('What is ' + one)
      const ms = await page.evaluate(o => window.bench.shot(o), {at: m[1], far: +m[2], sunAt: +m[3], bend: +(m[4] || 0), jiggle: +(m[5] || 0)})
      const file = `${out}/${look}-${one.replace(/[@/]/g, '-')}.${type === 'jpeg' ? 'jpg' : 'png'}`
      await page.screenshot({path: file, type, ...(type === 'jpeg' ? {quality: 88} : {})}); console.log(file, ms + ' ms')
    }
  }
  await browser.close()
}
const lanes = Array.from({length: Math.min(workers, args.length)}, () => []); args.forEach((a, i) => lanes[i % lanes.length].push(a))
await Promise.all(lanes.map(run))
await server.close()
process.exit(bad ? 1 : 0)
