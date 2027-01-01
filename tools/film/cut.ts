import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
const ffmpeg = (await import('@ffmpeg-installer/ffmpeg')).default.path,
  [dir, out, order, crf = '18'] = process.argv.slice(2),
  names = order.split(' '),
  args = ['-y', '-loglevel', 'error'],
  graph: string[] = [],
  ends: string[] = [];
const captions = JSON.parse(readFileSync('tools/film/captions/lines.json', 'utf8')) as Record<string, string[]>;
let k = 0;
const run = (a: string[]) => {
  const e = spawnSync(ffmpeg, a, { encoding: 'utf8', maxBuffer: 1e8 });
  return e.stderr;
};
const size = /, (\d+)x\d+/.exec(run(['-i', `${dir}/${names[0]}.mp4`]))![1];
const secs = (f: string) => {
  const m = /Duration: (\d+):(\d+):([\d.]+)/.exec(run(['-i', f]))!;
  return +m[1] * 3600 + +m[2] * 60 + +m[3];
};
names.forEach((n, i) => {
  const file = `${dir}/${n}.mp4`,
    long = secs(file);
  args.push('-i', file);
  const v = k++;
  let label = `${v}:v`;
  if (captions[n] && existsSync(`tools/film/captions/${n}.png`)) {
    const stay = Math.min(long - 0.1, 4.2);
    args.push('-loop', '1', '-t', String(stay), '-i', `tools/film/captions/${n}.png`);
    const c = k++;
    graph.push(
      `[${c}:v]scale=${size}:-1,format=rgba,fade=in:st=0.25:d=0.45:alpha=1,fade=out:st=${(stay - 0.5).toFixed(2)}:d=0.45:alpha=1[c${i}]`,
      `[${v}:v][c${i}]overlay=0:0:eof_action=pass:format=auto[v${i}]`,
    );
    label = `v${i}`;
  }
  graph.push(
    `[${label}]setsar=1,format=yuv420p[p${i}]`,
    `[${v}:a]afade=in:d=0.04,afade=out:st=${Math.max(0, long - 0.06).toFixed(2)}:d=0.05[a${i}]`,
  );
  ends.push(`[p${i}][a${i}]`);
});
graph.push(`${ends.join('')}concat=n=${names.length}:v=1:a=1[v][steps]`);
const all = names.reduce((s, n) => s + secs(`${dir}/${n}.mp4`), 0);
args.push('-f', 's16le', '-ar', '48000', '-ac', '2', '-t', String(all), '-i', `${dir}/wind.pcm`);
graph.push(
  `[${k}:a]afade=in:d=1.2,afade=out:st=${(all - 1.5).toFixed(2)}:d=1.4[wind]`,
  `[steps][wind]amix=inputs=2:duration=first:dropout_transition=0,volume=2[a]`,
);
const said = run([
  ...args,
  '-filter_complex',
  graph.join(';'),
  '-map',
  '[v]',
  '-map',
  '[a]',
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
]);
if (said) console.log(said);
console.log(out, secs(out).toFixed(1), 's');
