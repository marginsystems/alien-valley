import { chromium } from 'playwright';
import { createServer } from 'vite';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { Replay, StormPage, StormShot, StormShots } from './view.ts';

const args = process.argv.slice(2),
  option = <D extends string | number | URL | undefined = undefined>(k: string, d?: D): string | D =>
    args.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? (d as D);
const list = JSON.parse(String(readFileSync(option('list', new URL('shots.json', import.meta.url))))) as StormShots,
  names = args.filter((a) => !a.includes('=') && a !== 'seams');
const w = +option('w', 1280),
  h = +option('h', 720),
  q = +option('q', 1),
  lanes = +option('lanes', 2),
  out = option('out', 'shots/storm');
mkdirSync(out, { recursive: true });
const server = await createServer({
  configFile: false,
  root: process.cwd(),
  server: { port: 5398 },
  logLevel: 'error',
});
await server.listen();
const box = process.env.MERGESTORM_BOX === '1' && process.platform !== 'win32',
  nvidia = process.platform === 'win32';
const browser = await chromium.launch({
  headless: !nvidia,
  channel: nvidia ? 'chrome' : undefined,
  args: [
    ...(box ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist'] : []),
    '--disable-dev-shm-usage',
    '--mute-audio',
  ],
});
const wanted = Object.entries(list).filter(
  ([n]) =>
    (!names.length && !option('run') && !option('hear') && !option('replay')) || names.some((a) => n.startsWith(a)),
);
let bad = 0;
const groups = new Map<string, [name: string, shot: StormShot][]>();
for (const [n, s] of wanted) {
  const k = JSON.stringify([s.storm, s.at, s.shelter]);
  groups.set(k, [...(groups.get(k) ?? []), [n, s]]);
}
const queue = [...groups.values()];
await Promise.all(
  Array.from({ length: Math.max(1, Math.min(lanes, queue.length)) }, async (_, lane) => {
    const page = await browser.newPage({ viewport: { width: w, height: h } });
    page.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') {
        console.log(m.type(), m.text().slice(0, 1800));
        if (m.type() === 'error') bad++;
      }
    });
    page.on('pageerror', (e) => {
      console.log('page error', e.message, e.stack?.slice(0, 600));
      bad++;
    });
    await page.goto(`http://localhost:5398/tools/storm/view.html?quality=${q}`);
    await Promise.race([
      page.waitForFunction(() => window.ready, null, { timeout: 240000 }),
      page.waitForEvent('pageerror', { timeout: 0 }).then((e) => {
        throw e;
      }),
    ]);
    console.log(await page.evaluate(() => window.ready));
    if (args.includes('seams') && !lane)
      console.log(
        'seams (largest step, pixels over 2):',
        JSON.stringify(
          await page.evaluate(([s, a, b]) => (window as StormPage).seams(s, a, b), [list.wall_40, 640, 360] as const),
        ),
      );
    if (option('hear') && !lane) {
      const [name, inside] = option('hear')!.split(','),
        rate = 32000,
        b = Buffer.from(
          await page.evaluate(([s, i, r]) => (window as StormPage).hear(s, i, r), [
            list[name],
            +(inside ?? 1e9),
            rate,
          ] as const),
          'base64',
        ),
        d = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
      const wav = Buffer.alloc(44 + d.length * 2);
      wav.write('RIFF', 0);
      wav.writeUInt32LE(36 + d.length * 2, 4);
      wav.write('WAVEfmt ', 8);
      wav.writeUInt32LE(16, 16);
      wav.writeUInt16LE(1, 20);
      wav.writeUInt16LE(1, 22);
      wav.writeUInt32LE(rate, 24);
      wav.writeUInt32LE(rate * 2, 28);
      wav.writeUInt16LE(2, 32);
      wav.writeUInt16LE(16, 34);
      wav.write('data', 36);
      wav.writeUInt32LE(d.length * 2, 40);
      for (let i = 0; i < d.length; i++)
        wav.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(d[i] * 32767))), 44 + i * 2);
      writeFileSync(`${out}/${name}.wav`, wav);
      const edges = [100, 400, 2000],
        low = edges.map(() => 0),
        k = edges.map((f) => 1 - Math.exp((-6.2832 * f) / rate)),
        db = (v: number): string => (v > 1e-9 ? (10 * Math.log10(v)).toFixed(0).padStart(5) : ' none'),
        span = rate * 4;
      console.log(
        'sound, dB: second, below 100 Hz, to 400, to 2000, above, all, highest sample, largest step between samples',
      );
      let step = 0,
        last = 0,
        early = 0;
      for (let i = 0; i < rate * 1.9; i++) early = Math.max(early, Math.abs(d[i]));
      console.log('before the storm, highest sample:', early);
      for (let from = 0; from < d.length; from += span) {
        const sum = [0, 0, 0, 0];
        let all = 0,
          peak = 0;
        const n = Math.min(span, d.length - from);
        step = 0;
        for (let i = from; i < from + n; i++) {
          const x = d[i];
          edges.forEach((_, j) => {
            low[j] += k[j] * (x - low[j]);
          });
          [low[0], low[1] - low[0], low[2] - low[1], x - low[2]].forEach((v, j) => {
            sum[j] += v * v;
          });
          all += x * x;
          peak = Math.max(peak, Math.abs(x));
          step = Math.max(step, Math.abs(x - last));
          last = x;
        }
        console.log(
          String(from / rate - 2).padStart(5),
          ...sum.map((v) => db(v / n)),
          db(all / n),
          peak.toFixed(2),
          step.toFixed(2),
        );
      }
    }
    if (option('replay') && !lane)
      for (const part of option('replay')!.split('+')) {
        const [name, from, to] = part.split(','),
          r = await page.evaluate(
            ([s, a, b, only]) => (window as StormPage).jumps(s, a, b, 60, only) as Promise<Replay>,
            [list[name], w, h, [+from, +to]] as const,
          );
        r.steps.forEach((s) => console.log('second', s[0], 'largest field', s[1], 'whole', s[2]));
        r.pictures.forEach((p, i) =>
          writeFileSync(
            `${out}/replay_${name}_${Math.floor(+from)}_${String(i).padStart(3, '0')}.jpg`,
            Buffer.from(p.split(',')[1], 'base64'),
          ),
        );
      }
    if (option('run') && !lane) {
      const [name, from, to, fps] = option('run')!.split(',') as unknown as [string, number, number, number];
      for (let i = 0; i <= (to - from) * fps; i++) {
        const t = +from + i / fps,
          r = await page.evaluate(([s, a, b]) => (window as StormPage).still(s, a, b), [
            { ...list[name], t, wait: 1 / fps },
            w,
            h,
          ] as const);
        writeFileSync(
          `${out}/${name}_${String(i).padStart(3, '0')}.jpg`,
          Buffer.from(r.picture.split(',')[1], 'base64'),
        );
      }
    }
    for (let group: (typeof queue)[number] | undefined; (group = queue.shift());)
      for (const [name, shot] of group) {
        const t = Date.now(),
          r = await page.evaluate(([s, a, b]) => (window as StormPage).still(s, a, b), [shot, w, h] as const);
        writeFileSync(`${out}/${name}.jpg`, Buffer.from(r.picture.split(',')[1], 'base64'));
        console.log(
          name,
          r.phase,
          `eta ${r.eta} at ${r.at} wind ${r.wind} sun ${r.sun} sky ${r.sky}`,
          `${((Date.now() - t) / 1000).toFixed(1)} s`,
        );
      }
    await page.close();
  }),
);
await browser.close();
await server.close();
process.exit(bad ? 1 : 0);
