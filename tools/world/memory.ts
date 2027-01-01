import { chromium } from 'playwright';
import { open } from '../film/browser.ts';
import type { StormPhase } from '../../src/storm/types.ts';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { execSync } from 'node:child_process';

type Gl = WebGL2RenderingContext;
type GlCall = {
  [K in keyof Gl]: Gl[K] extends (...a: never[]) => unknown ? K : never;
}[keyof Gl];
type Given<K extends GlCall> = Parameters<Gl[K]>;
type Plain<K extends GlCall> = (this: Gl, ...a: Given<K>) => ReturnType<Gl[K]>;
type Thing = WebGLTexture | WebGLBuffer | WebGLRenderbuffer;

interface Graphics {
  now: number;
  top: number;
  topAt: number;
  odd: Record<string, number>;
  kinds: Record<string, number>;
}

interface Memory {
  top: number;
  now: number;
}

interface Now {
  phase: StormPhase;
  hour: number;
  herds: number;
  bodies: number;
  time: number;
}

declare global {
  var graphics: Graphics;
  var shapes: Map<Thing, [bytes: number, shape: string]>;
}

const option = <D extends string | number>(k: string, d: D): string | D =>
    process.argv.find((a) => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d,
  quality = option('q', '0'),
  sharp = +option('sharp', 3);
const watch = (): void => {
  const P = WebGL2RenderingContext.prototype,
    sizes = new Map<Thing, [kind: string, bytes: number]>(),
    bound: Record<string, Thing | null> = {},
    book: Graphics = (window.graphics = { now: 0, top: 0, topAt: 0, odd: {}, kinds: {} });
  let unit = 0,
    room: WebGLRenderbuffer | null = null;
  const dot: Record<number, number> = {
    0x8229: 1,
    0x822b: 2,
    0x8051: 3,
    0x8058: 4,
    0x8c41: 3,
    0x8c43: 4,
    0x822d: 2,
    0x822f: 4,
    0x881a: 8,
    0x822e: 4,
    0x8230: 8,
    0x8814: 16,
    0x8c3a: 4,
    0x8c3d: 4,
    0x8059: 4,
    0x81a5: 2,
    0x81a6: 4,
    0x8cac: 4,
    0x88f0: 4,
    0x8cad: 8,
    0x8236: 4,
    0x8d70: 16,
    0x8d7c: 4,
    0x8232: 1,
    0x8d62: 2,
    0x1908: 4,
    0x1907: 3,
    0x1903: 1,
    0x8227: 2,
  };
  const each = (f: number): number =>
    dot[f] ?? ((book.odd[`0x${f.toString(16)}`] = (book.odd[`0x${f.toString(16)}`] ?? 0) + 1), 4);
  const what: typeof shapes = (window.shapes = new Map<Thing, [bytes: number, shape: string]>()),
    set = (thing: Thing | null | undefined, kind: string, bytes: number, shape = ''): void => {
      if (!thing) return;
      what.set(thing, [bytes, shape || kind]);
      const old = sizes.get(thing);
      if (old) {
        book.now -= old[1];
        book.kinds[old[0]] -= old[1];
      }
      sizes.set(thing, [kind, bytes]);
      book.now += bytes;
      book.kinds[kind] = (book.kinds[kind] ?? 0) + bytes;
      if (book.now > book.top) {
        book.top = book.now;
        book.topAt = performance.now();
      }
    };
  const before = <K extends GlCall>(name: K, f: (...a: Given<K>) => void): void => {
    const plain = P[name] as Plain<K>;
    P[name] = function (this: Gl, ...a: Given<K>) {
      f.apply(this, a);
      return plain.apply(this, a);
    } as Gl[K];
  };
  const texture = (t: number): Thing | null | undefined => bound[`${unit}/${t >= 0x8515 && t <= 0x851a ? 0x8513 : t}`];
  before('activeTexture', (u) => {
    unit = u;
  });
  before('bindTexture', (t, x) => {
    bound[`${unit}/${t}`] = x;
  });
  before('bindBuffer', (t, b) => {
    bound[`b${t}`] = b;
  });
  before('bindRenderbuffer', (t, r) => {
    room = r;
  });
  before('bindVertexArray', () => {
    delete bound.b34963;
  });
  const levels = (n: number, w: number, h: number, d: number, deep?: boolean): number => {
    let s = 0;
    for (let i = 0; i < n; i++) s += Math.max(1, w >> i) * Math.max(1, h >> i) * (deep ? Math.max(1, d >> i) : d);
    return s;
  };
  before('texStorage2D', (t, n, f, w, h) =>
    set(
      texture(t),
      'textures',
      levels(n, w, h, 1) * each(f) * (t === 0x8513 ? 6 : 1),
      `${w} x ${h}${t === 0x8513 ? ' x 6' : ''}, ${n} levels, ${each(f)} bytes a dot`,
    ),
  );
  before('texStorage3D', (t, n, f, w, h, d) =>
    set(
      texture(t),
      'textures',
      levels(n, w, h, d, t === 0x806f) * each(f),
      `${w} x ${h} x ${d}, ${n} levels, ${each(f)} bytes a dot`,
    ),
  );
  before('texImage2D', (t, level, f, w, h) => {
    if (typeof h === 'number' && level === 0)
      set(texture(t), 'textures', w * h * each(f), `${w} x ${h}, ${each(f)} bytes a dot`);
  });
  before('texImage3D', (t, level, f, w, h, d) => {
    if (level === 0) set(texture(t), 'textures', w * h * d * each(f));
  });
  before('renderbufferStorage', (t, f, w, h) => set(room, 'targets', w * h * each(f)));
  before('renderbufferStorageMultisample', (t, n, f, w, h) => set(room, 'targets', w * h * each(f) * Math.max(1, n)));
  before('bufferData', (t, d: number | AllowSharedBufferSource | null) =>
    set(bound[`b${t}`], 'geometry', typeof d === 'number' ? d : (d?.byteLength ?? 0)),
  );
  for (const n of ['deleteTexture', 'deleteBuffer', 'deleteRenderbuffer'] as const)
    before(n, (x) => {
      const old = sizes.get(x!);
      if (old) {
        book.now -= old[1];
        book.kinds[old[0]] -= old[1];
        sizes.delete(x!);
        what.delete(x!);
      }
    });
};
const launch = chromium.launch.bind(chromium);
chromium.launch = async (o) => {
  const b = await launch(o),
    page = b.newPage.bind(b);
  b.newPage = async (p) => {
    const q = await page({ ...p, deviceScaleFactor: sharp });
    await q.addInitScript(watch);
    return q;
  };
  return b;
};
function processes(): Record<string, Memory> {
  const out: Record<string, Memory> = {};
  for (const pid of readdirSync('/proc').filter((n) => /^\d+$/.test(n)))
    try {
      const line = readFileSync(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' '),
        kind = line.match(/--type=([\w-]+)/)?.[1];
      if (!/chrom|headless/i.test(line) || !['renderer', 'gpu-process'].includes(kind!)) continue;
      const s = readFileSync(`/proc/${pid}/status`, 'utf8'),
        mb = (k: string): number => Math.round(+(s.match(new RegExp(`${k}:\\s+(\\d+)`))?.[1] ?? 0) / 1024),
        old = out[kind!];
      if (!old || mb('VmHWM') > old.top) out[kind!] = { top: mb('VmHWM'), now: mb('VmRSS') };
    } catch {}
  return out;
}
const packed = ([name, bytes]: [string, number]): number =>
  /\.(js|css|json)$/.test(name) && existsSync(`dist/${name}`) ? gzipSync(readFileSync(`dist/${name}`)).length : bytes;
execSync('npx vite build', { stdio: 'ignore' });
{
  const b = await launch({ headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }),
    q = await b.newPage();
  await q.setContent('<canvas width=1055 height=487></canvas>');
  await q.evaluate(() => {
    const g = document.querySelector('canvas')!.getContext('webgl2')!;
    g.clearColor(1, 0, 0, 1);
    g.clear(g.COLOR_BUFFER_BIT);
  });
  await q.waitForTimeout(1500);
  const p = processes();
  console.log(`An empty page: process of the page ${p.renderer?.top} MB, graphics process ${p['gpu-process']?.top} MB`);
  await b.close();
}
const course: [at: number, page: number, card: number][] = [];
const clock = setInterval(() => {
  const p = processes();
  course.push([Date.now(), p.renderer?.now ?? 0, p['gpu-process']?.now ?? 0]);
}, 100);
const { page, errors, close } = await open(`?valley=1&quality=${quality}&mute`, {
  width: +option('width', 844),
  height: +option('height', 390),
  phone: true,
});
const mb = (n: number): string => (n / 1e6).toFixed(1),
  report = async (name: string): Promise<void> => {
    const r = await page.evaluate(() => {
        const v = document.querySelector<HTMLCanvasElement>('#view')!;
        return {
          g: graphics,
          marks: marks.at(-1),
          dots: [v.width, v.height],
          files: (performance.getEntriesByType('resource') as PerformanceResourceTiming[]).map(
            (f): [string, number] => [new URL(f.name).pathname.slice(1), f.encodedBodySize],
          ),
        };
      }),
      p = processes();
    console.log(`\n${name} (${r.marks}, picture ${r.dots.join(' x ')})`);
    console.log(
      `  files ${r.files.length}, ${mb(r.files.reduce((a, f) => a + f[1], 0))} MB as they lie on the server, ${mb(r.files.reduce((a, f) => a + packed(f), 0))} MB with text packed by it; biggest ${r.files
        .sort((a, b) => b[1] - a[1])
        .slice(0, 8)
        .map((f) => `${f[0]} ${mb(f[1])}`)
        .join(', ')}`,
    );
    console.log(
      `  graphics now ${mb(r.g.now)} MB (${Object.entries(r.g.kinds)
        .map(([k, v]) => `${k} ${mb(v)}`)
        .join(
          ', ',
        )}), highest ${mb(r.g.top)} MB at ${(r.g.topAt / 1000).toFixed(1)} s${Object.keys(r.g.odd).length ? `, formats not known ${JSON.stringify(r.g.odd)}` : ''}`,
    );
    console.log(
      `  process of the page highest ${p.renderer?.top} MB, now ${p.renderer?.now} MB; graphics process highest ${p['gpu-process']?.top} MB, now ${p['gpu-process']?.now} MB`,
    );
  };
await report('First picture');
await page.evaluate(() => document.querySelector<HTMLElement>('#go')!.click());
await page.waitForTimeout(60000);
await report('A minute later, by the clock on the wall');
if (process.argv.includes('storm')) {
  const on = (seconds: number, steps = Math.round(seconds * 60)): Promise<Now> =>
    page.evaluate((n) => {
      const g = game();
      for (let i = 0; i < n; i++) g.advance(1 / 60, null);
      return { phase: parts.storm.phase, hour: parts.world.today, herds: g.wave, bodies: g.minds.length, time: g.time };
    }, steps);
  await page.evaluate(() => {
    const g = game();
    g.next = Math.min(g.next, 1);
    g.shut = true;
    g.pod.door(false);
  });
  let now = await on(1);
  const until = async (f: (n: Now) => boolean, step: number, rest: number, most: number): Promise<boolean> => {
    for (let i = 0; i < most && !f(now); i++) {
      now = await on(step);
      await page.waitForTimeout(rest);
    }
    return f(now);
  };
  await until((n) => n.phase === 'here', 1, 50, 120);
  await report(`The storm is here, second ${now.time.toFixed(0)} of the game`);
  await until((n) => (n.hour === 1 && n.herds === 1) || n.phase !== 'here', 0.25, 700, 200);
  await page.waitForTimeout(6000);
  await report(`In the storm: hour ${now.hour}, herds ${now.herds}, ${now.bodies} animals`);
  await until((n) => n.phase === 'calm', 0.5, 100, 200);
  await page.waitForTimeout(20000);
  await report(`After it: ${now.phase}, second ${now.time.toFixed(0)}`);
}
clearInterval(clock);
const zero = await page.evaluate(() => performance.timeOrigin),
  marked = (await page.evaluate(() => marks)).map((m): [string, number] => [
    m.replace(/ [\d.]+$/, ''),
    +m.split(' ').at(-1)!,
  ]);
let line = '';
for (let t = 0, i = 0; i < course.length; t += t < 60 ? 2 : 5) {
  let top = 0,
    card = 0;
  for (; i < course.length && course[i][0] < zero + (t + (t < 60 ? 2 : 5)) * 1000; i++) {
    top = Math.max(top, course[i][1]);
    card = Math.max(card, course[i][2]);
  }
  line += `${t} s ${top}/${card}${marked
    .filter((m) => m[1] >= t && m[1] < t + (t < 60 ? 2 : 5))
    .map((m) => ` [${m[0]}]`)
    .join('')}, `;
}
console.log('\nprocess of the page / graphics process, highest MB:', line);
const held = await page.evaluate((): [number, [string, [number, number]][]] => {
  const seen = new Set<unknown>(),
    sums: Record<string, [bytes: number, times: number]> = {},
    list: [thing: unknown, way: string][] = [
      [parts, 'parts'],
      [game(), 'game'],
    ];
  let whole = 0;
  while (list.length) {
    const [o, way] = list.shift()!;
    if (ArrayBuffer.isView(o) || o instanceof ArrayBuffer) {
      const b = ((o as Partial<ArrayBufferView>).buffer ?? o) as ArrayBufferLike;
      if (!seen.has(b)) {
        seen.add(b);
        whole += b.byteLength;
        const k = way
          .replace(/\.\d+(?=\.|$)/g, '.n')
          .split('.')
          .slice(0, 9)
          .join('.');
        (sums[k] ??= [0, 0])[0] += b.byteLength;
        sums[k][1]++;
      }
      continue;
    }
    if (seen.has(o) || o instanceof Node || o === window || o instanceof WebGL2RenderingContext) continue;
    seen.add(o);
    if (seen.size > 3e6) break;
    const go = (v: unknown, k: string | number): void => {
      if (v && (typeof v === 'object' || typeof v === 'function')) list.push([v, `${way}.${k}`]);
    };
    if (o instanceof Map) {
      let i = 0;
      for (const [k, v] of o as Map<unknown, unknown>) {
        go(k, i);
        go(v, i++);
      }
    } else if (o instanceof Set) {
      let i = 0;
      for (const v of o as Set<unknown>) go(v, i++);
    }
    for (const k of Object.keys(o as Record<string, unknown>)) {
      let v: unknown;
      try {
        v = (o as Record<string, unknown>)[k];
      } catch {
        continue;
      }
      go(v, k);
    }
  }
  return [
    whole,
    Object.entries(sums)
      .sort((a, b) => b[1][0] - a[1][0])
      .slice(0, 40),
  ];
});
const large = await page.evaluate(() => {
  const sums: Record<string, [bytes: number, times: number]> = {};
  for (const [b, s] of shapes.values())
    if (s.includes(' x ')) {
      (sums[s] ??= [0, 0])[0] += b;
      sums[s][1]++;
    }
  return Object.entries(sums)
    .sort((a, b) => b[1][0] - a[1][0])
    .slice(0, 24);
});
console.log('\ntextures by size:');
for (const [k, [n, many]] of large) console.log(`  ${mb(n).padStart(7)} MB ${String(many).padStart(3)} times ${k}`);
console.log(`\narrays the page holds: ${mb(held[0])} MB`);
for (const [k, [n, many]] of held[1]) console.log(`  ${mb(n).padStart(7)} MB ${String(many).padStart(5)} ${k}`);
console.log('errors', errors.length, errors.slice(0, 2));
await close();
process.exit(0);
