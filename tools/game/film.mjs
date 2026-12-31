// Films takes of the real game, with its words and its sound: node tools/game/film.mjs out "take take" fps width height [part/parts] [query]
// Takes are in takes.js. FFMPEG=module makes one film per take on the machine.
import {mkdirSync, readFileSync, writeFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {open} from '../film/browser.mjs'
const ffmpeg = process.env.FFMPEG ? (await import('@ffmpeg-installer/ffmpeg')).default.path : null
const [out = 'shots/game', list = 'out', fps = '12', width = '640', height = '360', part = '0/1', query = ''] = process.argv.slice(2), [me, all] = part.split('/').map(Number)
for (const [i, name] of list.split(' ').entries()) {
  if (i % all !== me) continue
  const {page, errors, close} = await open(`?play&quality=1${query}`, {width: +width, height: +height}), dir = `${out}/${name}`; mkdirSync(dir, {recursive: true}); let t0 = Date.now()
  await page.exposeFunction('shoot', n => page.screenshot({path: `${dir}/${String(n).padStart(4, '0')}.jpg`, type: 'jpeg', quality: +width > 1000 ? 95 : 82, timeout: 240000}).then(() => n))
  await page.addScriptTag({content: readFileSync(new URL('./takes.js', import.meta.url), 'utf8')}); const secs = await page.evaluate(n => film.open(n), name), t1 = Date.now()
  const {pcm, top} = await page.evaluate(f => film.roll(f), +fps); writeFileSync(`${dir}/sound.pcm`, Buffer.from(pcm, 'base64'))
  if (ffmpeg) { const e = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-framerate', fps, '-i', `${dir}/%04d.jpg`, '-f', 's16le', '-ar', '48000', '-ac', '2', '-i', `${dir}/sound.pcm`, '-c:a', 'aac', '-b:a', '192k', '-shortest', '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', '-pix_fmt', 'yuv420p', `${out}/${name}.mp4`], {encoding: 'utf8'}); if (e.status) console.log('ffmpeg:', e.stderr) }
  console.log(name, secs, 's, scene', t1 - t0, 'ms, per picture', Math.round((Date.now() - t1) / (secs * +fps)), 'ms, loudest', top.toFixed(3), 'errors', errors.length); await close()
}
process.exit(0)
