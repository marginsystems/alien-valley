import { mkdirSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { open } from '../film/browser.ts';
const [out = 'shots/voices'] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const { page, close } = await open('?play&quality=0', { width: 320, height: 180 });
const wav = (pcm: number[], rate: number) => {
  const b = Buffer.alloc(44 + pcm.length * 2);
  b.write('RIFF', 0);
  b.writeUInt32LE(36 + pcm.length * 2, 4);
  b.write('WAVEfmt ', 8);
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(2, 22);
  b.writeUInt32LE(rate, 24);
  b.writeUInt32LE(rate * 4, 28);
  b.writeUInt16LE(4, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36);
  b.writeUInt32LE(pcm.length * 2, 40);
  pcm.forEach((v, i) => b.writeInt16LE(v, 44 + i * 2));
  return b;
};
for (let i = 0; i < 8; i++) {
  const r = await page.evaluate(async (i) => {
    const k = game().valley.species[i],
      c = new OfflineAudioContext(2, 48000 * 9, 48000),
      v = new parts.Voices(c, c.destination);
    v.call({ plan: k.plan, what: 'talk', far: 5 }, 0);
    v.call({ plan: k.plan, what: 'talk', far: 5 }, 1.8);
    v.call({ plan: k.plan, what: 'alarm', far: 5 }, 3.4);
    v.call({ plan: k.plan, what: 'warn', far: 5 }, 6.6);
    const b = await c.startRendering(),
      l = b.getChannelData(0),
      q = b.getChannelData(1),
      o: number[] = [];
    let top = 0;
    for (let j = 0; j < l.length; j++) {
      top = Math.max(top, Math.abs(l[j]));
      o.push((Math.max(-1, Math.min(1, l[j])) * 32767) | 0, (Math.max(-1, Math.min(1, q[j])) * 32767) | 0);
    }
    return { name: k.form, top, o };
  }, i);
  console.log(r.name, 'loudest', r.top.toFixed(3));
  await writeFile(`${out}/${i}-${r.name}.wav`, wav(r.o, 48000));
}
await close();
process.exit(0);
