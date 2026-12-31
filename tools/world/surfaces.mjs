// Four scanned ground surfaces, 2048 x 2048 each, stacked into two pictures:
//   colour  the photo, with large blotches levelled so the tiles do not show from afar
//   relief  red and green are the normal's x and y, blue is the height of the surface
// Run: node tools/world/surfaces.mjs
import sharp from 'sharp';

const here = new URL('.', import.meta.url).pathname;
const out = `${here}../../public/world/`;
const S = 2048;
const layers = [['gravelly_sand', 0.85], ['sandy_gravel_02', 0.9], ['cliff_side', 0.45], ['rock_face', 0.6]];

// Blur that wraps around, so the tile still closes.
async function wrapBlur(data, sigma) {
  const small = 256, pad = 64;
  const s = sharp(data, { raw: { width: S, height: S, channels: 3 } }).resize(small, small, { kernel: 'cubic' });
  const t = await s.raw().toBuffer();
  const W = small + pad * 2, big = Buffer.alloc(W * W * 3);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) for (let k = 0; k < 3; k++)
    big[(y * W + x) * 3 + k] = t[(((y - pad + small) % small) * small + (x - pad + small) % small) * 3 + k];
  const b = await sharp(big, { raw: { width: W, height: W, channels: 3 } }).blur(sigma).extract({ left: pad, top: pad, width: small, height: small }).raw().toBuffer();
  return sharp(b, { raw: { width: small, height: small, channels: 3 } }).resize(S, S, { kernel: 'cubic' }).raw().toBuffer();
}

const colour = Buffer.alloc(S * S * 3 * layers.length), relief = Buffer.alloc(S * S * 3 * layers.length);
const means = [];
for (const [l, [name, level]] of layers.entries()) {
  const dir = `${here}cache/${name}/`;
  const d = await sharp(`${dir}Diffuse.jpg`).removeAlpha().raw().toBuffer();
  const n = await sharp(`${dir}nor_gl.jpg`).removeAlpha().raw().toBuffer();
  const a = await sharp(`${dir}arm.jpg`).removeAlpha().raw().toBuffer();
  const h = new Uint16Array((await sharp(`${dir}Displacement.png`).toColourspace('grey16').raw({ depth: 'ushort' }).toBuffer()).buffer);
  const step = h.length / (S * S);
  const soft = await wrapBlur(d, 14);
  const mean = [0, 0, 0];
  for (let i = 0; i < S * S; i++) for (let k = 0; k < 3; k++) mean[k] += d[i * 3 + k] / (S * S);
  means.push(mean.map(v => +v.toFixed(1)));
  const sorted = Float32Array.from({ length: 20000 }, (_, i) => h[Math.floor(i * S * S / 20000) * step]).sort();
  const lo = sorted[100], hi = sorted[19900];
  const at = l * S * S * 3;
  for (let i = 0; i < S * S; i++) {
    const ao = 0.6 + 0.4 * a[i * 3] / 255;
    for (let k = 0; k < 3; k++)
      colour[at + i * 3 + k] = Math.min(255, d[i * 3 + k] * (1 + level * (mean[k] / Math.max(soft[i * 3 + k], 1) - 1)) * ao);
    relief[at + i * 3] = n[i * 3]; relief[at + i * 3 + 1] = n[i * 3 + 1];
    relief[at + i * 3 + 2] = Math.min(255, Math.max(0, (h[i * step] - lo) / (hi - lo) * 255));
  }
}
const raw = { raw: { width: S, height: S * layers.length, channels: 3 } };
const [c, r] = await Promise.all([
  sharp(colour, raw).avif({ quality: 55, effort: 2 }).toFile(`${out}ground_colour.avif`),
  sharp(relief, raw).avif({ quality: 48, effort: 2, chromaSubsampling: '4:4:4' }).toFile(`${out}ground_relief.avif`),
]);
console.log('means', means, 'colour', c.size, 'relief', r.size);
