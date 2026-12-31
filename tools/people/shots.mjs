// Pictures of the people bench into shots/people, on a test machine:
//   mergestorm run --wait 1800 --fetch 'shots/**' -- "sh tools/pod/setup.sh; node tools/people/shots.mjs q=0 four walk run"
// q= quality of the valley, hour= 0..2, ask=plain takes the public movement, out= folder, lanes= pages side by side.
import {chromium} from 'playwright'
import {createServer} from 'vite'
import {mkdirSync, writeFileSync} from 'node:fs'
import {VIEWS} from './views.js'
process.env.PLAYWRIGHT_BROWSERS_PATH ??= '/tmp/pw'
const args = process.argv.slice(2), option = (k, d) => args.find(a => a.startsWith(k + '='))?.slice(k.length + 1) ?? d, names = args.filter(a => !a.includes('=')), out = option('out', 'shots/people'), hour = +option('hour', 0), lanes = +option('lanes', 2), list = Object.keys(VIEWS).filter(n => !names.length || names.includes(n)); mkdirSync(out, {recursive: true})
const server = await createServer({configFile: false, root: process.cwd(), server: {port: 5398, hmr: false, watch: null}, logLevel: 'error'}); await server.listen()
const box = process.env.MERGESTORM_BOX === '1'; let bad = 0, page0; const browser = await chromium.launch({args: ['--mute-audio', '--disable-dev-shm-usage', ...(box ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : [])]})
async function lane(mine) {
  if (!mine.length) return; const page = await browser.newPage({viewport: {width: 640, height: 480}}), t0 = Date.now(); page0 ??= page; page.setDefaultTimeout(600000)
  page.on('console', m => { if ((m.type() === 'error' || m.type() === 'warning') && !/GPU stall|swiftshader/i.test(m.text())) { console.log(m.type(), m.text().slice(0, 3000)); if (m.type() === 'error') bad++ } }); page.on('pageerror', e => { console.log('page error', e.message, e.stack?.slice(0, 900)); bad++ })
  await page.goto(`http://localhost:5398/tools/people/index.html?quality=${option('q', 1)}&${option('ask', '')}`); await page.waitForFunction(() => window.ready, null, {timeout: 400000}); console.log('ready', ((Date.now() - t0) / 1000).toFixed(1), 's', await page.evaluate(() => `${bench.engine}, people made in ${bench.made} ms`)); if (hour) await page.evaluate(h => bench.hour(h), hour)
  for (const n of mine) { const t = Date.now(), r = await page.evaluate(v => { const s = bench.start; return bench.shoot({...v, actors: v.actors.map(a => ({x: s.x + (a.dx ?? 0), z: s.z + (a.dz ?? 0), ...a}))}) }, VIEWS[n]); writeFileSync(`${out}/${n}${hour ? '-' + hour : ''}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64')); console.log(n, r.calls, 'calls', (r.triangles / 1e6).toFixed(2), 'M triangles', ((Date.now() - t) / 1000).toFixed(1), 's') }
}
const split = Array.from({length: Math.min(lanes, list.length)}, () => []); list.forEach((n, i) => split[i % split.length].push(n)); await Promise.all(split.map(lane))
if (option('cost')) for (const [n, path, far] of [[1, 'walk', 4], [4, 'run', 6], [11, 'run', 8], [11, 'walk', 45]]) console.log('cost', n, path, far, 'm:', (await page0.evaluate(a => bench.cost(...a), [n, path, far])).ms.toFixed(3), 'ms a person on this machine')
await browser.close(); await server.close(); process.exit(bad ? 1 : 0)
