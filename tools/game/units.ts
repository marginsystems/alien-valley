import type { BufferGeometry, Material, WebGLProgram } from 'three';
import { open } from '../film/browser.ts';

interface Counted {
  units: number;
  names: string[];
  most: number;
  draws: number;
  warned: number;
}
type Units = typeof window & { counted: Map<string, Counted>; where: string };

const [secs = '45', quality = '1', query = ''] = process.argv.slice(2),
  { page, errors, close } = await open(`?play&mute&quality=${quality}&valley=1${query}`, { width: 960, height: 540 });

await page.evaluate(() => {
  const w = window as Units,
    { renderer } = parts,
    gl = renderer.getContext() as WebGL2RenderingContext,
    known = new Map<WebGLProgram, string[]>(),
    direct = renderer.renderBufferDirect,
    say = console.warn;
  let asked = 0,
    warned = 0;
  w.counted = new Map();
  w.where = 'title';
  const samplers = (p: WebGLProgram): string[] => {
    const have = known.get(p);
    if (have) return have;
    const out: string[] = [],
      own = p.program as globalThis.WebGLProgram,
      n = gl.getProgramParameter(own, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const u = gl.getActiveUniform(own, i)!,
        plain = u.type >= gl.SAMPLER_2D && u.type <= gl.SAMPLER_2D_SHADOW,
        later = u.type >= gl.SAMPLER_2D_ARRAY && u.type <= gl.UNSIGNED_INT_SAMPLER_2D_ARRAY && u.type !== 0x8dc6;
      if (plain || (later && !(u.type >= 0x8dc6 && u.type <= 0x8dc8)))
        for (let k = 0; k < u.size; k++) out.push(u.name.replace(/\[0\]$/, u.size > 1 ? `[${k}]` : ''));
    }
    known.set(p, out);
    return out;
  };
  console.warn = (...a: unknown[]) => {
    const units = /Trying to use (\d+) texture units/.exec(String(a[0]));
    if (!units) return say(...a);
    warned++;
    asked = Math.max(asked, +units[1]);
  };
  renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
    asked = warned = 0;
    direct.call(this, camera, scene, geometry as BufferGeometry, material, object, group);
    const program = (renderer.properties.get(material as Material) as { currentProgram?: WebGLProgram }).currentProgram;
    if (!program) return;
    const name = `${(material as Material).name || (material as Material).type} on ${object.name || object.parent?.name || object.type}`,
      names = samplers(program),
      had = w.counted.get(name) ?? { units: 0, names, most: 0, draws: 0, warned: 0 };
    if (names.length >= had.units) Object.assign(had, { units: names.length, names });
    had.most = Math.max(had.most, asked);
    had.draws++;
    had.warned += warned;
    w.counted.set(name, had);
  };
});
console.log(
  await page.evaluate(() => {
    const gl = parts.renderer.getContext() as WebGL2RenderingContext,
      e = gl.getExtension('WEBGL_debug_renderer_info'),
      n = (what: number) => String(gl.getParameter(what));
    return `${e ? n(e.UNMASKED_RENDERER_WEBGL) : ''}: fragment ${n(gl.MAX_TEXTURE_IMAGE_UNITS)}, vertex ${n(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)}, both ${n(gl.MAX_COMBINED_TEXTURE_IMAGE_UNITS)}`;
  }),
);
await page.evaluate(() => {
  const g = game();
  g.ready = true;
  for (let i = 0; i < 60; i++) g.advance(1 / 60, null);
  g.draw(1 / 60);
  g.begin();
  window.bot = new parts.Bot(g);
});
for (let t = 0; t < +secs; t++)
  await page.evaluate(() => {
    const g = game();
    for (let i = 0; i < 60; i++) {
      g.advance(1 / 60, bot!.update(1 / 60));
      if (i % 20 === 0) g.draw(1 / 60);
    }
  });
await page.evaluate(() => {
  const g = game(),
    { storm, camera, heat } = parts;
  if (heat) {
    heat.on = true;
    for (let i = 0; i < 40; i++) {
      g.advance(1 / 60, null);
      heat.advance?.(1 / 60);
      g.draw(1 / 60);
    }
    heat.on = false;
  }
  storm.start({ from: 4.75, warn: 2, hold: 6 });
  for (let i = 0; i < 8; i++) {
    storm.update(1, camera.position);
    g.draw(1 / 60);
  }
});
const { rows, error } = await page.evaluate(() => ({
  rows: [...(window as Units).counted],
  error: parts.renderer.getContext().getError(),
}));
rows.sort((a, b) => b[1].units - a[1].units || a[0].localeCompare(b[0]));
let over = 0;
for (const [name, c] of rows) {
  if (c.units < 10) continue;
  console.log(
    `${String(c.units).padStart(3)} textures, highest unit asked for ${c.most || '-'}, ${c.draws} draws, ${c.warned} warnings: ${name}`,
  );
  if (c.units > 16) console.log(`      ${c.names.join(' ')}`);
  over += +(c.units > 16 || c.warned > 0);
}
console.log(`${rows.length} materials drawn, ${over} over 16, GL error ${error}, page errors ${errors.length}`);
await close();
process.exit(over ? 1 : 0);
