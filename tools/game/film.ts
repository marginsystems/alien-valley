import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { stripTypeScriptTypes } from 'node:module';
import { open } from '../film/browser.ts';
import type { Stage } from './takes.ts';
declare const film: Stage;
const ffmpeg = process.env.FFMPEG ? (await import('@ffmpeg-installer/ffmpeg')).default.path : null;
const [out = 'shots/game', list = 'out', fps = '12', width = '640', height = '360', part = '0/1', query = ''] =
    process.argv.slice(2),
  [me, all] = part.split('/').map(Number);
for (const [i, wish] of list.split(' ').entries()) {
  if (i % all !== me) continue;
  const [name, spans] = wish.split(':'),
    only = spans?.split(',').map((s) => s.split('-').map(Number));
  let drawn = 0,
    last: number | null = null;
  const { page, errors, close } = await open(`?play&quality=1${query}`, { width: +width, height: +height }),
    dir = `${out}/${name}`,
    file = (n: number) => `${dir}/${String(n).padStart(4, '0')}.jpg`;
  mkdirSync(dir, { recursive: true });
  const t0 = Date.now();
  await page.exposeFunction('shoot', async (n: number, still: boolean) => {
    if (still && last !== null) copyFileSync(file(last), file(n));
    else {
      await page.screenshot({ path: file(n), type: 'jpeg', quality: +width > 1000 ? 95 : 82, timeout: 240000 });
      last = n;
      if (!(++drawn % 100)) console.log(name, drawn, 'pictures after', Math.round((Date.now() - t0) / 1000), 's');
    }
    return n;
  });
  await page.addScriptTag({
    content: stripTypeScriptTypes(readFileSync(new URL('./takes.ts', import.meta.url), 'utf8')),
  });
  const secs = await page.evaluate((n) => film.open(n), name),
    t1 = Date.now();
  const { pcm, top } = await page.evaluate(([f, only]) => film.roll(f, only), [+fps, only] as const);
  writeFileSync(`${dir}/sound.pcm`, Buffer.from(pcm, 'base64'));
  if (ffmpeg) {
    const e = spawnSync(
      ffmpeg,
      [
        '-y',
        '-loglevel',
        'error',
        '-framerate',
        fps,
        '-i',
        `${dir}/%04d.jpg`,
        '-f',
        's16le',
        '-ar',
        '48000',
        '-ac',
        '2',
        '-i',
        `${dir}/sound.pcm`,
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
    if (e.status !== 0) {
      console.log('ffmpeg:', e.stderr || e.error);
      process.exitCode = 1;
    }
  }
  console.log(
    name,
    secs,
    's, scene',
    t1 - t0,
    'ms, per picture',
    Math.round((Date.now() - t1) / drawn),
    'ms, loudest',
    top.toFixed(3),
    'errors',
    errors.length,
  );
  await close();
}
process.exit(process.exitCode ?? 0);
