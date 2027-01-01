import { spawnSync } from 'node:child_process';
const ffmpeg =
    process.env.FFMPEG && process.env.FFMPEG !== 'module'
      ? process.env.FFMPEG
      : (await import('@ffmpeg-installer/ffmpeg')).default.path,
  [dir, out, order, crf = '18', high = ''] = process.argv.slice(2),
  args = ['-y', '-loglevel', 'error'],
  graph: string[] = [],
  list = order
    .trim()
    .split(/\s+/)
    .map((s) => {
      const m = /^([\w-]+):([\d.]+)-([\d.]+)(?:\*([\d.]+))?$/.exec(s);
      if (!m) throw new Error('not a part: ' + s);
      return { name: m[1], from: +m[2], to: +m[3], gain: +(m[4] ?? 1) };
    }),
  over = 0.25;
const all = list.reduce((n, p) => n + p.to - p.from, 0);
list.forEach((p, i) => {
  const long = p.to - p.from,
    last = i === list.length - 1;
  args.push('-i', `${dir}/${p.name}.mp4`);
  graph.push(
    `[${i}:v]trim=${p.from}:${p.to},setpts=PTS-STARTPTS,setsar=1,format=yuv420p[p${i}]`,
    `[${i}:a]atrim=${p.from}:${p.to + (last ? 0 : over)},asetpts=PTS-STARTPTS,volume=${p.gain}${i ? '' : ',afade=in:d=0.8'}${last ? `,afade=out:st=${(long - 1.4).toFixed(3)}:d=1.3` : ''}[a${i}]`,
  );
});
for (let i = 1; i < list.length; i++)
  graph.push(`[${i === 1 ? 'a0' : 'm' + (i - 1)}][a${i}]acrossfade=d=${over}:c1=tri:c2=tri[m${i}]`);
graph.push(
  `${list.map((_, i) => `[p${i}]`).join('')}concat=n=${list.length}:v=1:a=0,fade=in:d=0.7,fade=out:st=${(all - 0.9).toFixed(2)}:d=0.9${high ? `,scale=-2:${high}:flags=lanczos` : ''}[v]`,
  `[${list.length > 1 ? 'm' + (list.length - 1) : 'a0'}]alimiter=limit=0.9:level=false[a]`,
);
const e = spawnSync(
  ffmpeg,
  [
    ...args,
    '-filter_complex',
    graph.join(';'),
    '-map',
    '[v]',
    '-map',
    '[a]',
    '-t',
    String(all),
    '-c:v',
    'libx264',
    '-crf',
    crf,
    '-preset',
    'slow',
    '-pix_fmt',
    'yuv420p',
    '-c:a',
    'aac',
    '-b:a',
    '192k',
    '-movflags',
    '+faststart',
    out,
  ],
  { encoding: 'utf8', maxBuffer: 1e8 },
);
if (e.stderr) console.log(e.stderr);
if (e.status) process.exit(1);
const loud = spawnSync(ffmpeg, ['-i', out, '-af', 'ebur128=peak=true', '-f', 'null', '-'], {
  encoding: 'utf8',
  maxBuffer: 1e8,
})
  .stderr.split('Summary:')
  .pop();
console.log(
  out,
  all.toFixed(1),
  's',
  /I:\s+(\S+ LUFS)/.exec(loud!)?.[1],
  'peak',
  /Peak:\s+(\S+ dBFS)/.exec(loud!)?.[1],
);
