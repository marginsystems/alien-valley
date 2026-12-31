// Which step of the game takes long, and what it does: node tools/game/steps.mjs [seconds] [valley] [limit in ms] [query]
// The robot plays without drawing, except for one draw per 300-step batch, which falls inside the profiled window. Build with `npx vite build --minify false`, or the names say nothing.
import {open} from '../film/browser.mjs'
const [secs = 170, valley = 1, limit = 40, query = ''] = process.argv.slice(2), {page, errors, close} = await open(`?play&quality=1&valley=${valley}${query}`, {width: 320, height: 180})
await page.evaluate(() => { const g = game(); g.ready = true; for (let i = 0; i < 150; i++) g.advance(1 / 60, null); g.draw(1 / 60); g.begin(); window.bot = new parts.Bot(g) })
const cdp = await page.context().newCDPSession(page); await cdp.send('Profiler.enable'); await cdp.send('Profiler.setSamplingInterval', {interval: 500})
for (let t = 0; t < secs; t += 5) {
  const n = Math.min(300, Math.round((secs - t) * 60)), slow = []
  for (let i = 0; i < n; i++) { await cdp.send('Profiler.start'); const [time, d] = await page.evaluate(limit => { const g = game(), a = performance.now(); g.advance(1 / 60, bot.update(1 / 60)); return [g.time, performance.now() - a] }, +limit); const {profile} = await cdp.send('Profiler.stop'); if (d > limit) slow.push([time, d, profile]) }
  await cdp.send('Profiler.start'); await page.evaluate(() => game().draw(1 / 60)); const {profile: drawn} = await cdp.send('Profiler.stop')
  if (!slow.length) continue; console.log(slow.map(([t, d]) => `${t.toFixed(2)} s: ${d.toFixed(0)} ms`).join(', '))
  const total = new Map(), self = new Map(), name = n => `${n.callFrame.functionName || '(no name)'} ${n.callFrame.url.split('/').pop()}:${n.callFrame.lineNumber + 1}`
  for (const profile of [...slow.map(s => s[2]), drawn]) {
    const by = new Map(profile.nodes.map(n => [n.id, n])), up = new Map(), own = new Map(); for (const n of profile.nodes) for (const c of n.children ?? []) up.set(c, n.id); profile.samples.forEach((id, i) => own.set(id, (own.get(id) ?? 0) + profile.timeDeltas[i] / 1000))
    for (const [id, ms] of own) { const seen = new Set(); self.set(name(by.get(id)), (self.get(name(by.get(id))) ?? 0) + ms); for (let k = id; k; k = up.get(k)) { const n = name(by.get(k)); if (!seen.has(n)) { seen.add(n); total.set(n, (total.get(n) ?? 0) + ms) } } }
  }
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `  ${v.toFixed(0).padStart(6)} ms ${k}`).join('\n'); console.log(' own time\n' + top(self, 12) + '\n with all it calls\n' + top(total, 26))
}
console.log('errors:', errors.length); await close(); process.exit(0)
