// Where the time goes from opening the page to the first picture, in a fresh Chrome profile whose driver knows none of the shaders.
//   mergestorm run --size nvidia --wait 1800 -- "node tools/world/load.mjs"        [q=1] [rounds=2] [profile] [trace] [phone] [still]
// At the end it presses the button at once and watches 30 seconds, not with "still". profile: what the page itself does. trace: what the graphics process does, D3D's compiler above all.
// Other versions can lie in tools/world/variants/<name>/src: they are built and measured on the same machine, turn by turn.
import { open } from '../film/browser.mjs';
import { chromium } from 'playwright';
import { cpSync, existsSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';

const option = (k, d) => process.argv.find(a => a.startsWith(`${k}=`))?.slice(k.length + 1) ?? d, quality = option('q', '1'), rounds = +option('rounds', 2);
// Every call that can wait for the graphics driver is timed, and booked to the shader it belongs to.
const watch = () => {
  const P = WebGL2RenderingContext.prototype, now = () => performance.now(), book = window.book = { links: {}, calls: {}, slow: [], first: null, at: {} };
  const Plain = window.Worker, jobs = book.jobs = [];
  window.Worker = class extends Plain {
    constructor(...a) { super(...a); const n = jobs.who = (jobs.who ?? 0) + 1, asked = []; this.asked = asked; this.addEventListener('message', () => { const j = asked.shift(); if (j) j[2] = performance.now(); }); this.n = n; }
    postMessage(m, ...more) { const j = [`${this.n}${m?.wish ? ` ${m.wish.form}${m.wish.young ? ' young' : ''}` : ''}`, performance.now(), 0]; this.asked.push(j); jobs.push(j); super.postMessage(m, ...more); }
  };
  let current = null; const names = new WeakMap(), sources = new WeakMap(), seen = new WeakSet();
  const wrap = (name, more) => { const f = P[name]; P[name] = function (...a) { const t = now(), r = f.apply(this, a), d = now() - t; if (d > 60) book.slow.push([name, t, d, current ? names.get(current) : '']); book.calls[name] = (book.calls[name] ?? 0) + d; more?.call(this, a, d, t, r); return r; }; };
  const add = (p, k, d) => { const n = names.get(p) ?? '?', b = book.links[n] ??= { link: 0, wait: 0, draw: 0, from: now(), to: 0 }; b[k] += d; b.to = now(); };
  // Every run adds another tiny number to each picture shader, so the driver cannot take it from its own cache either.
  const salt = `pc_fragColor.r += ${(Math.random() * 1e-7).toExponential(6)};`, plain = P.shaderSource;
  P.shaderSource = function (shader, text) {
    if (/out highp vec4 pc_fragColor;/.test(text)) {
      let i = text.search(/void main\s*\(\s*(void)?\s*\)\s*\{/), deep = 0;
      for (i = text.indexOf('{', i); i < text.length; i++) { if (text[i] === '{') deep++; else if (text[i] === '}' && !--deep) break; }
      text = `${text.slice(0, i)}  ${salt}\n${text.slice(i)}`;
    }
    plain.call(this, shader, text);
  };
  wrap('shaderSource', a => sources.set(a[0], a[1].match(/#define SHADER_NAME (.*)/)?.[1]));
  // When each one is done in the background, looked up every few milliseconds.
  const open = new Set(), asked = P.getProgramParameter;
  const drop = P.deleteProgram;
  P.deleteProgram = function (p) { open.forEach(o => o[1] === p && open.delete(o)); drop.call(this, p); };
  setInterval(() => { for (const [gl, p] of open) if (asked.call(gl, p, 0x91B1)) book.links[names.get(p)].done = now(), open.forEach(o => o[1] === p && open.delete(o)); }, 20);
  wrap('attachShader', a => { const n = sources.get(a[1]); if (n) { let k = names.get(a[0]) ?? n; names.set(a[0], k); } });
  wrap('linkProgram', function (a, d) { const n = names.get(a[0]) ?? 'nameless'; let k = n, i = 2; while (book.links[k]) k = `${n} ${i++}`; names.set(a[0], k); add(a[0], 'link', d); open.add([this, a[0]]); });
  wrap('getProgramParameter', (a, d) => add(a[0], 'wait', d)); wrap('getProgramInfoLog', (a, d) => add(a[0], 'wait', d));
  wrap('getUniformLocation', (a, d) => add(a[0], 'wait', d)); wrap('getActiveUniform', (a, d) => add(a[0], 'wait', d));
  wrap('useProgram', a => { current = a[0]; });
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) wrap(n, (a, d, t) => { book.first ??= t; if (current && !seen.has(current)) { seen.add(current); add(current, 'draw', d); } });
  for (const n of ['texImage2D', 'texSubImage2D', 'texImage3D', 'texSubImage3D', 'texStorage2D', 'texStorage3D', 'generateMipmap', 'readPixels', 'finish', 'clientWaitSync', 'compileShader', 'checkFramebufferStatus']) wrap(n);
};
const profile = process.argv.includes('profile'), trace = process.argv.includes('trace');
const launch = chromium.launch.bind(chromium);
let talk = null;
chromium.launch = async o => {
  const b = await launch(o), page = b.newPage.bind(b);
  b.newPage = async p => {
    const q = await page(p); await q.addInitScript(watch);
    if (trace) await b.startTracing(q, { categories: ['gpu', 'gpu.angle', 'disabled-by-default-gpu.service', 'disabled-by-default-gpu.angle', 'toplevel', '__metadata'] });
    if (profile) { talk = await q.context().newCDPSession(q); await talk.send('Profiler.enable'); await talk.send('Profiler.setSamplingInterval', { interval: 1000 }); await talk.send('Profiler.start'); }
    return q;
  };
  return b;
};
const print = (title, p) => {
  const self = new Map(), of = new Map(p.nodes.map(n => [n.id, n]));
  p.samples.forEach((id, i) => { const c = of.get(id).callFrame, k = `${c.functionName || '(nameless)'} ${c.url.split('/').pop()}:${c.lineNumber + 1}:${c.columnNumber}`; self.set(k, (self.get(k) ?? 0) + p.timeDeltas[i] / 1000); });
  console.log(title, [...self].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, v]) => `${k} ${Math.round(v)}`).join('; '));
};
const roots = [];
if (existsSync('tools/world/variants')) {
  cpSync('src', 'shots/now', { recursive: true });
  for (const name of readdirSync('tools/world/variants').sort()) { cpSync(`tools/world/variants/${name}/src`, 'src', { recursive: true }); execSync(`npx vite build --outDir dist_${name}`, { stdio: 'ignore' }); roots.push(`dist_${name}`); }
  cpSync('shots/now', 'src', { recursive: true });
}
execSync('npx vite build', { stdio: 'ignore' }); roots.push('dist');
const table = {}, s = ms => (ms / 1000).toFixed(2);
for (let round = 0; round < rounds; round++) for (const root of roots) {
  const { page, browser, close, errors } = await open(`?valley=1&quality=${quality}`, { width: 1440, height: 900, root, phone: process.argv.includes('phone') });
  // Ready means the first picture was asked for. It is there when a pixel of it can be read.
  const r = await page.evaluate(async () => {
    const asked = performance.now(), gl = document.querySelector('#view').getContext('webgl2'); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); const seen = performance.now();
    const files = performance.getEntriesByType('resource');
    return { asked, seen: Math.max(1000 * parseFloat(marks.find(m => m.startsWith('first picture'))?.split(' ').at(-1) ?? 0), 0) || seen, book, marks, inner: performance.getEntriesByType('mark').map(m => [m.name, m.startTime]), long: performance.getEntriesByType('longtask').length,
      files: [files.length, files.reduce((a, f) => a + f.encodedBodySize, 0), Math.max(...files.map(f => f.responseEnd))], heap: performance.memory?.usedJSHeapSize };
  });
  console.log(`\n${root}, quality ${quality}: first picture at ${s(r.seen)} s, the button works at ${s(r.asked)} s, errors ${errors.length}`);
  console.log('  marks', r.marks.join(', ')); console.log('  inner', r.inner.map(([n, t]) => `${n} ${s(t)}`).join(', '));
  console.log(`  files ${r.files[0]}, ${(r.files[1] / 1e6).toFixed(1)} MB, last at ${s(r.files[2])} s; first draw ${s(r.book.first)} s; heap ${(r.heap / 1e6).toFixed(0)} MB`);
  console.log('  calls (ms):', Object.entries(r.book.calls).filter(c => c[1] > 20).sort((a, b) => b[1] - a[1]).map(([n, d]) => `${n} ${Math.round(d)}`).join(', '));
  console.log('  the long ones:', r.book.slow.sort((a, b) => a[1] - b[1]).map(([n, t, d, of]) => `${s(t)} ${n}${of ? ` (${of})` : ''} ${Math.round(d)}`).join(', '));
  for (const [n, b] of Object.entries(r.book.links).sort((a, b) => a[1].from - b[1].from)) console.log(`  ${n.padEnd(36)} asked ${s(b.from)}, done ${b.done ? s(b.done) : '?'}, link ${Math.round(b.link)}, wait ${Math.round(b.wait)}, first draw ${Math.round(b.draw)}`);
  console.log('  workers:', r.book.jobs.map(([n, a, b]) => `${n} ${s(a)}-${s(b)}`).join(', '));
  if (trace) {
    const all = JSON.parse((await browser.stopTracing()).toString()).traceEvents, names = new Map(), kinds = new Map(), start = all.find(e => e.name === 'navigationStart' || e.name === 'TracingStartedInBrowser');
    for (const e of all) if (e.ph === 'M' && e.name === 'thread_name') names.set(`${e.pid}/${e.tid}`, e.args.name);
    for (const e of all) if (e.ph === 'M' && e.name === 'process_name') kinds.set(e.pid, e.args.name);
    const zero = all.reduce((a, e) => e.ts > 0 && e.ts < a ? e.ts : a, Infinity), sum = new Map(), long = [];
    for (const e of all) if (e.ph === 'X' && /gpu/i.test(kinds.get(e.pid) ?? '')) {
      const k = `${names.get(`${e.pid}/${e.tid}`) ?? e.tid} | ${e.name}`, v = sum.get(k) ?? [0, 0]; v[0]++; v[1] += e.dur / 1000; sum.set(k, v);
      if (e.dur > 80000 && !/ThreadControllerImpl|RunTask|TaskGraph|Scheduler::|CommandBuffer/.test(e.name)) long.push([e.ts, e.dur, k, JSON.stringify(e.args ?? {}).slice(0, 90)]);
    }
    console.log('  graphics process, sums (times, ms):'); for (const [k, v] of [...sum].sort((a, b) => b[1][1] - a[1][1]).slice(0, 45)) console.log(`    ${k}: ${v[0]}, ${Math.round(v[1])}`);
    console.log('  graphics process, long ones (since the trace began):'); for (const [t, d, k, a] of long.sort((a, b) => a[0] - b[0]).slice(0, 140)) console.log(`    ${((t - zero) / 1e6).toFixed(2)} s ${Math.round(d / 1000)} ms ${k} ${a}`);
  }
  if (profile) {
    print('  own time (ms):', (await talk.send('Profiler.stop')).profile);
  }
  // Somebody who presses the button in the very first moment: when are the herds there, and does a frame take long?
  if (!process.argv.includes('still')) {
    if (profile) { await talk.send('Profiler.start'); setTimeout(async () => { const { profile: p } = await talk.send('Profiler.stop'); print('  own time in the first seconds after the click (ms):', p); }, 4000); }
    const w = await page.evaluate(() => new Promise(done => {
      const from = performance.now(), herds = {}, late = []; let last = from, frames = 0; document.querySelector('#go').click();
      const look = t => {
        const g = game(); if (t - last > 34) late.push([Math.round(t - from), Math.round(t - last)]); last = t; frames++;
        for (const m of g.minds) if (!herds[m.kind.form]) { const p = g.player.pos; herds[m.kind.form] = [((t - from) / 1000).toFixed(1), Math.hypot(m.w.x - p.x, m.w.z - p.z).toFixed(0)]; }
        t - from < 30000 ? requestAnimationFrame(look) : done({ herds, late, frames, state: g.state, marks: marks.slice(-3), slow: book.slow.filter(b => b[1] > from).map(([n, t, d, of]) => `${Math.round(t - from)} ${n}${of ? ` (${of})` : ''} ${Math.round(d)}`) });
      }; requestAnimationFrame(look);
    }));
    console.log(`  after the click (${w.state}, ${w.frames} frames in 30 s): ${Object.entries(w.herds).map(([f, [t, d]]) => `${f} there after ${t} s, ${d} m away`).join(', ')}`);
    console.log('  frames over 34 ms (when, how long):', w.late.map(l => l.join(' ')).join(', ')); console.log('  long calls after the click:', w.slow.join(', ')); console.log('  marks', w.marks.join(', '));
  }
  (table[root] ??= []).push(r.seen);
  await close();
}
for (const [name, t] of Object.entries(table)) console.log(`${name}, quality ${quality}: first picture ${t.map(s).join(' ')} s`);
process.exit(0);
