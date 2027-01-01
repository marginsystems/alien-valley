import type { Material, Object3D, WebGLProgram } from 'three';
import { open } from '../film/browser.ts';
declare const had: Set<string>;
const [secs = 420, valley = 1, query = ''] = process.argv.slice(2),
  { page, errors, close } = await open(`?play&quality=${process.env.QUALITY ?? 1}&valley=${valley}${query}`, {
    width: 320,
    height: 180,
  });
const n = await page.evaluate(() => {
  const g = game(),
    r = parts.renderer;
  g.ready = true;
  for (let i = 0; i < 150; i++) g.advance(1 / 60, null);
  g.draw(1 / 60);
  (window as Window & { had?: Set<string> }).had = new Set(r.info.programs!.map((p) => p.cacheKey));
  g.begin();
  window.bot = new parts.Bot(g);
  return had.size;
});
console.log(n, 'shaders at the start');
for (let t = 0; t < (secs as number); t += 1) {
  const s = await page.evaluate(() => {
    const g = game(),
      r = parts.renderer,
      out: string[] = [];
    for (let i = 0; i < 60 && g.state !== 'end'; i++) {
      g.advance(1 / 60, bot!.update(1 / 60));
      if (i % 20 === 0) g.draw(1 / 60);
      for (const p of r.info.programs!)
        if (!had.has(p.cacheKey)) {
          had.add(p.cacheKey);
          let who = '';
          g.scene.traverse((o: Object3D & { material?: Material | Material[] }) => {
            for (const m of [o.material].flat())
              if (
                m &&
                !who &&
                (r.properties.get(m) as { programs?: Map<string, WebGLProgram> }).programs?.has(p.cacheKey)
              )
                who = (o.parent?.name ?? '') + '/' + (o.name || o.type) + '/' + (m.name || m.type);
          });
          out.push(
            `${g.time.toFixed(1)} s ${g.storm.phase} step ${i % 20 ? 'game' : 'game or picture'}: ${p.name} ${(p as WebGLProgram & { type?: string }).type ?? ''} ${who || '(not in the scene)'} key ${p.cacheKey.length}`,
          );
        }
    }
    return { out, end: g.state === 'end' };
  });
  for (const l of s.out) console.log(l);
  if (s.end) break;
}
console.log('errors:', errors.length);
await close();
process.exit(0);
