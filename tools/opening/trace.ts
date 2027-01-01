import { open } from '../film/browser.ts';

interface Frame {
  phase: string;
  at: number;
  start: number;
  ms: number;
  fresh: string[];
}
interface TraceEvent {
  name: string;
  ph: string;
  cat?: string;
  ts: number;
  dur?: number;
  pid: number;
  tid: number;
  args?: { name?: string };
}
interface Task {
  at: number;
  ms: number;
  name: string;
  thread: string;
}
type TracePage = typeof window & { hitches: Frame[] };

const [last = '47', query = ''] = process.argv.slice(2);
const began = Date.now();
const { page, browser, close } = await open(`?opening&mute${query}`, { width: 1720, height: 968 });
console.log(
  'loaded',
  ((Date.now() - began) / 1000).toFixed(1),
  's',
  await page.evaluate(() => window.marks.join(', '))
);

const probe = await browser.newBrowserCDPSession();
const events: TraceEvent[] = [];
const told = new Promise<void>((resolve) => {
  probe.on('Tracing.tracingComplete', () => resolve());
});
probe.on('Tracing.dataCollected', ({ value }) => {
  for (const event of value as unknown as TraceEvent[])
    if (event.ph === 'M' || event.name === 'trace zero' || (event.dur ?? 0) > 4000) events.push(event);
});
await probe.send('Tracing.start', {
  transferMode: 'ReportEvents',
  traceConfig: {
    recordMode: 'recordContinuously',
    traceBufferSizeInKb: 600000,
    includedCategories: ['gpu.angle', 'gpu', 'blink.user_timing'],
  },
});
let frames: Frame[] = [];
try {
  await page.evaluate(() => {
    const { renderer, opening } = window.parts;
    const names = (): Map<string, string> =>
      new Map((renderer.info.programs ?? []).map(({ cacheKey, name }) => [cacheKey, name]));
    const frames: Frame[] = ((window as TracePage).hitches = []);
    const known = new Set(names().keys());
    performance.mark('trace zero');
    const zero = performance.now();
    let before = zero;
    const step = (now: number): void => {
      const fresh = [...names()].filter(([key]) => !known.has(key));
      for (const [key] of fresh) known.add(key);
      if (now - before > 45 || fresh.length)
        frames.push({
          phase: opening.phase,
          at: opening.time,
          start: (before - zero) / 1000,
          ms: now - before,
          fresh: fresh.map(([, name]) => name),
        });
      before = now;
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
  await new Promise((resolve) => setTimeout(resolve, 2000));
  await page.click('#go');
  const start = Date.now();
  await page.waitForFunction((goal) => window.parts.opening.time > goal, +last, { timeout: 180000, polling: 200 });
  console.log(`real ${((Date.now() - start) / 1000).toFixed(1)} s for ${last} s of the opening`);
  frames = await page.evaluate(() => (window as TracePage).hitches);
} finally {
  await probe.send('Tracing.end');
  await told;
  await close();
}

const threads = new Map(
  events.filter(({ name }) => name === 'thread_name').map(({ pid, tid, args }) => [`${pid}:${tid}`, args?.name ?? ''])
);
const zero = events.find(({ name }) => name === 'trace zero')?.ts ?? 0;
const tasks: Task[] = events
  .filter(({ dur = 0 }) => dur > 4000)
  .map(({ ts, dur = 0, name, pid, tid }) => ({
    at: (ts - zero) / 1e6,
    ms: dur / 1000,
    name,
    thread: threads.get(`${pid}:${tid}`) ?? String(tid),
  }));
const sum = (list: Task[]): string => {
  const sums = new Map<string, [count: number, ms: number]>();
  for (const { thread, name, ms } of list) {
    const key = `${thread} ${name}`;
    const [count, before] = sums.get(key) ?? [0, 0];
    sums.set(key, [count + 1, before + ms]);
  }
  return [...sums]
    .sort(([, a], [, b]) => b[1] - a[1])
    .slice(0, 7)
    .map(([key, [count, ms]]) => `${key} ${count}x ${ms.toFixed(0)} ms`)
    .join(' | ');
};
for (const { phase, at, start: from, ms, fresh } of frames) {
  const to = from + ms / 1000;
  const inside = tasks.filter((task) => task.at < to && task.at + task.ms / 1000 > from);
  const made = fresh.length ? `new shaders: ${fresh.join(', ')}` : '';
  console.log(`${from.toFixed(1)} s`, phase, at.toFixed(2), `${ms.toFixed(0)} ms`, made, ms > 90 ? sum(inside) : '');
}
console.log('shader work by second of the trace');
const builds = tasks.filter(({ thread, name }) => /Pool/.test(thread) && /Compile|Executable/.test(name));
for (let second = 0; second < Math.max(0, ...builds.map(({ at }) => at)) + 1; second += 2) {
  const here = builds.filter(({ at }) => at >= second && at < second + 2);
  if (here.length) console.log(second, sum(here));
}
process.exit(0);
