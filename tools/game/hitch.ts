import { open } from '../film/browser.ts';
declare let had: Map<string, string>;
const { page, close } = await open('?play&quality=1', { width: 320, height: 180 }),
  cdp = await page.context().newCDPSession(page);
await page.evaluate(() => {
  const g = game();
  g.ready = true;
  g.begin();
  window.bot = new parts.Bot(g);
  window.keys = () => new Map(parts.renderer.info.programs!.map((p) => [p.cacheKey, p.name]));
  (window as Window & { had?: Map<string, string> }).had = keys();
  window.fresh = () => {
    const now = keys(),
      out: string[] = [];
    for (const [k, n] of now)
      if (!had.has(k)) {
        let best = '',
          most = -1;
        for (const [o] of had) {
          const a = o.split(','),
            b = k.split(',');
          if (a[0] !== b[0]) continue;
          let same = 0;
          for (let i = 0; i < b.length; i++) if (a[i] === b[i]) same++;
          if (same > most) {
            most = same;
            best = o;
          }
        }
        const a = best.split(','),
          b = k.split(','),
          d: string[] = [];
        for (let i = 0; i < Math.max(a.length, b.length); i++)
          if (a[i] !== b[i]) d.push(`${i}: ${String(a[i]).slice(0, 50)} -> ${String(b[i]).slice(0, 50)}`);
        out.push(`${n} [${b.length}] ${best ? d.slice(0, 8).join(' | ') : 'new'}`);
      }
    had = now;
    return out;
  };
});
const run = (secs: number, draw: number) =>
  page.evaluate(
    ([secs, draw]) => {
      const g = game();
      let worst = 0;
      for (let i = 0; i < secs * 60; i++) {
        g.advance(1 / 60, bot!.update(1 / 60));
        if (draw && i % draw === 0) {
          const a = performance.now();
          g.draw(1 / 60);
          worst = Math.max(worst, performance.now() - a);
        }
      }
      return `${g.time.toFixed(0)}s ${g.storm.phase} minds ${g.minds.length} worst draw ${worst.toFixed(0)}`;
    },
    [secs, draw],
  );
const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
console.log(await run(20, 30));
await wait(25);
console.log('built in the background:\n' + (await page.evaluate(() => fresh())).join('\n'));
console.log(await run(80, 0));
console.log(await page.evaluate(() => fresh()));
await cdp.send('Profiler.enable');
await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
await cdp.send('Profiler.start');
console.log(await run(9, 6));
const { profile } = await cdp.send('Profiler.stop');
const self = new Map<string, number>(),
  id = new Map(profile.nodes.map((n) => [n.id, n])),
  up = new Map<number, number>();
for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id);
const add = (m: Map<string, number>, k: string, t: number) => m.set(k, (m.get(k) ?? 0) + t),
  whole = new Map<string, number>();
profile.samples!.forEach((s, i) => {
  const t = profile.timeDeltas![i] / 1000,
    n = id.get(s)!,
    f = n.callFrame;
  add(self, `${f.functionName || '(nameless)'} ${f.url.split('/').pop()}:${f.lineNumber}:${f.columnNumber}`, t);
  const seen = new Set<string>();
  for (let q: number | undefined = s; q; q = up.get(q)) {
    const c = id.get(q)!.callFrame,
      k = `${c.functionName} ${c.lineNumber}:${c.columnNumber}`;
    if (!seen.has(k)) {
      seen.add(k);
      add(whole, k, t);
    }
  }
});
const top = (m: Map<string, number>, n: number) =>
  [...m]
    .sort((a, b) => b[1] - a[1])
    .slice(0, n)
    .map(([k, t]) => `${t.toFixed(0)} ms  ${k}`)
    .join('\n');
console.log('self:\n' + top(self, 25));
console.log('with everything below:\n' + top(whole, 45));
console.log('new while the herd came:', await page.evaluate(() => fresh()));
console.log(await run(60, 0));
console.log(await run(3, 6));
console.log('new after the swap:\n' + (await page.evaluate(() => fresh())).join('\n'));
await close();
process.exit(0);
