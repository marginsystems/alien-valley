import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { open, snap } from './browser.ts';
import type { Shot } from '../../src/film/types.ts';
const ffmpeg = process.env.FFMPEG ? (await import('@ffmpeg-installer/ffmpeg')).default.path : null;
const [out = 'shots/reel', list = '', fps = '12', width = '480', height = '270', part = '0/1', mode = 'real'] =
    process.argv.slice(2),
  [me, all] = part.split('/').map(Number);
const { page, close } = await open(`?film&${mode}`, { width: +width, height: +height });
const named = list.endsWith('.json') ? (JSON.parse(readFileSync(list, 'utf8')) as Record<string, Shot>) : null,
  names = named ? Object.keys(named) : list ? list.split(' ') : await page.evaluate(() => film.reel.names);
console.log(
  await page.evaluate(() => {
    const g = film.renderer.getContext(),
      e = g.getExtension('WEBGL_debug_renderer_info');
    return e ? (g.getParameter(e.UNMASKED_RENDERER_WEBGL) as string) : 'unknown card';
  }),
);
const sound = (secs: number, wind = false) =>
  page.evaluate(
    async ([secs, wind]: [number, boolean]) => {
      const s = await film.mix(wind ? [] : film.reel.heard, secs, wind),
        b = new Uint8Array(s.buffer);
      let t = '';
      for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768));
      return btoa(t);
    },
    [secs, wind] as [number, boolean],
  );
if (ffmpeg) {
  mkdirSync(out, { recursive: true });
  writeFileSync(`${out}/wind.pcm`, Buffer.from(await sound(100, true), 'base64'));
}
let n = 0;
for (const name of names) {
  if (!named && n++ % all !== me && all > 1 && names.length >= all) continue;
  mkdirSync(`${out}/${name}`, { recursive: true });
  const t0 = Date.now(),
    { secs, cast } = await page.evaluate((s) => film.reel.open(s), named ? named[name] : name),
    count = Math.round(secs * +fps),
    split = !(names.length >= all) && all > 1;
  const t1 = Date.now(),
    lo = split ? Math.floor((count * me) / all) : 0,
    hi = split ? Math.floor((count * (me + 1)) / all) : count;
  for (let i = 0; i < hi; i++) {
    await page.evaluate(
      ([dt, draw]: [number, boolean]) => {
        film.reel.advance(dt);
        if (draw) film.draw(dt);
        else film.world.update(dt, film.camera, film.now!.focus, film.now!.size * 1.15);
      },
      [1 / +fps, i >= lo] as [number, boolean],
    );
    if (i >= lo) await snap(page, `${out}/${name}/${String(i).padStart(4, '0')}.jpg`, +width > 1000 ? 95 : 82);
  }
  if (ffmpeg) {
    const pcm = await sound(count / +fps);
    writeFileSync(`${out}/${name}/sound.pcm`, Buffer.from(pcm, 'base64'));
    const e = spawnSync(
      ffmpeg,
      [
        '-y',
        '-loglevel',
        'error',
        '-framerate',
        fps,
        '-i',
        `${out}/${name}/%04d.jpg`,
        '-f',
        's16le',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-i',
        `${out}/${name}/sound.pcm`,
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-shortest',
        '-c:v',
        'libx264',
        '-crf',
        '15',
        '-preset',
        'medium',
        '-pix_fmt',
        'yuv420p',
        `${out}/${name}.mp4`,
      ],
      { encoding: 'utf8' },
    );
    if (e.status) console.log('ffmpeg:', e.stderr);
  }
  console.log(
    name,
    cast.join(', '),
    'open',
    t1 - t0,
    'ms, per picture',
    Math.round((Date.now() - t1) / Math.max(1, hi - lo)),
    'ms',
  );
}
await close();
