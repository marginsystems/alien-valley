// Draws shots of the film as pictures: node tools/film/reel.mjs out "name name" fps width height [part/parts] [mode]
// A shot may also be written out as JSON.
import {mkdirSync, readFileSync} from 'node:fs'
import {spawnSync} from 'node:child_process'
import {open, snap} from './browser.mjs'
// With FFMPEG=module the pictures become one film per shot where they are drawn, and only the films travel.
const ffmpeg = process.env.FFMPEG ? (await import('@ffmpeg-installer/ffmpeg')).default.path : null
const [out = 'shots/reel', list = '', fps = '12', width = '480', height = '270', part = '0/1', mode = 'real'] = process.argv.slice(2), [me, all] = part.split('/').map(Number)
const {page, close} = await open(`?film&${mode}`, {width: +width, height: +height})
const named = list.endsWith('.json') ? JSON.parse(readFileSync(list, 'utf8')) : null, names = named ? Object.keys(named) : list ? list.split(' ') : await page.evaluate(() => film.reel.names)
console.log(await page.evaluate(() => { const g = film.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : 'unknown card' }))
let n = 0; for (const name of names) {
  if (!named && n++ % all !== me && all > 1 && names.length >= all) continue
  mkdirSync(`${out}/${name}`, {recursive: true}); const t0 = Date.now(), {secs, cast} = await page.evaluate(s => film.reel.open(s), named ? named[name] : name), count = Math.round(secs * +fps), split = !(names.length >= all) && all > 1
  const t1 = Date.now(), lo = split ? Math.floor(count * me / all) : 0, hi = split ? Math.floor(count * (me + 1) / all) : count
  for (let i = 0; i < hi; i++) {
    await page.evaluate(([dt, draw]) => { film.reel.advance(dt); film.world.update(dt, film.camera, film.now.focus, film.now.size * 1.15); if (draw) film.renderer.render(film.scene, film.camera) }, [1 / +fps, i >= lo])
    if (i >= lo) await snap(page, `${out}/${name}/${String(i).padStart(4, '0')}.jpg`, +width > 1000 ? 95 : 82)
  }
  if (ffmpeg) { const e = spawnSync(ffmpeg, ['-y', '-loglevel', 'error', '-framerate', fps, '-i', `${out}/${name}/%04d.jpg`, '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', '-pix_fmt', 'yuv420p', `${out}/${name}.mp4`], {encoding: 'utf8'}); if (e.status) console.log('ffmpeg:', e.stderr) }
  console.log(name, cast.join(', '), 'open', t1 - t0, 'ms, per picture', Math.round((Date.now() - t1) / Math.max(1, hi - lo)), 'ms')
}
await close()
