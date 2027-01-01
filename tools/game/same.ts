import { mkdirSync } from 'node:fs';
import { open, snap } from '../film/browser.ts';

interface Spot {
  name: string;
  hour: number;
  at: [x: number, z: number, heading: number, pitch: number];
  walk?: number;
  heat?: boolean;
  storm?: boolean;
}
interface Seen {
  name: string;
  pixels: Buffer;
  ms: number;
}

const spots: Spot[] = [
  { name: 'pod', hour: 0, at: [3, 20, 1.2, -0.06] },
  { name: 'prints', hour: 0, at: [-46, 108, 3.4, -0.6], walk: 3 },
  { name: 'soil', hour: 0, at: [20, -18, 0.6, -1.1] },
  { name: 'sand', hour: 0, at: [-46, 108, 3.4, -0.16] },
  { name: 'pan', hour: 0, at: [100, 9, 1.57, -0.12] },
  { name: 'cliff', hour: 0, at: [140, -62, 1.57, -0.02] },
  { name: 'wide', hour: 0, at: [-100, -90, 0.8, -0.1] },
  { name: 'golden', hour: 1, at: [3, 20, 2.7, -0.08] },
  { name: 'morning', hour: 2, at: [-46, 108, 0.4, -0.2] },
  { name: 'heat', hour: 2, at: [3, 20, 1.2, -0.06], heat: true },
  { name: 'storm', hour: 2, at: [20, -18, 4.6, -0.04], storm: true },
];
const [out = 'shots/same', before = 'dist-before', after = 'dist', quality = '1', width = '1280', rounds = '1'] =
  process.argv.slice(2);
mkdirSync(out, { recursive: true });

async function tour(root: string, pictures: boolean): Promise<Seen[]> {
  const { page, errors, close } = await open(`?play&mute&quality=${quality}&valley=1`, {
      root,
      width: +width,
      height: Math.round((+width * 9) / 16),
    }),
    seen: Seen[] = [];
  await page.evaluate(() => {
    const g = game();
    let seed = 1;
    Math.random = () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2 ** 32;
    };
    g.ready = true;
    g.begin();
  });
  let hour = -1;
  for (const spot of spots) {
    if (spot.hour !== hour) {
      hour = spot.hour;
      await page.evaluate(async (hour) => {
        const { world } = parts;
        await world.prepareDay(hour);
        world.day(hour);
        for (let i = 0; i < 300; i++) {
          world.update(0.1, parts.camera);
          await new Promise((r) => setTimeout(r, 25));
        }
      }, hour);
    }
    const { ms, data, settled } = await page.evaluate(
      async ({ at: [x, z, heading, pitch], walk = 0, heat = false, storm = false }) => {
        const g = game(),
          p = g.player,
          { renderer, camera } = parts,
          gl = renderer.getContext() as WebGL2RenderingContext,
          put = () => {
            p.yaw = heading;
            p.pitch = pitch;
          };
        p.pos.x = x;
        p.pos.z = z;
        p.pos.y = g.pod.walk(p.pos, 0) ?? g.solid.height(x, z);
        p.y = p.pos.y;
        p.vel?.set?.(0, 0, 0);
        put();
        for (let i = 0; i < walk * 60; i++) g.advance(1 / 60, { x: 0, z: 1, turnX: 0, turnY: 0, hits: [] });
        if (walk) p.yaw += Math.PI;
        heading = p.yaw;
        if (parts.heat) parts.heat.on = heat;
        for (let i = 0; i < 100; i++) {
          g.advance(1 / 60, null);
          put();
        }
        if (storm) {
          parts.storm.start({ from: 4.75, warn: 2, hold: 60 });
          for (let i = 0; i < 4; i++) parts.storm.update(1, camera.position);
        }
        for (let i = 0; i < 6; i++) g.draw(1 / 60);
        const { drawingBufferWidth: w, drawingBufferHeight: h } = gl,
          all = new Uint8Array(w * h * 4),
          one = new Uint8Array(4);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, all);
        const blob = new Blob([all]),
          data = await new Promise<string>((r) => {
            const read = new FileReader();
            read.onload = () => r((read.result as string).split(',')[1]);
            read.readAsDataURL(blob);
          }),
          start = performance.now();
        for (let i = 0; i < 120; i++) g.draw(0);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
        return { ms: (performance.now() - start) / 120, data, settled: parts.world.settled };
      },
      spot,
    );
    if (!settled) throw new Error(`${root} ${spot.name}: the light of the land is still on its way`);
    seen.push({ name: spot.name, pixels: Buffer.from(data, 'base64'), ms });
    if (pictures) await snap(page, `${out}/${spot.name}-${root.replaceAll('/', '_')}.jpg`, 92);
  }
  console.log(`${root}: ${errors.length} errors and warnings ${errors[0] ?? ''}`);
  await close();
  return seen;
}

function compare(what: string, a: Seen[], b: Seen[]): number {
  let worst = 0;
  a.forEach(({ name, pixels }, i) => {
    const other = b[i].pixels;
    let changed = 0,
      most = 0,
      sum = 0;
    for (let k = 0; k < pixels.length; k += 4) {
      const d = Math.max(
        Math.abs(pixels[k] - other[k]),
        Math.abs(pixels[k + 1] - other[k + 1]),
        Math.abs(pixels[k + 2] - other[k + 2]),
      );
      changed += +(d > 0);
      most = Math.max(most, d);
      sum += d;
    }
    const n = pixels.length / 4;
    worst = Math.max(worst, most);
    console.log(
      `${what} ${name.padEnd(8)} ${((changed / n) * 100).toFixed(3)} % of the pixels differ, by ${most} at most, ${(sum / n).toFixed(4)} on average`,
    );
  });
  return worst;
}

const first = await tour(before, true),
  again = await tour(before, false),
  now = await tour(after, true),
  times = new Map([
    [before, [first, again]],
    [after, [now]],
  ]);
const noise = compare('before against itself', first, again),
  change = compare('before against after', first, now);
for (let i = 1; i < +rounds; i++) for (const root of [after, before]) times.get(root)!.push(await tour(root, false));
for (const [root, all] of times)
  console.log(
    `${root}: ms a picture ${spots.map(({ name }, i) => `${name} ${all.map((s) => s[i].ms.toFixed(2)).join('/')}`).join(', ')}`,
  );
console.log(`largest difference: ${noise} of 255 between two runs of one build, ${change} between the builds`);
process.exit(0);
