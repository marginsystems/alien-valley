// Where the first load goes, in a fresh Chrome profile: download, unpacking, linking each shader, first picture.
//   mergestorm run --size nvidia -- "npx vite build && node tools/world/load.mjs"
import { open } from '../film/browser.mjs';
import { chromium } from 'playwright';
import { cpSync, existsSync, readdirSync } from 'node:fs';
import { execSync } from 'node:child_process';

const quality = process.argv.find(a => a.startsWith('q='))?.slice(2) ?? '1';
// Every call that can wait for the graphics driver is timed, and booked to the shader it belongs to.
const watch = () => {
  // A key is pressed as soon as the page says it is ready. The animal obeys once it wants its top speed.
  window.hand = { ready: 0, steered: 0 };
  const look = setInterval(() => {
    const l = window.live; if (!l) return;
    if (!hand.ready) { hand.ready = performance.now(); dispatchEvent(new KeyboardEvent('keydown', { code: 'ShiftLeft' })); }
    else if (l.now.walker.want.speed === l.now.plan.top) { hand.steered = performance.now(); clearInterval(look); dispatchEvent(new KeyboardEvent('keyup', { code: 'ShiftLeft' })); }
  }, 4);
  const P = WebGL2RenderingContext.prototype, now = () => performance.now(), book = window.book = { links: {}, calls: {}, first: null };
  let current = null; const names = new WeakMap(), sources = new WeakMap(), seen = new WeakSet();
  const wrap = (name, more) => { const f = P[name]; P[name] = function (...a) { const t = now(), r = f.apply(this, a), d = now() - t; book.calls[name] = (book.calls[name] ?? 0) + d; more?.call(this, a, d, t, r); return r; }; };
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
const launch = chromium.launch.bind(chromium);
chromium.launch = async o => { const b = await launch(o), page = b.newPage.bind(b); b.newPage = async p => { const q = await page(p); await q.addInitScript(watch); return q; }; return b; };
// Other versions of src/world can lie in tools/world/variants/<name>: they are built and measured on the same machine.
const roots = [], put = from => cpSync(from, 'src/world', { recursive: true });
if (existsSync('tools/world/variants')) {
  cpSync('src/world', 'shots/now', { recursive: true });
  for (const name of readdirSync('tools/world/variants').sort()) { put(`tools/world/variants/${name}`); execSync(`npx vite build --outDir dist_${name}`, { stdio: 'ignore' }); roots.push(`dist_${name}`); }
  put('shots/now');
}
execSync('npx vite build', { stdio: 'ignore' }); roots.push('dist');
const rounds = +(process.argv.find(a => a.startsWith('rounds='))?.slice(7) ?? 2), table = {};
for (const round of Array.from({ length: rounds }, () => roots).flat()) {
  const t = Date.now(), { page, close } = await open(`?quality=${quality}`, { width: 1440, height: 900, root: round }), ready = Date.now() - t;
  // Ready means the first picture was asked for. It is there when a pixel of it can be read.
  const seen = await page.evaluate(() => new Promise(done => requestAnimationFrame(() => { const t = performance.now(), gl = document.querySelector('#view').getContext('webgl2'); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); done([t, performance.now()]); })));
  await page.waitForFunction('hand.steered', null, { timeout: 60000 });
  const hand = await page.evaluate(() => window.hand);
  const r = await page.evaluate(() => { const f = performance.getEntriesByType('resource').filter(e => e.name.includes('/world/')); return { now: performance.now(), files: [Math.min(...f.map(e => e.startTime)), Math.max(...f.map(e => e.responseEnd))], marks: performance.getEntriesByType('mark').map(m => [m.name, Math.round(m.startTime)]), book }; });
  console.log(`\n${round}, quality ${quality}: ready after ${(ready / 1000).toFixed(1)} s with the browser's start, ${(seen[0] / 1000).toFixed(1)} s in the page, first picture finished at ${(seen[1] / 1000).toFixed(1)} s; window.ready ${(hand.ready / 1000).toFixed(2)} s, steered ${(hand.steered / 1000).toFixed(2)} s`);
  console.log(`  files ${(r.files[0] / 1000).toFixed(1)} to ${(r.files[1] / 1000).toFixed(1)} s, first draw at ${(r.book.first / 1000).toFixed(1)} s; marks ${r.marks.map(([n, t]) => `${n} ${(t / 1000).toFixed(1)}`).join(', ')}`);
  console.log('  calls (ms):', Object.entries(r.book.calls).filter(c => c[1] > 20).sort((a, b) => b[1] - a[1]).map(([n, d]) => `${n} ${Math.round(d)}`).join(', '));
  for (const [n, b] of Object.entries(r.book.links).sort((a, b) => (b[1].done - b[1].from || 0) - (a[1].done - a[1].from || 0)).slice(0, 14)) console.log(`  ${n.padEnd(34)} link ${Math.round(b.link)}, wait ${Math.round(b.wait)}, first draw ${Math.round(b.draw)}, asked for at ${(b.from / 1000).toFixed(2)} s, done at ${((b.done ?? NaN) / 1000).toFixed(2)} s`);
  // The animal is there when its skin asks for its shader.
  (table[round] ??= []).push([hand.ready, hand.steered, r.book.links['skin hide']?.from ?? NaN]);
  await close();
}
for (const [name, t] of Object.entries(table)) console.log(`${name}, quality ${quality}: ready ${t.map(a => (a[0] / 1000).toFixed(2)).join(' ')}; steered ${t.map(a => (a[1] / 1000).toFixed(2)).join(' ')}; animal grown ${t.map(a => (a[2] / 1000).toFixed(2)).join(' ')} s`);
if (process.argv.includes('loadonly')) process.exit(0);
// And what one picture costs afterwards, with a runner that has left prints and dust.
for (const root of [...roots, ...roots]) {
  const { page, close } = await open(`?film&quality=${quality}`, { width: 1920, height: 1080, root });
  const r = await page.evaluate(async frames => {
    film.clear(); film.world.clear(); await film.grow(9, { form: 'runner' });
    const a = film.now, f = a.focus, gl = film.renderer.getContext(), dot = new Uint8Array(4), out = {};
    for (let t = 0; t < 4; t += 1 / 30) { a.walker.want.speed = 6; a.walker.want.turn = 0; film.advance(1 / 30); film.world.update(1 / 30, film.camera, f, a.size * 1.15); }
    for (const [name, x, y, z] of [['wide', 7, 2, 5], ['close', 1.6, .6, 1.4], ['above', 1, 5, 1]]) {
      const h = film.ground.height(f.x + x, f.z + z); film.look([f.x + x, h + y, f.z + z], [f.x, film.ground.height(f.x, f.z) + .4, f.z], 40);
      const go = n => { for (let i = 0; i < n; i++) film.draw(0); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, dot); };
      go(Math.ceil(frames / 5)); const t = performance.now(); go(frames); out[name] = (performance.now() - t) / frames;
    }
    return out;
  }, process.platform === 'win32' ? 240 : 2);
  console.log(`${root}, 1920 x 1080, quality ${quality}: ${Object.entries(r).map(([n, ms]) => `${n} ${ms.toFixed(2)} ms`).join(', ')}`);
  await close();
}
process.exit(0);
